'use strict';
/* Does on the phone what server.py and account.py do on a computer: sign-in, saving, marking, daily plan. */
const Engine = (() => {
  const CFG = window.PTE_CONFIG, KEEP = 100;           // newest recordings kept on the phone
  const STOPPED = 'Access to this account has been stopped. Please contact the owner of the app';
  let BANK = null, U = null, note = '', sync = '', busy = Promise.resolve(), queue = [], marking = false, problem = '';
  const fail = (m, more) => Object.assign(new Error(m), more);
  const uuid = () => crypto.randomUUID();
  const now = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); };
  const locked = f => { const p = busy.then(f, f); busy = p.catch(() => {}); return p; };  // one sign-in, refresh or sync at a time

  // ---------- storage on this phone, separate for each user ----------
  const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  function openStore(id) {
    const r = indexedDB.open('pte-' + id, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('attempts', {keyPath: 'uid'}); r.result.createObjectStore('kv', {keyPath: 'k'}); r.result.createObjectStore('rec', {keyPath: 'id'}); };
    return ask(r);
  }
  const put = (u, store, v) => new Promise((ok, no) => { const t = u.db.transaction(store, 'readwrite'); [].concat(v).forEach(x => t.objectStore(store).put(x)); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(fail('Your phone could not save this. Please free some storage space')); });
  const read = (u, store, m, ...a) => ask(u.db.transaction(store).objectStore(store)[m](...a));
  async function user(s) {
    const u = {s, db: await openStore(s.id)};
    u.att = (await read(u, 'attempts', 'getAll')).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
    u.kv = Object.fromEntries((await read(u, 'kv', 'getAll')).map(r => [r.k, r]));
    return u;
  }
  const session = {get: () => JSON.parse(localStorage.getItem('pte-session') || 'null'), set: s => localStorage.setItem('pte-session', JSON.stringify(s)), clear: () => localStorage.removeItem('pte-session')};

  // ---------- online database ----------
  async function call(method, path, body, token, headers) {
    let r;
    try { r = await fetch(CFG.url + path, {method, headers: {apikey: CFG.key, 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {}), ...headers}, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(25000)}); }
    catch (e) { throw fail('There is no connection to the online database. Check your internet and try again', {offline: true}); }
    const t = await r.text().catch(() => ''); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not JSON */ }
    if (r.ok) return j;
    j = j || {}; throw fail(String(j.msg || j.message || j.error_description || 'error ' + r.status), {code: String(j.error_code || j.code || ''), status: r.status});
  }
  function friendly(e) {
    if (e.offline || e.blocked) return e;
    const m = {invalid_credentials: 'The email or password is not correct', user_banned: STOPPED, otp_expired: 'The code is wrong or too old. Check the newest email, or send a new code', over_email_send_rate_limit: 'A code was sent a moment ago. Please wait a minute and try again',
      user_already_exists: 'This email already has an account. Please sign in', email_exists: 'This email already has an account. Please sign in', weak_password: 'This password is too weak. Use at least 8 characters', email_address_invalid: 'This email address is not accepted. Please check it',
      email_address_not_authorized: 'The confirmation email could not be sent to this address', signup_disabled: 'New accounts are closed at the moment'}[e.code];
    return fail(m || (e.status === 429 ? 'Too many tries. Please wait a few minutes and try again' : e.status ? `That did not work (${e.message})` : e.message));
  }
  /* Asks whether the owner still lets this user in, and clears the practice on this phone if the owner reset it. */
  async function letIn(u, access) {
    const a = await call('POST', '/rest/v1/rpc/access_now', {}, access) || {}, key = 'pte-reset-' + u.s.id;
    if (a.ok !== true) throw fail(STOPPED, {blocked: true});
    if (!a.reset || localStorage.getItem(key) === a.reset) return;
    queue = queue.filter(q => q.u.s.id !== u.s.id);
    await new Promise((ok, no) => { const t = u.db.transaction(['attempts', 'kv', 'rec'], 'readwrite'); for (const s of ['attempts', 'kv', 'rec']) t.objectStore(s).clear(); t.oncomplete = ok; t.onerror = t.onabort = () => no(fail('The practice on this phone could not be reset')); });
    u.att = []; u.kv = {}; localStorage.setItem(key, a.reset);
  }
  async function token(u) {
    if (u.s.until - Date.now() / 1000 < 90) {
      let j;
      try { j = await call('POST', '/auth/v1/token?grant_type=refresh_token', {refresh_token: u.s.refresh}); }
      catch (e) {
        if (e.code === 'user_banned' || e.code === 'user_not_found') throw fail(STOPPED, {blocked: true});
        if ([400, 401, 403].includes(e.status)) throw fail('Please sign in again', {expired: true});
        throw e;
      }
      Object.assign(u.s, {access: j.access_token, refresh: j.refresh_token, until: Date.now() / 1000 + (+j.expires_in || 3600)});
      if (U === u || !U) session.set(u.s);
    }
    return u.s.access;
  }
  async function open(j, name = '') {
    const x = j.user, s = {id: x.id, email: x.email || '', name: (x.user_metadata || {}).name || name, access: j.access_token, refresh: j.refresh_token, until: Date.now() / 1000 + (+j.expires_in || 3600)};
    const u = await user(s); await letIn(u, s.access);
    try { await pull(u); } catch (e) { u.needPull = true; }
    session.set(s); U = u; note = ''; requeue(); setTimeout(syncNow, 100);
  }
  const cols = a => ({uid: a.uid, item: a.item, type: a.type, at: a.at, ctx: a.ctx, pct: a.pct, result: a.result});
  function merge(k, here, there) {
    if (!here || !there || typeof here !== 'object' || typeof there !== 'object') return there;
    const out = {...here};
    for (const [c, m] of Object.entries(there)) { const o = out[c]; if (o === undefined || k !== 'mocks' || +!!m.done > +!!o.done || +!!m.done === +!!o.done && (m.at || '') > (o.at || '')) out[c] = m; }
    return out;
  }
  async function pull(u) {
    for (let last = ''; ;) {
      const rows = await call('GET', '/rest/v1/attempts?select=uid,item,type,at,ctx,pct,result&order=uid.asc&limit=500' + (last ? '&uid=gt.' + last : ''), undefined, await token(u));
      const have = new Set(u.att.map(a => a.uid)), add = rows.filter(r => !have.has(r.uid)).map(r => ({...r, sent: 1}));
      if (add.length) { await put(u, 'attempts', add); u.att = u.att.concat(add).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0); }
      if (rows.length < 500) break; last = rows[rows.length - 1].uid;
    }
    for (const r of await call('GET', '/rest/v1/state?select=k,v', undefined, await token(u))) {
      const old = u.kv[r.k], v = old ? merge(r.k, old.v, r.v) : r.v, row = u.kv[r.k] = {k: r.k, v, sent: +(JSON.stringify(v) === JSON.stringify(r.v))};
      await put(u, 'kv', row);
    }
    u.needPull = false;
  }
  async function push(u) {
    for (;;) {
      const rows = u.att.filter(a => !a.sent).slice(0, 40); if (!rows.length) break;
      await call('POST', '/rest/v1/attempts?on_conflict=user_id,uid', rows.map(cols), await token(u), {Prefer: 'resolution=ignore-duplicates,return=minimal'});
      rows.forEach(r => r.sent = 1); await put(u, 'attempts', rows);
    }
    for (const r of Object.values(u.kv).filter(r => !r.sent)) {
      await call('POST', '/rest/v1/state?on_conflict=user_id,k', {k: r.k, v: r.v}, await token(u), {Prefer: 'resolution=merge-duplicates,return=minimal'});
      if (u.kv[r.k] === r) { r.sent = 1; await put(u, 'kv', r); }
    }
  }
  function stop(text) { note = text; U = null; session.clear(); }
  /* Copies new answers online and checks that the owner still lets this user in. */
  const syncNow = () => locked(async () => {
    const u = U; if (!u) return;
    try { await letIn(u, await token(u)); if (u.needPull) await pull(u); await push(u); sync = ''; }
    catch (e) {
      if (U !== u) return;
      if (e.blocked) stop(STOPPED);
      else if (e.expired) stop('Your sign-in has ended. Please sign in again. Your answers are safe on this phone');
      else { sync = e.offline ? 'offline' : 'failed'; if (!e.offline) console.warn('online saving failed', e); }
    }
  });
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  addEventListener('online', syncNow);

  const email = v => { v = String(v || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) throw fail('Please type a valid email address'); return v; };
  const ACCOUNT = {
    async signup(j) {
      const m = email(j.email), name = (j.name || '').trim().slice(0, 80);
      if (!name) throw fail('Please type your name'); if ((j.password || '').length < 8) throw fail('Use at least 8 characters for the password');
      const r = await call('POST', '/auth/v1/signup', {email: m, password: j.password, data: {name}});
      if (r.access_token) { await open(r, name); return {ok: true}; }
      if (((r.user || r).identities || [1]).length === 0) throw fail('This email already has an account. Please sign in');
      return {confirm: true};
    },
    async login(j) {
      if (!j.password) throw fail('Please type your password');
      try { await open(await call('POST', '/auth/v1/token?grant_type=password', {email: email(j.email), password: j.password})); return {ok: true}; }
      catch (e) { if (e.code === 'email_not_confirmed') return {confirm: true}; throw e; }
    },
    async verify(j) {
      const code = String(j.code || '').replace(/\s/g, ''); if (!/^\d{6,10}$/.test(code)) throw fail('Please type the number code from the email');
      await open(await call('POST', '/auth/v1/verify', {type: 'signup', email: email(j.email), token: code})); return {ok: true};
    },
    async resend(j) { await call('POST', '/auth/v1/resend', {type: 'signup', email: email(j.email)}); return {ok: true}; },
    async logout() { const u = U; if (u) { try { await push(u); await call('POST', '/auth/v1/logout?scope=local', {}, await token(u)); } catch (e) { /* sent at the next sign-in */ } } U = null; session.clear(); return {ok: true}; }
  };
  const info = () => U ? {user: {name: U.s.name, email: U.s.email}, unsent: U.att.filter(a => !a.sent).length + Object.values(U.kv).filter(r => !r.sent).length, sync} : {user: null, note};

  // ---------- questions, answers, recordings ----------
  const load = async f => { const r = await fetch(f); if (!r.ok) throw fail('Part of the app could not be loaded. Check your internet and try again'); return r; };
  const offlineText = e => e instanceof TypeError ? fail('This needs the internet the first time. Connect and try again') : e;
  let loading = null;
  const bank = () => BANK ? Promise.resolve(BANK) : loading = loading || load('bank.json').then(r => r.json()).then(b => { Score.init(b.rules, b.types); return BANK = b; }).finally(() => loading = null);
  const kv = (k, d) => U.kv[k] ? U.kv[k].v : d;
  const setKv = (k, v) => put(U, 'kv', U.kv[k] = {k, v, sent: 0});
  async function save(u, item, ctx, result, audio) {
    const a = {uid: uuid(), item, type: BANK.items[item].it.type, at: now(), ctx, pct: result.pct, result, audio: audio || null, sent: 0};
    await put(u, 'attempts', a); u.att.push(a); syncNow();
  }
  async function keep(u, id, blob) {
    await put(u, 'rec', {id, type: blob.type, data: await blob.arrayBuffer(), at: Date.now()});
    const all = await read(u, 'rec', 'getAllKeys'); if (all.length <= KEEP) return;
    const waiting = new Set(queue.map(q => q.id)), old = all.filter(k => !waiting.has(k)).sort((a, b) => stamp(a) - stamp(b)).slice(0, all.length - KEEP);
    const t = u.db.transaction('rec', 'readwrite'); old.forEach(k => t.objectStore('rec').delete(k));
  }
  const stamp = id => +(id.match(/\d{10,}/) || [0])[0];
  const recording = async (u, id) => { const r = await read(u, 'rec', 'get', id); return r && new Blob([r.data], {type: r.type}); };

  /* Spoken mock answers are marked one by one while the test goes on. */
  async function requeue() {
    const u = U; await bank();
    for (const id of await read(u, 'rec', 'getAllKeys')) {
      if (!id.startsWith('mock') || queue.some(q => q.id === id && q.u === u)) continue;
      const i = id.indexOf('_'), ctx = id.slice(0, i).replace(/\+/g, ':'), item = id.slice(i + 1);
      if (BANK.items[item] && !u.att.some(a => a.ctx === ctx && a.item === item)) queue.push({item, ctx, id, u});
    }
    markQueue();
  }
  async function markQueue() {
    if (marking) return; marking = true;
    try {
      while (queue.length) {
        const q = queue[0]; let sp = {text: '', words: []}, unread = false;
        try { sp = await Speech.listen(await recording(q.u, q.id)); problem = ''; }
        catch (e) { if (e.notReady) { problem = e.message; setTimeout(markQueue, 20000); return; } unread = true; }
        const res = Score.score(BANK.items[q.item].it, {speech: sp});
        if (unread) res.tips = ['This recording could not be read, so it was marked as empty.'];
        if (queue[0] === q) { await save(q.u, q.item, q.ctx, res, q.id); queue.shift(); }  // gone when the owner reset the practice
      }
    } finally { marking = false; }
  }
  async function dictionary(type) { if (!Score.needsDictionary(type) || Score.ready()) return; try { Score.dictionary(await (await load('words.txt')).text()); } catch (e) { throw offlineText(e); } }

  // ---------- pages ----------
  const est = Score.est, mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  function recentByType(n) { const m = {}; for (let i = U.att.length - 1; i >= 0; i--) { const a = U.att[i], l = m[a.type] = m[a.type] || []; if (l.length < n) l.push(a.pct); } return m; }
  const weakTypes = n => Object.entries(recentByType(8)).map(([t, p]) => [t, mean(p)]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0]).slice(0, n);
  function weakItems(n, best) {
    let t = weakTypes(6); if (!t.length) t = ['RS', 'WFD', 'RA', 'FBD', 'HIW', 'SST'];
    const s = i => best[i] ? best[i][0] : 0.5;
    return t.flatMap(k => Object.keys(BANK.items).filter(i => i.startsWith(`p-${k}-`)).sort((a, b) => s(a) - s(b) || (a < b ? -1 : 1)).slice(0, 3)).slice(0, n);
  }
  async function home() {
    const best = {}, days = {}, brief = i => BANK.items[i].brief;
    for (const a of U.att) { const b = best[a.item] = best[a.item] || [0, 0]; b[0] = Math.max(b[0], a.pct); b[1]++; const d = days[a.at.slice(0, 10)] = days[a.at.slice(0, 10)] || []; d.push(a.pct); }
    const mocks = kv('mocks', {}), fixed = {...kv('fixed', {})}, plan = [];
    for (const d of BANK.plan) {
      const e = {...d};
      if (d.kind === 'weak' || d.kind === 'review') {
        if (!fixed[d.day] && plan.every(p => p.done)) { fixed[d.day] = weakItems(d.kind === 'weak' ? 12 : 8, best); await setKv('fixed', fixed); }
        e.items = fixed[d.day] || []; const done = new Set(U.att.filter(a => a.ctx === 'day:' + d.day).map(a => a.item));
        e.count = e.items.filter(i => done.has(i)).length; e.done = !!e.items.length && e.count === e.items.length;
      } else if (d.kind === 'mock') { e.done = Object.values(mocks).some(m => m.n === d.mock && m.done); e.count = 0; }
      else { e.count = d.items.filter(i => best[i]).length; e.done = e.count === d.items.length; }
      e.items = e.items.map(brief); plan.push(e);
    }
    let streak = 0; const day = new Date(now().slice(0, 10) + 'T00:00:00Z'), key = () => day.toISOString().slice(0, 10), back = () => day.setUTCDate(day.getUTCDate() - 1);
    if (!days[key()]) back(); while (days[key()]) { streak++; back(); }
    const recent = U.att.slice(-150).reverse().map(a => ({...a.result, type: a.type}));
    return {name: CFG.name, account: info(), plan, best, last: Object.fromEntries(Object.entries(recentByType(10)).map(([t, p]) => [t, est(mean(p))])), report: recent.length ? Score.report(recent) : null, streak, attempts: U.att.length,
      days: Object.keys(days).sort().slice(-30).map(d => ({d, n: days[d].length, score: est(mean(days[d]))})), mocks: Object.entries(mocks).map(([ctx, m]) => ({...m, ctx})),
      types: Object.fromEntries(Object.entries(BANK.types).map(([t, v]) => [t, {name: v[0], section: v[1]}])), bank: Object.fromEntries(BANK.order.map(t => [t, Object.keys(BANK.items).filter(i => i.startsWith(`p-${t}-`)).map(brief)])), weak: weakTypes(4)};
  }
  function mockReport(ctx) {
    const n = +ctx.split(':')[1], rows = {}; for (const a of U.att) if (a.ctx === ctx) rows[a.item] = {...a.result, item: a.item, audio: a.audio};
    const ids = BANK.mocks[n], items = ids.map(i => rows[i] || {...Score.score(BANK.items[i].it), item: i, skipped: true});
    return {...Score.report(items), waiting: queue.filter(q => q.ctx === ctx && q.u === U).length, problem, answered: Object.keys(rows).length, total: ids.length, mock: n, items, names: Object.fromEntries(Object.entries(BANK.types).map(([t, v]) => [t, v[0]]))};
  }

  /* Same addresses and answers as the server in the Windows app. */
  async function api(path, body, raw) {
    const p = path.split('/'), act = p[0];
    if (ACCOUNT[act]) { try { return await locked(() => ACCOUNT[act](body)); } catch (e) { throw friendly(e); } }
    if (act === 'account') return {...info(), name: CFG.name};
    if (!U) return {signin: true, note};
    await bank();
    if (act === 'home') return home();
    if (act === 'item') return BANK.items[p[1]].pub;
    if (act === 'mock') return BANK.mocks[p[1]].map(i => BANK.items[i].pub);
    if (act === 'report') return mockReport(p.slice(1).join('/'));
    if (act === 'speak') {
      const [, ctx, item] = p, u = U, q = BANK.items[item].it;
      if (ctx.startsWith('mock:')) { const id = ctx.replace(/:/g, '+') + '_' + item; await keep(u, id, body); queue.push({item, ctx, id, u}); markQueue(); return {queued: true}; }
      let sp; try { sp = await Speech.listen(body); } catch (e) { throw e.notReady ? e : fail('The recording could not be read. Please check the microphone and try again'); }
      const id = `p${Date.now()}_${item}`, res = Score.score(q, {speech: sp}); await keep(u, id, body); await save(u, item, ctx, res, id); return {...res, audio: id};
    }
    if (act === 'answer') { const q = BANK.items[body.id].it; await dictionary(q.type); const res = Score.score(q, {answer: body.answer}); await save(U, body.id, body.ctx, res); return body.ctx.startsWith('mock:') ? {saved: true} : res; }
    if (act === 'mockstate') { const {ctx, ...m} = body, all = {...kv('mocks', {})}; all[ctx] = {...all[ctx], ...m, at: now().slice(0, 16)}; await setKv('mocks', all); syncNow(); return {ok: true}; }
    throw fail('Not found');
  }
  return {
    api, info, sync: syncNow, urlOf: async id => { const b = U && await recording(U, id); return b ? URL.createObjectURL(b) : null; },
    audio: async h => { try { return await (await load(`audio/${h}.mp3`)).blob(); } catch (e) { throw offlineText(e); } },
    async start() { const s = session.get(); if (!s) return; try { U = await user(s); U.needPull = true; requeue().catch(console.warn); syncNow(); } catch (e) { console.warn(e); U = null; } }
  };
})();
