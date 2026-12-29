'use strict';
const $ = s => document.querySelector(s), main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s)) % 60).padStart(2, '0')}`;
const wordCount = s => (s.match(/[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*/g) || []).length;
let H = null, stopAll = () => {}, inMock = false, token = 0;

async function api(path, body, raw) {
  const r = await fetch('/api/' + path, body === undefined ? {} : {method: 'POST', body: raw ? body : JSON.stringify(body)});
  const j = await r.json();
  if (j.signin) { signIn('login', '', j.note); throw 'left'; }
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}
const HOW = {
  RA: 'Read the text aloud. Start when the recording begins.', RS: 'Listen, then repeat the sentence exactly.',
  DI: 'Study the image, then describe it in 40 seconds.', RL: 'Listen to the lecture, then retell it in your own words.',
  ASQ: 'Listen and answer with one or a few words.', SGD: 'Listen to three people. Then summarise what each person said and how they agree or disagree.',
  RTS: 'Read and listen to the situation, then say what you would say to that person.',
  SWT: 'Summarise the text in ONE sentence of 5 to 75 words.', WE: 'Write an essay of 200 to 300 words.',
  FBD: 'Choose the best word for each gap.', RMM: 'Choose ALL correct answers. Wrong choices lose marks.', RO: 'Put the paragraphs in the right order. Drag them across, or use the arrow buttons.',
  FBG: 'Drag words into the gaps, or click a word to fill the next gap. Click a filled gap to empty it.', RMS: 'Choose the ONE best answer.',
  SST: 'Listen and write a summary of 50 to 70 words.', LMM: 'Listen and choose ALL correct answers. Wrong choices lose marks.',
  LFB: 'Listen and type the missing words.', HCS: 'Listen and choose the summary that matches best.', LMS: 'Listen and choose the ONE best answer.',
  SMW: 'The last words are replaced by a beep. Choose the words that finish the talk.', HIW: 'Listen and click the words that are DIFFERENT from what you hear. Wrong clicks lose marks.',
  WFD: 'Listen and type the sentence exactly as you hear it.'};

// ---------- navigation ----------
const PAGES = {today: ['Today', today], plan: ['30-day plan', plan], practice: ['Practice', practice], mocks: ['Mock tests', mocks], progress: ['Progress', progress]}, HIDDEN = {account: ['Account', accountPage]};
function bar(on) {
  $('#bar').innerHTML = `<img src="icon.png" alt=""><nav>${Object.entries(PAGES).map(([k, v]) => `<button data-p="${k}" class="${k === on ? 'on' : ''}">${v[0]}</button>`).join('')}</nav><span class="sp"></span><span class="mute small">${H.streak ? H.streak + '-day streak' : ''}</span><button id="me">${esc(H.account.user.name || 'Account')}</button>`;
  $('#me').onclick = () => go('account');
  $('#bar').querySelectorAll('[data-p]').forEach(b => b.onclick = () => go(b.dataset.p));
}
async function go(p, arg) {
  stopAll(); stopAll = () => {}; token++; inMock = false;
  try { H = await api('home'); document.title = H.name; document.body.className = ''; bar(p); (PAGES[p] || HIDDEN[p])[1](arg); scrollTo(0, 0); }
  catch (e) { if (e === 'left') return; main.innerHTML = `<div class="err">${esc(e.message)}. Close the app and open it again.</div>`; }
}
const tagFor = id => { const b = H.best[id]; if (!b) return ''; const s = Math.round(10 + 80 * b[0]); return `<span class="tag ${s >= 65 ? 'g' : s >= 45 ? 'w' : 'b'}">Best ${s}</span>`; };
const itemBtn = (i, n) => `<button class="item" data-i="${i.id}">${n ? `<span class="mute">${n}</span>` : ''}<span class="sp"><b>${esc(i.name)}</b>${i.title && !i.title.startsWith(i.name) ? `<br><span class="mute small">${esc(i.title)}</span>` : ''}</span>${tagFor(i.id)}</button>`;
function wireItems(list, ctx, back) {
  main.querySelectorAll('[data-i]').forEach(b => b.onclick = () => run(list.map(x => x.id), list.findIndex(x => x.id === b.dataset.i), ctx, back));
}
const scoreRow = r => `<div class="scores">${[['Overall', r.overall], ...['speaking', 'writing', 'reading', 'listening'].map(s => [s[0].toUpperCase() + s.slice(1), r.skills[s]])].map(([n, v]) => `<div>${n}<b>${v ?? '–'}</b></div>`).join('')}</div>`;

// ---------- account ----------
function signIn(mode = 'login', note = '', bad = '') {
  stopAll(); stopAll = () => {}; token++; inMock = false; const up = mode === 'signup'; document.body.className = 'signin';
  $('#bar').innerHTML = '';
  main.innerHTML = `<div class="hero"><div class="brand"><svg viewBox="120 120 780 540" aria-hidden="true"><g transform="rotate(-8 512 390)" fill="#ffb82e"><path d="M512 130 890 300 512 470 134 300Z"/><path d="M290 408 512 508 734 408V560Q512 680 290 560Z"/><rect x="806" y="300" width="28" height="220" rx="14"/><ellipse cx="820" cy="545" rx="36" ry="45"/></g></svg><b>PTE Coach</b><span>by Rehan</span></div><form class="card auth"><h1>${up ? 'Create your account' : 'Sign in'}</h1><p class="mute">${up ? 'Your scores and progress are saved to your account, so you can use it on your phone and your computer.' : 'Use the email and password of your account.'}</p>
  ${note ? `<div class="okbox">${esc(note)}</div>` : ''}<div id="er" role="alert">${bad ? `<div class="err">${esc(bad)}.</div>` : ''}</div>
  ${up ? '<label>Name<input name="name" autocomplete="name" maxlength="80" required></label>' : ''}
  <label>Email<input name="email" type="email" autocomplete="email" required></label>
  <label>Password<input name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" ${up ? 'minlength="8"' : ''} required></label>
  ${up ? '<p class="mute small">Use at least 8 characters.</p><p class="mute small">The owner of this app can see your name, email, answers and scores. Your password is never shown to anyone, and your voice recordings stay on this phone.</p>' : ''}
  <button class="p" id="ok">${up ? 'Create account' : 'Sign in'}</button>
  <p>${up ? 'Already have an account?' : 'New here?'} <button type="button" class="link" id="sw">${up ? 'Sign in' : 'Create an account'}</button></p></form></div>`;
  const f = $('form'); f.querySelector('input').focus(); $('#sw').onclick = () => signIn(up ? 'login' : 'signup');
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('#ok'), was = b.textContent; b.disabled = true; b.textContent = 'Please wait…'; $('#er').innerHTML = '';
    try {
      const r = await api(mode, Object.fromEntries(new FormData(f)));
      if (r.confirm) return codePage(f.email.value.trim(), !up);
      go('today');
    } catch (x) { $('#er').innerHTML = `<div class="err">${esc(x.message || x)}.</div>`; b.disabled = false; b.textContent = was; }
  };
}
function codePage(email, again) {
  $('form').innerHTML = `<h1>Check your email</h1><p>${again ? 'This email is not confirmed yet. Type' : 'Your account is created. Type'} the number code we sent to <b>${esc(email)}</b>. If you cannot find it, look in the spam folder.</p><div id="er" role="alert"></div>
  <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required></label><button class="p" id="ok">Confirm email</button><p><button type="button" class="link" id="rs">Send a new code</button></p><p><button type="button" class="link" id="sw">Back to sign in</button></p>`;
  const f = $('form'), say = (m, c) => $('#er').innerHTML = `<div class="${c}">${esc(m)}.</div>`; f.querySelector('input').focus(); $('#sw').onclick = () => signIn();
  $('#rs').onclick = () => { $('#rs').disabled = true; api('resend', {email}).then(() => say('A new code is on its way', 'okbox'), x => say(x.message || x, 'err')).finally(() => { if ($('#rs')) $('#rs').disabled = false; }); };
  f.onsubmit = async e => { e.preventDefault(); $('#ok').disabled = true; try { await api('verify', {email, code: f.code.value}); go('today'); } catch (x) { say(x.message || x, 'err'); $('#ok').disabled = false; } };
}
function accountPage() {
  const a = H.account, s = a.sync === 'expired' ? 'Online saving has stopped because your sign-in has ended. Sign out and sign in again. Your answers are safe on this phone.' : a.unsent && a.sync ? `${a.unsent} change${a.unsent > 1 ? 's are' : ' is'} waiting to be saved online. This happens by itself when the internet is back.` : a.unsent ? 'Saving online now.' : 'All your progress is saved online.';
  main.innerHTML = `<h1>Account</h1><div class="card"><p><b>${esc(a.user.name)}</b><br>${esc(a.user.email)}</p><p>${s}</p><p class="mute small">Voice recordings stay on this phone only.</p><button id="out">Sign out</button></div>`;
  $('#out').onclick = async () => { $('#out').disabled = true; $('#out').textContent = 'Signing out…'; await api('logout', {}).catch(() => {}); signIn(); };
}

function today(day) {
  const cur = H.plan.find(d => d.day === day) || H.plan.find(d => !d.done) || H.plan[29];
  const kind = {practice: 'New practice', mock: `Full mock test ${cur.mock}`, weak: 'Your weakest question types', review: 'Light review before the exam'}[cur.kind];
  const next = cur.items.findIndex(i => cur.kind === 'practice' ? !H.best[i.id] : true);
  main.innerHTML = `<h1>Day ${cur.day}: ${kind}</h1>
  <p class="mute">${cur.kind === 'mock' ? '65 questions in the real test order, about 2 hours. You can pause and continue later.' : cur.items.length ? `${cur.count} of ${cur.items.length} finished` : 'This day is built from your results. It opens when you finish the days before it.'}</p>
  <div class="row"><button class="p" id="go" ${!cur.items.length && cur.kind !== 'mock' ? 'disabled' : ''}>${cur.kind === 'mock' ? 'Open mock test' : cur.count ? 'Continue' : 'Start'}</button>
  ${cur.day > 1 ? '<button id="pv">Previous day</button>' : ''}${cur.day < 30 ? '<button id="nx">Next day</button>' : ''}</div>
  <h2>${cur.items.length ? 'Questions' : ''}</h2>${cur.items.map((i, n) => itemBtn(i, n + 1)).join('')}
  ${H.report ? `<h2>Your estimated level now</h2>${scoreRow(H.report)}<p class="mute small">Based on your last 150 answers. These are practice estimates, not official Pearson scores.</p>` : ''}`;
  $('#go').onclick = () => cur.kind === 'mock' ? go('mocks') : run(cur.items.map(x => x.id), Math.max(0, next), 'day:' + cur.day, () => go('today', cur.day));
  if ($('#pv')) $('#pv').onclick = () => today(cur.day - 1);
  if ($('#nx')) $('#nx').onclick = () => today(cur.day + 1);
  wireItems(cur.items, 'day:' + cur.day, () => go('today', cur.day));
}
function plan() {
  const now = (H.plan.find(d => !d.done) || {}).day, done = H.plan.filter(d => d.done).length;
  main.innerHTML = `<h1>30-day plan</h1><p class="mute">${done} of 30 days finished. New practice on 24 days, a full mock test every 7th day, then two review days made from your weak areas.</p>
  <div class="days">${H.plan.map(d => `<button data-d="${d.day}" class="${d.done ? 'done' : d.day === now ? 'now' : ''}">Day ${d.day}<small>${d.kind === 'mock' ? 'Mock ' + d.mock : d.kind === 'practice' ? `${d.count}/${d.items.length}` : d.kind === 'weak' ? 'Weak areas' : 'Review'}</small></button>`).join('')}</div>`;
  main.querySelectorAll('[data-d]').forEach(b => b.onclick = () => today(+b.dataset.d));
}
function practice(type) {
  if (type) {
    const list = H.bank[type];
    main.innerHTML = `<div class="row"><button id="bk">Back</button></div><h1 style="margin-top:14px">${esc(H.types[type].name)}</h1><p class="mute">${HOW[type]}</p>${list.map((i, n) => itemBtn(i, n + 1)).join('')}`;
    $('#bk').onclick = () => practice(); wireItems(list, 'free', () => go('practice', type)); scrollTo(0, 0); return;
  }
  main.innerHTML = `<h1>Practice by question type</h1><p class="mute">Choose any question type. You can repeat questions as often as you like.</p>` +
    ['speaking', 'writing', 'reading', 'listening'].map(s => `<h2>${s[0].toUpperCase() + s.slice(1)}</h2><div class="grid">${Object.entries(H.types).filter(([, v]) => v.section === s).map(([t, v]) =>
      `<button data-t="${t}" style="text-align:left"><b>${esc(v.name)}</b><br><span class="mute small">${H.bank[t].filter(i => H.best[i.id]).length} of ${H.bank[t].length} tried${H.last[t] ? `, recent score ${H.last[t]}` : ''}</span></button>`).join('')}</div>`).join('');
  main.querySelectorAll('[data-t]').forEach(b => b.onclick = () => practice(b.dataset.t));
}
function mocks() {
  const by = n => H.mocks.filter(m => m.n === n).sort((a, b) => a.at < b.at ? 1 : -1);
  main.innerHTML = `<h1>Mock tests</h1><p class="mute">Each test has 65 questions in all 22 question types, with the real section order and time limits. Allow about 2 hours, use headphones, and find a quiet room.</p>` +
    [1, 2, 3, 4].map(n => { const l = by(n), open = l.find(m => !m.done), fin = l.filter(m => m.done);
      return `<div class="card"><div class="row"><h2 style="margin:0">Mock test ${n}</h2><span class="sp"></span>${open ? `<button class="p" data-c="${open.ctx}" data-n="${n}">Continue at question ${open.pos + 1}</button>` : ''}<button class="${open ? '' : 'p'}" data-s="${n}">${l.length ? 'Start again' : 'Start'}</button></div>
      ${fin.map(m => `<div class="row" style="margin-top:10px"><span class="mute">Finished ${esc(m.at.replace('T', ' '))}</span><button data-r="${m.ctx}">See score report</button></div>`).join('')}</div>`; }).join('');
  main.querySelectorAll('[data-s]').forEach(b => b.onclick = () => startMock(+b.dataset.s));
  main.querySelectorAll('[data-c]').forEach(b => b.onclick = () => startMock(+b.dataset.n, H.mocks.find(m => m.ctx === b.dataset.c)));
  main.querySelectorAll('[data-r]').forEach(b => b.onclick = () => report(b.dataset.r));
}
function progress() {
  if (!H.attempts) { main.innerHTML = '<h1>Progress</h1><p>Finish your first question and your scores will appear here.</p>'; return; }
  const max = Math.max(...H.days.map(d => d.n)), W = 960, bw = Math.min(60, W / H.days.length);
  main.innerHTML = `<h1>Progress</h1><p class="mute">${H.attempts} answers so far${H.weak.length ? `. Work next on: ${H.weak.map(t => H.types[t].name).join(', ')}` : ''}.</p>${scoreRow(H.report)}
  <h2>Average score by day</h2><div class="card"><svg viewBox="0 0 ${W} 210" width="100%" role="img" aria-label="Average score by day">${[10, 50, 90].map(v => `<line x1="34" x2="${W}" y1="${180 - (v - 10) * 2}" y2="${180 - (v - 10) * 2}" stroke="#dcdde9"/><text x="0" y="${185 - (v - 10) * 2}" font-size="13">${v}</text>`).join('')}
  ${H.days.map((d, i) => `<g><title>${d.d}: score ${d.score}, ${d.n} answers</title><rect x="${40 + i * bw * .95}" y="${180 - (d.score - 10) * 2}" width="${bw * .6}" height="${Math.max(2, (d.score - 10) * 2)}" rx="3" fill="#3a4194"/><text x="${40 + i * bw * .95}" y="200" font-size="12">${d.d.slice(8)}</text></g>`).join('')}</svg></div>
  <h2>By question type</h2><div class="card"><table><tr><th>Question type</th><th></th><th class="n">Recent score</th></tr>${Object.entries(H.last).sort((a, b) => a[1] - b[1]).map(([t, s]) => `<tr><td>${esc(H.types[t].name)}</td><td><div class="bar"><i style="width:${(s - 10) / .8}%"></i></div></td><td class="n">${s}</td></tr>`).join('')}</table></div>
  <p class="mute small">Lowest first. Scores are practice estimates on the 10-90 scale.</p>`;
}

// ---------- charts for Describe Image ----------
const COL = ['#3a4194', '#e08a00', '#2f8f6b', '#b0406a'];
function chart(c) {
  const W = 760, Hh = 400, u = c.unit ? ` ${c.unit}` : '';
  const head = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" style="max-width:820px" role="img"><text x="${W / 2}" y="24" text-anchor="middle" font-size="18" font-weight="600">${esc(c.title)}</text>`;
  if (c.kind === 'process') {
    const n = c.steps.length, cols = Math.min(4, Math.ceil(n / 2)), bw = 158, gx = (W - cols * bw) / (cols + 1);
    return head + '<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 10 5 0 10z" fill="#5e6180"/></marker></defs>' + c.steps.map((s, i) => {
      const r = Math.floor(i / cols), k = r % 2 ? cols - 1 - i % cols : i % cols, x = gx + k * (bw + gx), y = 70 + r * 170;
      const words = s.split(' '), lines = []; words.forEach(w => { const l = lines[lines.length - 1]; l !== undefined && (l + ' ' + w).length < 18 ? lines[lines.length - 1] += ' ' + w : lines.push(w); });
      let a = '';
      if (i < n - 1) { const down = (i + 1) % cols === 0; a = down ? `<line x1="${x + bw / 2}" y1="${y + 110}" x2="${x + bw / 2}" y2="${y + 168}"` : r % 2 ? `<line x1="${x}" y1="${y + 55}" x2="${x - gx + 2}" y2="${y + 55}"` : `<line x1="${x + bw}" y1="${y + 55}" x2="${x + bw + gx - 2}" y2="${y + 55}"`; a += ' stroke="#5e6180" stroke-width="2" marker-end="url(#ar)"/>'; }
      return `<rect x="${x}" y="${y}" width="${bw}" height="110" rx="10" fill="#ebecf8" stroke="#3a4194"/><text x="${x + 10}" y="${y + 22}" font-size="14" font-weight="700">${i + 1}</text>${lines.map((l, j) => `<text x="${x + bw / 2}" y="${y + 62 - (lines.length - 1) * 10 + j * 20}" text-anchor="middle" font-size="15">${esc(l)}</text>`).join('')}${a}`;
    }).join('') + '</svg>';
  }
  if (c.kind === 'table') return `<div style="max-width:760px"><b>${esc(c.title)}${c.unit ? ` (${esc(c.unit)})` : ''}</b><table><tr><th></th>${c.labels.map(l => `<th class="n">${esc(l)}</th>`).join('')}</tr>${c.series.map(s => `<tr><td>${esc(s.name)}</td>${s.values.map(v => `<td class="n">${v.toLocaleString()}</td>`).join('')}</tr>`).join('')}</table></div>`;
  if (c.kind === 'pie') {
    const v = c.series[0].values, tot = v.reduce((a, b) => a + b, 0), cs = [...COL, '#7a8b2f', '#6d7b78', '#8b5fbf']; let a = -Math.PI / 2;
    return head + v.map((x, i) => { const b = a + x / tot * 2 * Math.PI, m = (a + b) / 2, d = `M250 215 L${250 + 150 * Math.cos(a)} ${215 + 150 * Math.sin(a)} A150 150 0 ${b - a > Math.PI ? 1 : 0} 1 ${250 + 150 * Math.cos(b)} ${215 + 150 * Math.sin(b)}Z`; a = b;
      return `<path d="${d}" fill="${cs[i]}" stroke="#fff" stroke-width="2"/><text x="${250 + 105 * Math.cos(m)}" y="${220 + 105 * Math.sin(m)}" text-anchor="middle" font-size="15" style="fill:#fff" font-weight="600">${x}%</text><rect x="470" y="${100 + i * 34}" width="18" height="18" rx="3" fill="${cs[i]}"/><text x="498" y="${115 + i * 34}" font-size="16">${esc(c.labels[i])}</text>`; }).join('') + '</svg>';
  }
  const all = c.series.flatMap(s => s.values), raw = Math.max(...all), p = 10 ** Math.floor(Math.log10(raw)), top = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(x => x * p).find(x => x >= raw), L = 64, B = 320, T = 60, y = v => B - v / top * (B - T), n = c.labels.length, step = (W - L - 20) / n;
  let g = [0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W - 20}" y1="${y(top * f)}" y2="${y(top * f)}" stroke="#dcdde9"/><text x="${L - 8}" y="${y(top * f) + 5}" text-anchor="end" font-size="13">${(+(top * f).toFixed(2)).toLocaleString()}</text>`).join('') + (c.unit ? `<text x="8" y="46" font-size="13">${esc(u.trim())}</text>` : '') + c.labels.map((l, i) => `<text x="${L + step * (i + .5)}" y="${B + 22}" text-anchor="middle" font-size="14">${esc(l)}</text>`).join('');
  if (c.kind === 'line') g += c.series.map((s, k) => `<polyline fill="none" stroke="${COL[k]}" stroke-width="3" points="${s.values.map((v, i) => `${L + step * (i + .5)},${y(v)}`).join(' ')}"/>` + s.values.map((v, i) => `<circle cx="${L + step * (i + .5)}" cy="${y(v)}" r="4.5" fill="${COL[k]}"/>`).join('')).join('');
  else { const bw = step * .72 / c.series.length; g += c.series.map((s, k) => s.values.map((v, i) => `<rect x="${L + step * (i + .14) + k * bw}" y="${y(v)}" width="${bw - 3}" height="${B - y(v)}" fill="${COL[k]}"/><text x="${L + step * (i + .14) + (k + .5) * bw}" y="${y(v) - 5}" text-anchor="middle" font-size="12.5">${v.toLocaleString()}</text>`).join('')).join(''); }
  if (c.series.length > 1) { let lx = L; g += c.series.map((s, k) => { const r = `<rect x="${lx}" y="${B + 42}" width="16" height="16" rx="3" fill="${COL[k]}"/><text x="${lx + 22}" y="${B + 55}" font-size="14.5">${esc(s.name)}</text>`; lx += 50 + s.name.length * 8.5; return r; }).join(''); }
  return head + g + '</svg>';
}

// ---------- audio and microphone ----------
const alive = t => { if (t !== token) throw 'left'; };
function countdown(el, sec, t, onTick) {
  return new Promise((ok, no) => {
    const end = performance.now() + sec * 1000; let done = false;
    const fin = () => { if (!done) { done = true; clearInterval(h); ok(); } };
    const tick = () => { if (t !== token) { clearInterval(h); done = true; return no('left'); } const left = Math.max(0, (end - performance.now()) / 1000); onTick(left); if (left <= 0) fin(); };
    const h = setInterval(tick, 100); el.skip = fin; tick();
  });
}
function play(hash, t, el) {
  return new Promise((ok, no) => {
    const a = new Audio('/audio/' + hash + '.mp3'), prev = stopAll;
    stopAll = () => { a.pause(); prev(); };
    a.ontimeupdate = () => { if (a.duration) el.querySelector('i').style.width = a.currentTime / a.duration * 100 + '%'; };
    a.onended = () => t === token ? ok() : no('left');
    a.onerror = () => no(new Error('The audio for this question is missing'));
    a.play().catch(no);
  });
}
function tone() { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.value = .12; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + .18); o.onended = () => c.close(); return new Promise(r => setTimeout(r, 230)); }
async function openMic() {
  try { return await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: true, autoGainControl: true}}); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'The microphone is blocked. Click the icon at the left of the address line and allow the microphone, then try again. Also check Windows Settings, Privacy, Microphone' : 'No microphone was found. Connect one and try again'); }
}
async function record(sec, t, box) {
  const st = await openMic(); alive(t);
  const rec = new MediaRecorder(st, {mimeType: 'audio/webm;codecs=opus'}), parts = [], ac = new AudioContext(), an = ac.createAnalyser(), buf = new Uint8Array(512);
  ac.createMediaStreamSource(st).connect(an); rec.ondataavailable = e => parts.push(e.data);
  const close = () => { st.getTracks().forEach(x => x.stop()); if (ac.state !== 'closed') ac.close(); }, prev = stopAll;
  stopAll = () => { close(); prev(); };
  let quiet = 0, peak = 0;
  box.innerHTML = `<div class="row"><b class="no">Recording</b><span class="sp"></span><span class="timer"></span><button class="p">Finish</button></div><div class="meter rec"><i></i></div><div class="meter lvl"><i></i></div><div class="small mute">The lower line shows your voice level.</div>`;
  const stopped = new Promise(r => rec.onstop = r); rec.start();
  box.querySelector('button').onclick = () => box.skip();
  try {
    await countdown(box, sec, t, left => {
      box.querySelector('.timer').textContent = mmss(left); box.querySelector('.rec i').style.width = (1 - left / sec) * 100 + '%';
      an.getByteTimeDomainData(buf); const lv = Math.max(...buf.map(v => Math.abs(v - 128))) / 128; peak = Math.max(peak, lv);
      box.querySelector('.lvl i').style.width = Math.min(100, lv * 160) + '%';
    });
  } finally { if (rec.state !== 'inactive') rec.stop(); await stopped; close(); }
  return new Blob(parts, {type: 'audio/webm'});
}

// ---------- one question ----------
const SPEAK = ['RA', 'RS', 'DI', 'RL', 'ASQ', 'SGD', 'RTS'], WRITE = ['SWT', 'WE', 'SST'];
/* Shows a question and resolves with {answer} or {blob}. mode: practice | mock */
async function ask(it, host, t, timed) {
  const typ = it.type, sect = it.section;
  host.innerHTML = `<p><b>${HOW[typ]}</b></p><div id="aud"></div><div id="body"></div><div id="rec"></div><div class="row" id="foot"></div>`;
  const body = host.querySelector('#body'), aud = host.querySelector('#aud'), foot = host.querySelector('#foot');
  const draw = () => { body.innerHTML = ''; return ui(it, body); };
  const audio = async prep => {
    aud.innerHTML = `<div class="box"><div class="row"><b>Audio</b><span class="sp"></span><span class="st mute">Starting in ${prep}</span></div><div class="meter"><i></i></div></div>`;
    await countdown(aud, prep, t, l => aud.querySelector('.st').textContent = 'Starting in ' + Math.ceil(l));
    aud.querySelector('.st').textContent = 'Playing'; await play(it.audio, t, aud); aud.querySelector('.st').textContent = 'Finished';
  };
  if (SPEAK.includes(typ)) {
    if (typ === 'RA' || typ === 'RTS') body.innerHTML = `<div class="text">${esc(it.text)}</div>${it.q ? `<p class="text"><b>${esc(it.q)}</b></p>` : ''}`;
    if (typ === 'DI') body.innerHTML = chart(it.chart);
    if (['RL', 'SGD'].includes(typ)) body.innerHTML = `<p class="mute">Topic: ${esc(it.title)}</p><textarea style="min-height:110px" placeholder="Your notes (not marked)"></textarea>`;
    if (it.audio) await audio(typ === 'RL' || typ === 'SGD' ? 3 : 2);
    const box = host.querySelector('#rec'); box.className = 'box';
    if (it.prep > 1) {
      box.innerHTML = `<div class="row"><b>Prepare</b><span class="sp"></span><span class="timer"></span><button>Start now</button></div><div class="meter"><i></i></div>`;
      box.querySelector('button').onclick = () => box.skip();
      await countdown(box, it.prep, t, l => { box.querySelector('.timer').textContent = mmss(l); box.querySelector('i').style.width = (1 - l / it.prep) * 100 + '%'; });
    }
    if (typ !== 'RS' && typ !== 'ASQ') await tone();
    return {blob: await record(it.time, t, box)};
  }
  const get = draw();
  foot.innerHTML = '<button class="p" id="sub">Submit answer</button><span class="timer" id="tm"></span>';
  let submit; const wait = new Promise(r => submit = r);
  foot.querySelector('#sub').onclick = () => submit();
  if (it.audio) { foot.querySelector('#sub').disabled = true; await audio(it.prep || 2); foot.querySelector('#sub').disabled = false; }
  const tm = foot.querySelector('#tm');
  if (timed(it)) countdown(foot, it.time, t, l => { tm.textContent = mmss(l); tm.classList.toggle('low', l < 15); }).then(submit, () => {});
  await wait; alive(t); foot.skip && foot.skip();
  return {answer: get()};
}
function ui(it, b) {
  const typ = it.type;
  if (WRITE.includes(typ)) {
    b.innerHTML = `${typ === 'SWT' ? `<div class="text card">${esc(it.text)}</div>` : typ === 'WE' ? `<div class="text card">${esc(it.q)}</div>` : ''}<textarea spellcheck="false" autocomplete="off" maxlength="9000"></textarea><p class="mute">Words: <b>0</b></p>`;
    const a = b.querySelector('textarea'); a.oninput = () => b.querySelector('p.mute b').textContent = wordCount(a.value); a.focus({preventScroll: true}); return () => a.value;
  }
  if (it.options) {
    const multi = typ === 'RMM' || typ === 'LMM';
    b.innerHTML = `${it.text ? `<div class="text card">${esc(it.text)}</div>` : ''}${it.q ? `<h3>${esc(it.q)}</h3>` : ''}${it.options.map((o, i) => `<label class="opt"><input type="${multi ? 'checkbox' : 'radio'}" name="o" value="${i}"><span>${esc(o)}</span></label>`).join('')}`;
    return () => [...b.querySelectorAll('input:checked')].map(x => +x.value);
  }
  if (typ === 'WFD') { b.innerHTML = '<textarea spellcheck="false" maxlength="2000" style="min-height:90px"></textarea>'; b.firstChild.focus(); return () => b.firstChild.value; }
  if (typ === 'FBD' || typ === 'LFB') {
    b.innerHTML = `<div class="text card">${esc(it.display).replace(/\[\[(\d+)\]\]/g, (_, n) => typ === 'LFB' ? '<input class="blank" spellcheck="false" autocomplete="off">' : `<select><option value=""></option>${it.blanks[n].options.map(o => `<option>${esc(o)}</option>`).join('')}</select>`)}</div>`;
    return () => [...b.querySelectorAll('select,input')].map(x => x.value);
  }
  if (typ === 'FBG') {
    const fill = it.blanks.map(() => null); let sel = null;
    const put = (slot, w) => { const old = fill.indexOf(w); if (old >= 0) fill[old] = null; fill[slot] = w; sel = null; paint(); };
    const paint = () => {
      b.innerHTML = `<div class="text card">${esc(it.display).replace(/\[\[(\d+)\]\]/g, (_, n) => `<span class="slot ${sel === +n ? 'sel' : ''}" data-n="${n}" ${fill[n] !== null ? 'draggable="true"' : ''}>${fill[n] === null ? '&nbsp;' : esc(it.bank[fill[n]])}</span>`)}<div class="bank">${it.bank.map((w, i) => fill.includes(i) ? '' : `<span class="chip" draggable="true" data-w="${i}">${esc(w)}</span>`).join('')}</div></div>`;
      b.querySelectorAll('.chip').forEach(c => { c.ondragstart = e => e.dataTransfer.setData('text', c.dataset.w); c.onclick = () => { const s = sel ?? fill.indexOf(null); if (s >= 0) put(s, +c.dataset.w); }; });
      b.querySelectorAll('.slot').forEach(s => { const n = +s.dataset.n; s.ondragover = e => e.preventDefault(); s.ondragstart = e => e.dataTransfer.setData('text', fill[n]); s.ondrop = e => { e.preventDefault(); const w = e.dataTransfer.getData('text'); if (w !== '') put(n, +w); }; s.onclick = () => { if (fill[n] !== null) fill[n] = null; sel = n; paint(); }; });
      const bk = b.querySelector('.bank'); bk.ondragover = e => e.preventDefault(); bk.ondrop = e => { e.preventDefault(); const k = fill.indexOf(+e.dataTransfer.getData('text')); if (k >= 0) { fill[k] = null; paint(); } };
    };
    paint(); return () => fill.map(i => i === null ? '' : it.bank[i]);
  }
  if (typ === 'RO') {
    let left = it.boxes.map(x => x.id), right = []; const T = i => it.boxes[i].text;
    const move = (id, side, at) => { left = left.filter(x => x !== id); right = right.filter(x => x !== id); const l = side === 'r' ? right : left; l.splice(at ?? l.length, 0, id); paint(); };
    const paint = () => {
      const p = (id, side, k) => `<div class="para" draggable="true" data-id="${id}" data-k="${k}"><span>${esc(T(id))}</span>${side === 'l' ? '<button data-a="add" title="Move to your order">→</button>' : '<button data-a="up" title="Move up">↑</button><button data-a="dn" title="Move down">↓</button><button data-a="rm" title="Move back">←</button>'}</div>`;
      b.innerHTML = `<div class="ro"><div data-s="l"><b>Paragraphs</b>${left.map((x, k) => p(x, 'l', k)).join('')}</div><div data-s="r"><b>Your order</b>${right.map((x, k) => p(x, 'r', k)).join('')}</div></div>`;
      b.querySelectorAll('.para').forEach(d => { const id = +d.dataset.id, k = +d.dataset.k; d.ondragstart = e => e.dataTransfer.setData('text', id);
        d.querySelectorAll('button').forEach(x => x.onclick = () => ({add: () => move(id, 'r'), rm: () => move(id, 'l'), up: () => k && move(id, 'r', k - 1), dn: () => move(id, 'r', k + 1)}[x.dataset.a])()); });
      b.querySelectorAll('[data-s]').forEach(z => { z.ondragover = e => e.preventDefault(); z.ondrop = e => { e.preventDefault(); const id = +e.dataTransfer.getData('text'), o = e.target.closest('.para'); let at = o ? +o.dataset.k : undefined; if (o && z.dataset.s === 'r') { const from = right.indexOf(id); if (from >= 0 && from < at) at = at; } move(id, z.dataset.s, at); }; });
    };
    paint(); return () => right;
  }
  if (typ === 'HIW') {
    b.innerHTML = `<div class="text card">${it.tokens.map((w, i) => `<span class="hw" data-n="${i}">${esc(w)}</span>`).join(' ')}</div>`;
    b.querySelectorAll('.hw').forEach(s => s.onclick = () => s.classList.toggle('on')); return () => [...b.querySelectorAll('.on')].map(s => +s.dataset.n);
  }
}

// ---------- practice run ----------
async function run(ids, n, ctx, back) {
  stopAll(); stopAll = () => {}; const t = ++token; scrollTo(0, 0);
  const it = await api('item/' + ids[n]);
  main.innerHTML = `<div class="row"><button id="bk">Back</button><span class="mute">Question ${n + 1} of ${ids.length}</span><span class="sp"></span><button id="sk" ${n + 1 >= ids.length ? 'disabled' : ''}>Skip</button></div><h1 style="margin-top:14px">${esc(it.name)}</h1><div id="host"></div>`;
  $('#bk').onclick = back; $('#sk').onclick = () => run(ids, n + 1, ctx, back);
  const host = $('#host');
  try {
    if (SPEAK.includes(it.type)) { const s = await openMic(); s.getTracks().forEach(x => x.stop()); alive(t); }
    const r = await ask(it, host, t, x => !['RA'].includes(x.type));
    host.innerHTML = `<div class="card"><b>Marking your answer…</b>${r.blob ? '<p class="mute">Listening to your recording can take up to a minute on a phone.</p>' : ''}</div>`;
    const res = r.blob ? await api(`speak/${ctx}/${it.id}`, r.blob, true) : await api('answer', {id: it.id, answer: r.answer, ctx});
    alive(t);
    host.innerHTML = feedback(it, res) + `<div class="row"><button class="p" id="nx">${n + 1 < ids.length ? 'Next question' : 'Finish'}</button><button id="ag">Try again</button></div>`;
    $('#nx').onclick = () => n + 1 < ids.length ? run(ids, n + 1, ctx, back) : back();
    $('#ag').onclick = () => run(ids, n, ctx, back); scrollTo(0, 0);
  } catch (e) { if (e === 'left') return; host.innerHTML = `<div class="err">${esc(e.message || e)}.</div><button class="p" id="ag">Try again</button>`; $('#ag').onclick = () => run(ids, n, ctx, back); }
}
function feedback(it, r) {
  const T = r.type, li = a => a.map(x => `<li>${esc(x)}</li>`).join('');
  let d = '';
  if (r.marks) d += `<h3>${T === 'WFD' ? 'Correct sentence' : 'Word by word'}</h3><p class="text">${r.marks.map(m => `<span class="wd ${m.ok ? 'ok' : 'no'}">${esc(m.w)}</span>`).join(' ')}</p><p class="small mute">Underlined red words were missed or changed.</p>`;
  if (T === 'WFD') d += `<p>You wrote: ${esc(r.written) || '<i>nothing</i>'}</p>`;
  if (r.audio) d += `<h3>Your recording</h3><audio controls src="/rec/${esc(r.audio)}"></audio>`;
  if (r.said !== undefined) d += `<p>We heard: “${esc(r.said) || 'nothing'}”</p>`;
  if (r.delivery) d += `<p class="mute">Speed ${r.delivery.wpm} words a minute, hesitations ${r.delivery.pauses}, long pauses ${r.delivery.long}, fillers ${r.delivery.fillers}</p>`;
  if (r.answer) d += `<p>Correct answer: <b>${esc(r.answer)}</b></p>`;
  if (r.options) d += `<h3>Answers</h3>${r.options.map((o, i) => `<div class="opt ${r.correct.includes(i) ? 'ok' : r.chosen.includes(i) ? 'no' : ''}" style="padding:10px 14px;border:1px solid var(--line);border-radius:10px;margin:0 0 6px">${esc(o)} <b>${r.correct.includes(i) ? '(correct)' : ''}${r.chosen.includes(i) ? ' (your choice)' : ''}</b></div>`).join('')}`;
  if (r.right) d += `<h3>Correct order</h3><ol>${li(r.right)}</ol><h3>Your order</h3>${r.order.length ? `<ol>${li(r.order)}</ol>` : '<p>No paragraphs moved.</p>'}`;
  if (r.blanks) d += `<h3>Completed text</h3><p class="text">${esc(r.display).replace(/\[\[(\d+)\]\]/g, (_, n) => { const b = r.blanks[n]; return b.ok ? `<b class="ok">${esc(b.answer)}</b>` : `<b class="no"><s>${esc(b.yours || '(empty)')}</s></b> <b class="ok">${esc(b.answer)}</b>`; })}</p>`;
  if (r.tokens) { const w = Object.fromEntries(r.wrong.map(x => [x.i, x])); d += `<h3>Text with corrections</h3><p class="text">${r.tokens.map((k, i) => w[i] ? `<b class="${r.chosen.includes(i) ? 'ok' : 'no'}">${esc(k)}</b> <b>[${esc(w[i].said)}]</b>` : r.chosen.includes(i) ? `<s class="no">${esc(k)}</s>` : esc(k)).join(' ')}</p><p class="small mute">Green: found. Red: missed or clicked by mistake. The spoken word is in brackets.</p>`; }
  if (r.written !== undefined && T !== 'WFD') d += `<h3>Your answer (${r.wordcount} words)</h3><p style="white-space:pre-line">${esc(r.written) || '<i>Nothing written</i>'}</p>`;
  if (r.hit) d += `<h3>Main points</h3><p>${r.hit.map(x => `<span class="tag g">${esc(x)}</span>`).join(' ')} ${r.miss.map(x => `<span class="tag b">${esc(x)}</span>`).join(' ')}</p><p class="small mute">Green points were found in your answer. Red points were not.</p>`;
  if (r.explain) d += `<h3>Why</h3><p>${esc(r.explain)}</p>`;
  if (r.model) d += `<details open><summary>Model answer</summary><p style="white-space:pre-line">${esc(r.model)}</p></details>`;
  if (it.audio && T !== 'WFD' || it.audio) d += `<details><summary>Listen again and read the transcript</summary><p><audio controls src="/audio/${it.audio}.mp3"></audio></p><p style="white-space:pre-line">${esc(r.transcript)}</p></details>`;
  return `<div class="card"><div class="row" style="align-items:flex-start;gap:36px"><div><div class="mute">Estimated score</div><div class="big">${r.score}</div><div class="mute small">out of 90</div></div>
  <table style="flex:1;min-width:300px;width:auto">${r.traits.map(x => `<tr><td>${esc(x.name)}</td><td style="width:40%"><div class="bar"><i style="width:${x.earned / x.max * 100}%"></i></div></td><td class="n">${x.earned} / ${x.max}</td></tr>`).join('')}</table></div>
  <h3>What to improve</h3><ul class="tips">${li(r.tips)}</ul></div><div class="card">${d}</div>`;
}

// ---------- mock test ----------
const SECT = {speaking: 1, writing: 1, reading: 2, listening: 3}, SNAME = {1: 'Part 1: Speaking and Writing', 2: 'Part 2: Reading', 3: 'Part 3: Listening'};
const LIMIT = {2: 29 * 60, 3: 38 * 60};
async function startMock(n, saved) {
  stopAll(); stopAll = () => {}; const t = ++token; inMock = true;
  const items = await api('mock/' + n), ctx = saved ? saved.ctx : `mock:${n}:${Date.now()}`;
  let pos = saved ? saved.pos : 0, part = 0, left = saved && saved.left != null ? saved.left : null, tick = null;
  const save = (done = false) => api('mockstate', {ctx, n, pos, left, done});
  const intro = (h, p, btn) => new Promise((ok, no) => { main.innerHTML = `<div class="card"><h1>${h}</h1>${p}<div class="row"><button class="p" id="ok">${btn}</button><button id="ex">Leave the test</button></div></div>`; $('#ok').onclick = () => ok(); $('#ex').onclick = () => { no('left'); go('mocks'); }; });
  $('#bar').innerHTML = `<b>Mock test ${n}</b><span class="sp"></span><span class="mute" id="mp"></span><span class="timer" id="mt" style="min-width:90px;text-align:right"></span><button id="ps">Pause and leave</button>`;
  $('#ps').onclick = async () => { clearInterval(tick); await save().catch(() => {}); go('mocks'); };
  try {
    await intro(`Mock test ${n}`, `<p>First, check your microphone and headphones. The next screen records a short sentence so you can hear yourself.</p><p>In Reading, one clock runs for the whole part. Speaking answers are marked while you continue, and you get a full report at the end. If you leave, an unfinished question starts again when you return.</p>`, 'Check microphone');
    for (;;) {
      main.innerHTML = `<div class="card"><h1>Microphone check</h1><p>Say: “I am ready to start my practice test today.”</p><div id="mic" class="box"></div></div>`;
      const b = await record(6, t, $('#mic')); alive(t); const url = URL.createObjectURL(b);
      const again = await new Promise(r => { $('#mic').innerHTML = `<audio controls src="${url}"></audio><p>Can you hear your voice clearly?</p><div class="row"><button class="p" id="y">Yes, continue</button><button id="n">Record again</button></div>`; $('#y').onclick = () => r(false); $('#n').onclick = () => r(true); });
      URL.revokeObjectURL(url); if (!again) break;
    }
    if (!pos) {
      main.innerHTML = '<div class="card"><h1>Personal introduction</h1><p>This part is not marked. Introduce yourself: your name, where you are from, your interests, and why you are learning English.</p><div id="mic" class="box"></div></div>';
      const m = $('#mic'); m.innerHTML = '<div class="row"><b>Prepare</b><span class="sp"></span><span class="timer"></span><button>Start now</button></div>'; m.querySelector('button').onclick = () => m.skip();
      await countdown(m, 25, t, l => m.querySelector('.timer').textContent = mmss(l)); await tone(); await record(30, t, m);
    }
    while (pos < items.length) {
      const it = items[pos], s = SECT[it.section];
      if (s !== part) {
        clearInterval(tick); $('#mt').textContent = '';
        if (part) left = null;
        await intro(SNAME[s], s === 1 ? '<p>Speaking questions come first, then two summaries and one essay. Each question has its own clock.</p>' : s === 2 ? `<p>You have ${Math.round((left ?? LIMIT[2]) / 60)} minutes for all reading questions. Do not spend too long on one question.</p>` : '<p>The audio plays once only. Summarize Spoken Text has 10 minutes, then the other questions have their own clocks.</p>', 'Start this part');
        part = s;
        if (s === 2) { left = left ?? LIMIT[2]; tick = setInterval(() => { if (t !== token) return clearInterval(tick); left--; $('#mt').textContent = mmss(left); $('#mt').classList.toggle('low', left < 120); if (left <= 0) { clearInterval(tick); const b = $('#sub'); if (b) b.click(); } }, 1000); }
      }
      if (s === 2 && left <= 0) { pos = items.findIndex(x => SECT[x.section] === 3); await save(); continue; }
      $('#mp').textContent = `Question ${pos + 1} of ${items.length}`;
      main.innerHTML = `<h1>${esc(it.name)}</h1><div id="host"></div>`; scrollTo(0, 0);
      const r = await ask(it, $('#host'), t, x => SECT[x.section] !== 2);
      $('#host').innerHTML = '<p class="mute">Saving…</p>';
      for (;;) {
        try { r.blob ? await api(`speak/${ctx}/${it.id}`, r.blob, true) : await api('answer', {id: it.id, answer: r.answer, ctx}); break; }
        catch (e) { await new Promise(ok => { $('#host').innerHTML = `<div class="err">Your answer was not saved: ${esc(e.message)}.</div><button class="p" id="rt">Save again</button>`; $('#rt').onclick = ok; }); }
      }
      alive(t); pos++; await save();
    }
    clearInterval(tick); await save(true); report(ctx);
  } catch (e) {
    clearInterval(tick); if (e === 'left') return;
    main.innerHTML = `<div class="err">${esc(e.message || e)}.</div><p>Your finished answers are saved.</p><button class="p" id="bk">Back to mock tests</button>`; $('#bk').onclick = () => go('mocks');
  }
}
async function report(ctx) {
  const t = ++token; if (!H) H = await api('home'); inMock = false; H = await api('home'); bar('mocks');
  let r;
  for (;;) {
    r = await api('report/' + ctx); if (t !== token) return; if (!r.waiting) break;
    main.innerHTML = `<div class="card"><h1>Marking your test…</h1><p>${r.waiting} recording${r.waiting > 1 ? 's' : ''} left to mark. This takes a few minutes. Keep the app open.</p>${r.problem ? `<div class="err">${esc(r.problem)}.</div>` : ''}</div>`;
    await new Promise(ok => setTimeout(ok, 3000)); if (t !== token) return;
  }
  const ty = Object.entries(r.types).sort((a, b) => a[1].score - b[1].score), low = Object.entries(r.skills).sort((a, b) => a[1] - b[1])[0];
  main.innerHTML = `<h1>Mock test ${r.mock}: score report</h1><p class="mute">You answered ${r.answered} of ${r.total} questions.</p>${scoreRow(r)}
  <p class="mute small">These are practice estimates on the 10-90 scale, not official Pearson scores. Pearson does not publish its exact formula.</p>
  <h2>What to work on next</h2><div class="card"><p>Your lowest skill is <b>${low[0]}</b>. Give extra practice to these question types:</p>${ty.slice(0, 4).map(([k, v]) => { const x = r.items.filter(i => i.type === k && !i.skipped).sort((a, b) => a.pct - b.pct)[0]; return `<h3>${esc(r.names[k])} (${v.score})</h3><ul class="tips">${(x ? x.tips.slice(0, 2) : ['You did not answer this question type.']).map(y => `<li>${esc(y)}</li>`).join('')}</ul><button data-t="${k}">Practise this type</button>`; }).join('')}</div>
  <h2>Every question</h2>${r.items.map((i, n) => `<button class="item" data-n="${n}"><span class="mute">${n + 1}</span><span class="sp">${esc(r.names[i.type])}</span><span class="tag ${i.score >= 65 ? 'g' : i.score >= 45 ? 'w' : 'b'}">${i.skipped ? 'Not answered' : i.score}</span></button>`).join('')}`;
  scrollTo(0, 0);
  main.querySelectorAll('[data-t]').forEach(b => b.onclick = () => go('practice', b.dataset.t));
  main.querySelectorAll('[data-n]').forEach(b => b.onclick = async () => { const i = r.items[+b.dataset.n], it = await api('item/' + i.item); main.innerHTML = `<button id="bk">Back to report</button><h1 style="margin-top:14px">${esc(it.name)}</h1>${it.chart ? `<div class="card">${chart(it.chart)}</div>` : ''}${feedback(it, i)}`; $('#bk').onclick = () => report(ctx); scrollTo(0, 0); });
}
