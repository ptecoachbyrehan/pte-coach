'use strict';
/* The same marking as app/scoring.py, for phones. test_parity.py checks that both give the same marks. */
const Score = (() => {
  let RULES = [], SKILLS = {}, DICT = null;
  const NUM = {0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', 20: 'twenty', 30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety', 100: 'hundred'};
  const FILLERS = new Set(['um', 'uh', 'er', 'erm', 'hmm', 'mm', 'ah', 'uhm']);
  const CONNECT = ['however', 'therefore', 'moreover', 'furthermore', 'in addition', 'although', 'whereas', 'while', 'because', 'as a result', 'for example', 'for instance', 'in contrast', 'on the other hand', 'consequently', 'firstly', 'secondly', 'finally', 'in conclusion', 'overall', 'despite', 'since', 'so that', 'thus', 'which', 'similarly', 'nevertheless', 'additionally', 'to conclude', 'to sum up', 'instead', 'meanwhile', 'also', 'but', 'then'];

  // ---------- Python behaviour ----------
  const words = s => s.match(/[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*/g) || [];
  /* Python's round(): exact halves go to the even number */
  function round(x, n = 0) {
    const neg = x < 0, a = Math.abs(x), long = a.toFixed(60), cut = long.length - 60 + n;
    const tail = long.slice(cut), up = Number(a.toFixed(n));
    if (!/^50*$/.test(tail)) return neg ? -up : up;
    const low = Number(n ? long.slice(0, cut) : long.split('.')[0]), last = +long.slice(0, cut).replace('.', '').slice(-1);
    const v = last % 2 ? up : low;
    return neg ? -v : v;
  }
  const strip = (s, chars) => { let a = 0, b = s.length; while (a < b && chars.includes(s[a])) a++; while (b > a && chars.includes(s[b - 1])) b--; return s.slice(a, b); };
  const isUpper = s => s === s.toUpperCase() && s !== s.toLowerCase();
  const isLower = s => s === s.toLowerCase() && s !== s.toUpperCase();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sum = a => a.reduce((x, y) => x + y, 0);
  const pct = (e, m) => m ? clamp(e / m, 0, 1) : 0, est = p => round(10 + 80 * clamp(p, 0, 1));
  const plural = (n, s = 's') => n > 1 ? s : '';

  /* difflib.SequenceMatcher(None, a, b, autojunk=False) */
  function blocks(a, b) {
    const b2j = new Map(); for (let j = 0; j < b.length; j++) { const l = b2j.get(b[j]); l ? l.push(j) : b2j.set(b[j], [j]); }
    const longest = (alo, ahi, blo, bhi) => {
      let bi = alo, bj = blo, bs = 0, j2 = new Map();
      for (let i = alo; i < ahi; i++) {
        const nj = new Map();
        for (const j of b2j.get(a[i]) || []) {
          if (j < blo) continue; if (j >= bhi) break;
          const k = (j2.get(j - 1) || 0) + 1; nj.set(j, k);
          if (k > bs) { bi = i - k + 1; bj = j - k + 1; bs = k; }
        }
        j2 = nj;
      }
      while (bi > alo && bj > blo && a[bi - 1] === b[bj - 1]) { bi--; bj--; bs++; }
      while (bi + bs < ahi && bj + bs < bhi && a[bi + bs] === b[bj + bs]) bs++;
      return [bi, bj, bs];
    };
    const q = [[0, a.length, 0, b.length]], out = [];
    while (q.length) {
      const [alo, ahi, blo, bhi] = q.pop(), m = longest(alo, ahi, blo, bhi), [i, j, k] = m;
      if (k) { out.push(m); if (alo < i && blo < j) q.push([alo, i, blo, j]); if (i + k < ahi && j + k < bhi) q.push([i + k, ahi, j + k, bhi]); }
    }
    return out.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  }
  function opcodes(a, b) {
    const joined = [];
    for (const [i, j, k] of blocks(a, b)) { const l = joined[joined.length - 1]; if (l && l[0] + l[2] === i && l[1] + l[2] === j) l[2] += k; else joined.push([i, j, k]); }
    joined.push([a.length, b.length, 0]);
    const out = []; let i = 0, j = 0;
    for (const [ai, bj, k] of joined) {
      const tag = i < ai && j < bj ? 'replace' : i < ai ? 'delete' : j < bj ? 'insert' : '';
      if (tag) out.push([tag, i, ai, j, bj]);
      i = ai + k; j = bj + k; if (k) out.push(['equal', ai, i, bj, j]);
    }
    return out;
  }
  const ratio = (a, b) => a.length + b.length ? 2 * sum(blocks([...a], [...b]).map(m => m[2])) / (a.length + b.length) : 1;

  // ---------- words ----------
  function norm(s) {
    const out = [];
    for (const w of words(s.toLowerCase().replace(/’/g, "'"))) for (let p of w.split('-')) { p = p.replace(/'/g, ''); if (p) out.push(Object.hasOwn(NUM, p) ? NUM[p] : p); }
    return out;
  }
  function stem(w) {
    for (const s of ['ations', 'ation', 'ingly', 'ings', 'ments', 'ment', 'ies', 'ing', 'ied', 'edly', 'ed', 'ers', 'er', 'es', 'ly', 's', 'e'])
      if (w.endsWith(s) && w.length - s.length >= 3) { w = w.slice(0, -s.length); break; }
    return w.length > 4 && w[w.length - 1] === w[w.length - 2] ? w.slice(0, -1) : w;
  }
  function keyPoints(points, text) {
    const toks = norm(text), st = new Set(toks.map(stem)), set = new Set(toks), joined = ' ' + toks.map(stem).join(' ') + ' ', hit = [], miss = [];
    const phrase = alt => { const a = norm(alt); return !a.length ? false : a.length === 1 ? set.has(a[0]) || st.has(stem(a[0])) : joined.includes(' ' + a.map(stem).join(' ') + ' '); };
    for (const alts of points) (alts.some(a => a.includes(' ') ? phrase(a) : set.has(a) || st.has(stem(a))) ? hit : miss).push(alts[0]);
    return [hit, miss];
  }
  const connectives = t => { const low = ' ' + (t.toLowerCase().match(/[a-z']+/g) || []).join(' ') + ' '; return CONNECT.filter(c => low.includes(` ${c} `)); };
  function copied(resp, src, n = 6) {
    const r = norm(resp), s = norm(src); if (r.length < n) return 0;
    const grams = new Set(), mark = r.map(() => 0);
    for (let i = 0; i + n <= s.length; i++) grams.add(s.slice(i, i + n).join(' '));
    for (let i = 0; i + n <= r.length; i++) if (grams.has(r.slice(i, i + n).join(' '))) mark.fill(1, i, i + n);
    return sum(mark) / r.length;
  }

  // ---------- language checks ----------
  const LETTERS = [..."'abcdefghijklmnopqrstuvwxyzàáâäåçèéêëíïñóôöûü"], LONGEST = 45;
  const SPELL = [['isation', 'ization'], ['ising', 'izing'], ['ised', 'ized'], ['ises', 'izes'], ['ise', 'ize'], ['our', 'or'], ['ours', 'ors'], ['oured', 'ored'], ['ouring', 'oring'], ['tre', 'ter'], ['tres', 'ters'], ['lled', 'led'], ['lling', 'ling'], ['yse', 'yze'], ['ysed', 'yzed'], ['ogue', 'og'], ['ence', 'ense'], ['programme', 'program']];
  function known(w, extra) {
    if (extra.has(w) || DICT.has(w)) return true;
    if (w.endsWith("'s") && known(w.slice(0, -2), extra)) return true;
    for (const [a, b] of SPELL) if (w.endsWith(a) && DICT.has(w.slice(0, -a.length) + b)) return true;
    if (w.includes('-')) return w.split('-').every(p => !p || known(p, extra));
    for (const p of ['non', 'over', 'under', 're', 'un', 'co', 'pre', 'micro', 'multi', 'inter']) if (w.startsWith(p) && w.length - p.length > 3 && DICT.has(w.slice(p.length))) return true;
    return false;
  }
  function correction(w) {
    if (w.length > LONGEST + 3) return w;
    const c = new Set(), add = x => { if (DICT.has(x)) c.add(x); };
    for (let i = 0; i <= w.length; i++) {
      const L = w.slice(0, i), R = w.slice(i);
      if (R) add(L + R.slice(1)); if (R.length > 1) add(L + R[1] + R[0] + R.slice(2));
      for (const l of LETTERS) { if (R) add(L + l + R.slice(1)); add(L + l + R); }
    }
    const plain = s => s.normalize('NFKD').replace(/\p{M}/gu, ''), all = [...c].sort(), same = all.filter(x => plain(x) === plain(w));
    return (same.length ? same : all).reduce((a, b) => a === null || DICT.get(b) > DICT.get(a) ? b : a, null);
  }
  function spelling(text, source = '') {
    const extra = new Set(words(source).map(w => w.toLowerCase())), bad = new Map(); let start = true;
    for (const [w] of text.matchAll(/[A-Za-z]+(?:['’\-][A-Za-z]+)*|[.!?]/g)) {
      if ('.!?'.includes(w)) { start = true; continue; }
      const proper = isUpper(w[0]) && !start; start = false;
      const lw = w.toLowerCase().replace(/’/g, "'");
      if (lw.length < 2 || proper || isUpper(w) && w.length < 6 || bad.has(lw)) continue;
      if (/n't$|'(re|ve|ll|d|m)$/.test(lw) || known(lw, extra)) continue;
      bad.set(lw, correction(lw));
    }
    return [...bad].map(([word, s]) => ({word, suggest: s && s !== word ? s : ''}));
  }
  function grammar(text) {
    const out = [], flat = text.replace(/\s+/g, ' '), t = flat.trim();
    for (const [rx, tip] of RULES) for (const m of flat.matchAll(rx)) out.push({text: m[0].trim().slice(0, 70), tip});
    for (const s of t.split(/(?<=[.!?])\s+/)) {
      if (s && isLower(s[0])) out.push({text: s.slice(0, 35) + '…', tip: 'Start every sentence with a capital letter.'});
      if (words(s).length > 60) out.push({text: s.slice(0, 35) + '…', tip: 'This sentence is very long. Check the punctuation.'});
    }
    if (/(?<![A-Za-z])i(?![A-Za-z.'’])/.test(flat)) out.push({text: 'i', tip: "Always write 'I' as a capital letter."});
    if (/\s[,.;!?]|[,;][A-Za-z]/.test(flat)) out.push({text: 'spacing', tip: 'Put a space after a comma or full stop, never before.'});
    if (t && !'.!?"”'.includes(t[t.length - 1])) out.push({text: '…' + t.slice(-20), tip: 'End with a full stop.'});
    const seen = new Set(); return out.filter(g => { const k = g.text + '\n' + g.tip; return !seen.has(k) && seen.add(k); });
  }
  function lexical(text) {
    const w = norm(text).filter(x => /^[a-z]+$/.test(x)); if (!w.length) return [0, 0];
    const win = []; for (let i = 0; i < Math.max(1, w.length - 24); i += 25) { const p = w.slice(i, i + 50); win.push(new Set(p).size / p.length); }
    return [sum(win) / win.length, w.filter(x => x.length >= 7).length / w.length];
  }

  // ---------- results ----------
  function result(it, traits, tips, points, more = {}) {
    const [e, m] = points || [sum(traits.map(t => t[1])), sum(traits.map(t => t[2]))];
    return {type: it.type, earned: round(e, 2), max: round(m, 2), pct: round(pct(e, m), 3), score: est(pct(e, m)), traits: traits.map(([name, a, max]) => ({name, earned: round(+a, 1), max})),
      tips: tips.length ? tips : ['Excellent. Keep this level and try the next one.'], model: it.model || '', explain: it.explain || '', transcript: it.text || '', ...more};
  }
  function align(ref, hyp) {
    const a = [], disp = [], b = norm(hyp); let ins = 0;
    for (const w of ref.trim().split(/\s+/)) norm(w).forEach((p, j) => { a.push(p); disp.push(j ? '' : w); });
    const ok = a.map(() => false);
    for (const [tag, i1, i2, j1, j2] of opcodes(a, b)) {
      if (tag === 'equal') ok.fill(true, i1, i2);
      else if (tag === 'replace') {
        for (let i = i1, j = j1; i < i2 && j < j2; i++, j++) if (a[i].length > 4 && ratio(a[i], b[j]) > 0.86) ok[i] = true;
        if (a.slice(i1, i2).join('') === b.slice(j1, j2).join('')) ok.fill(true, i1, i2);
        ins += Math.max(0, j2 - j1 - (i2 - i1));
      } else if (tag === 'insert') ins += b.slice(j1, j2).filter(w => !FILLERS.has(w)).length;
    }
    const marks = [];
    disp.forEach((d, i) => { if (d) marks.push({w: d, ok: ok[i]}); else if (marks.length) { const l = marks[marks.length - 1]; l.ok = l.ok && ok[i]; } });
    return [marks, ok.filter(Boolean).length, a.length, ins];
  }
  function delivery(sp, fast = 200) {
    const ws = sp.words, n = ws.length;
    if (n < 2) return [0, 0, {wpm: 0, pauses: 0, long: 0, fillers: 0, unclear: []}, ['We heard almost nothing. Check the microphone, then start speaking as soon as the recording begins.']];
    const wpm = n / Math.max(0.5, ws[n - 1].e - ws[0].s) * 60, gaps = ws.slice(1).map((b, i) => b.s - ws[i].e);
    const stop = ws.slice(0, -1).map(a => { const c = a.w.trim().slice(-1); return '.,;:?!'.includes(c); });
    const hes = gaps.filter((g, i) => g > (stop[i] ? 0.9 : 0.5)).length, long = gaps.filter(g => g > 1.5).length;
    const toks = norm(ws.map(w => w.w).join(' ')), fill = toks.filter(t => FILLERS.has(t)).length, rep = toks.slice(1).filter((t, i) => t === toks[i]).length;
    let flu = 5 - Math.min(2.5, 0.65 * ((hes + fill + rep) / (n / 25))) - Math.min(1.5, 0.6 * long);
    if (wpm < 110) flu -= Math.min(2.5, (110 - wpm) / 22);
    if (wpm > fast) flu -= Math.min(1.5, (wpm - fast) / 30);
    const probs = ws.map(w => w.p), weak = probs.filter(p => p < 0.5).length / n;
    let pro = clamp((sum(probs) / n - 0.45) / 0.09, 0, 5) - 4 * Math.max(0, weak - 0.05);
    flu = round(clamp(flu, 0, 5) * 2) / 2; pro = round(clamp(pro, 0, 5) * 2) / 2;
    const unclear = []; for (const w of ws) { const c = strip(w.w, ' .,;:?!"').toLowerCase(); if (w.p < 0.5 && c.length > 3 && !unclear.includes(c)) unclear.push(c); }
    const tips = [];
    if (wpm < 110) tips.push(`You spoke at ${round(wpm)} words a minute. Aim for a steady 120-160 without rushing.`);
    else if (wpm > fast) tips.push(`You spoke at ${round(wpm)} words a minute, which is too fast. Slow down to 130-170 so every word is clear.`);
    if (long) tips.push(`You had ${long} long pause${plural(long)} (over 1.5 seconds). Keep going, even if you make a mistake.`);
    else if (hes > 1) tips.push(`${hes} short hesitations broke your rhythm. Speak in groups of words and pause only at punctuation.`);
    if (fill) tips.push("Remove filler sounds such as 'um' and 'er'.");
    if (rep) tips.push('Do not repeat or correct yourself. It lowers fluency more than a small mistake does.');
    if (unclear.length) tips.push('These words were unclear. Say each one slowly five times: ' + unclear.slice(0, 6).join(', ') + '.');
    return [flu, pro, {wpm: round(wpm), pauses: hes, long, fillers: fill, unclear: unclear.slice(0, 8)}, tips];
  }
  const missedWords = marks => marks.filter(m => !m.ok).map(m => strip(m.w, '.,;:?!'));

  function speaking(it, sp) {
    const t = it.type, said = sp.text;
    if (t === 'ASQ') {
      const toks = ' ' + norm(said).join(' ') + ' ', ok = it.answers.some(a => { const x = ' ' + norm(a).join(' '); return toks.includes(x + ' ') || toks.includes(x + 's '); });
      return result(it, [['Vocabulary', +ok, 1]], ok ? ['Correct.'] : [`The answer is '${it.answers[0]}'. Answer with one or a few words only, straight after the question.`], null, {said, answer: it.answers[0]});
    }
    const [flu, pro, info, tips] = delivery(sp, {RS: 255, RA: 215}[t] || 200);
    if (sp.words.length < 2) {
      const marks = t === 'RA' || t === 'RS' ? align(it.text, said)[0] : null;
      return result(it, [['Content', 0, {RA: 5, RS: 3}[t] || 6], ['Oral fluency', 0, 5], ['Pronunciation (estimate)', 0, 5]], tips, null, {said, delivery: info, ...(marks && marks.length ? {marks} : {hit: [], miss: it.points.map(p => p[0])})});
    }
    if (t === 'RA' || t === 'RS') {
      const [marks, right, total, ins] = align(it.text, said), missed = missedWords(marks), t2 = []; let con, cmax;
      if (t === 'RA') { cmax = 5; con = clamp(1 - (total - right + ins) / total, 0, 1) * 5; if (con < 0.5) con = 0; }
      else { cmax = 3; const r = right / total; con = r >= 0.999 && ins === 0 ? 3 : r >= 0.5 ? 2 : r >= 0.2 ? 1 : 0; }
      if (missed.length) t2.push('Missed or changed words: ' + missed.slice(0, 8).join(', ') + '.');
      if (t === 'RS' && con < 3) t2.push('Listen for the meaning and repeat it in groups of 3-4 words. If you forget a part, keep the rest in the correct order.');
      if (t === 'RA' && con < 4) t2.push('Use the preparation time to read the text aloud once, and mark the long words.');
      return result(it, [['Content', con, cmax], ['Oral fluency', con ? flu : 0, 5], ['Pronunciation (estimate)', con ? pro : 0, 5]], [...t2, ...tips], null, {marks, said, delivery: info});
    }
    const [hit, miss] = keyPoints(it.points, said), n = norm(said).length, want = {DI: 60, RL: 65, SGD: 150, RTS: 60}[t], cw = connectives(said), t2 = [];
    const cov = hit.length / Math.max(1, it.points.length * 0.85);
    let con = 6 * clamp(0.72 * Math.min(1, cov) + 0.18 * Math.min(1, n / want) + 0.10 * Math.min(1, cw.length / 3), 0, 1);
    if (t === 'RTS' && copied(said, it.text, 7) > 0.5) { con = Math.min(con, 2); t2.push('You mostly repeated the prompt. Speak to the person in the situation, in your own words.'); }
    if (!hit.length || n < 5) { con = 0; t2.push('Your answer did not touch the main points, so content is 0 and the whole answer gets 0. A memorised template alone is not enough.'); }
    if (miss.length) t2.push((t === 'DI' ? 'Mention these features: ' : 'Points you could add: ') + miss.slice(0, 5).join(', ') + '.');
    if (n < want * 0.75) t2.push(`You said ${n} words. Aim for about ${want} or more and use most of the recording time.`);
    if (cw.length < 2) t2.push("Join your ideas with words such as 'however', 'whereas', 'as a result' and 'overall'.");
    con = round(con * 2) / 2;
    return result(it, [['Content (estimate)', con, 6], ['Oral fluency', con ? flu : 0, 5], ['Pronunciation (estimate)', con ? pro : 0, 5]], [...t2, ...tips], null, {said, delivery: info, hit, miss});
  }

  function writing(it, text) {
    const t = it.type; text = (text || '').trim();
    const n = words(text).length, caps = isUpper(text) && n > 3, source = t !== 'WE' ? it.text : it.q + ' ' + it.text;
    const [hit, miss] = keyPoints(it.points, text), sp = n ? spelling(text, source) : [], gr = n ? grammar(text) : [], cons = connectives(text);
    const cov = hit.length / Math.max(1, it.points.length * 0.8), [ttr, longw] = lexical(text), cp = copied(text, source), dens = gr.length / Math.max(1, n / 50);
    const gram = !gr.length || t === 'WE' && gr.length <= 1 ? 2 : dens <= 2.2 ? 1 : 0, tips = [], sents = text.split(/(?<=[.!?])\s+/).filter(s => words(s).length);
    const spl = !sp.length ? 2 : sp.length === 1 ? 1 : 0, half = v => round(v * 2) / 2;
    let form, con, tr;
    if (t === 'SWT') {
      form = +(sents.length === 1 && '.!?'.includes(text.slice(-1)) && n >= 5 && n <= 75 && !caps);
      if (!form) tips.push(`Form is 0, so the whole answer gets 0. Write exactly one sentence of 5-75 words ending in a full stop. You wrote ${sents.length} sentence${sents.length !== 1 ? 's' : ''} and ${n} words.`);
    } else if (t === 'SST') {
      form = caps || n < 40 || n > 100 || !/[.!?]/.test(text) ? 0 : n >= 50 && n <= 70 ? 2 : 1;
      if (form < 2) tips.push(`You wrote ${n} words. Full form marks need 50-70 words. Under 40 or over 100 gives zero for the whole answer.`);
    } else {
      form = caps || n < 120 || n > 380 || (text.match(/[.!?]/g) || []).length < 3 ? 0 : n >= 200 && n <= 300 ? 2 : 1;
      if (form < 2) tips.push(`You wrote ${n} words. Write 200-300 words for full form marks. Under 120 or over 380 gives zero for the whole essay.`);
    }
    if (miss.length) tips.push('Ideas to include: ' + miss.slice(0, 5).join(', ') + '.');
    if (t !== 'WE') {
      con = 4 * clamp(0.85 * Math.min(1, cov) + 0.15 * Math.min(1, cons.length / 2), 0, 1);
      if (cp > 0.6) { con = Math.min(con, 2); tips.push('Most of this is copied from the text. Keep the key words but change the sentence structure.'); }
      if (!hit.length) con = 0;
      con = half(con);
      tr = [['Content (estimate)', con, 4], ['Form', form, t === 'SWT' ? 1 : 2], ['Grammar (estimate)', gram, 2], ['Vocabulary (estimate)', n < 5 ? 0 : !sp.length && ttr > 0.6 ? 2 : sp.length <= 2 ? 1 : 0, 2]];
      if (t === 'SST') tr.push(['Spelling', spl, 2]);
    } else {
      const paras = text.split(/\n\s*\n|\n/).filter(p => words(p).length > 12);
      const examples = /\b(for example|for instance|such as|in my (country|city|experience)|a good example)\b/i.test(text), concl = /\b(in conclusion|to conclude|to sum up|in summary|overall)\b/i.test(text);
      const opinion = /\b(i (?:strongly |firmly |partly |completely )?(?:believe|agree|disagree|think|argue)|in my (?:opinion|view)|this essay|my view)\b/i.test(text);
      con = 6 * clamp(0.62 * Math.min(1, cov) + 0.14 * examples + 0.12 * opinion + 0.12 * Math.min(1, n / 220), 0, 1);
      if (cp > 0.4) { con = Math.min(con, 2); tips.push('Too much of the question is copied. Say it in your own words.'); }
      if (hit.length < 2) con = Math.min(con, hit.length ? 2 : 0);
      const dsc = 6 * clamp(0.34 * Math.min(1, paras.length / 4) + 0.36 * Math.min(1, cons.length / 7) + 0.15 * concl + 0.15 * opinion, 0, 1);
      const glr = 6 * clamp(0.40 * clamp((ttr - 0.55) / 0.2, 0, 1) + 0.35 * clamp(longw / 0.24, 0, 1) + 0.25 * clamp(1 - dens / 3, 0, 1), 0, 1) * Math.min(1, n / 150);
      if (paras.length < 4) tips.push('Use four paragraphs: introduction, two main ideas, conclusion. Leave an empty line between them.');
      if (!opinion) tips.push('State your opinion clearly in the introduction.');
      if (!examples) tips.push("Support a main idea with a specific example ('For example, ...').");
      if (!concl) tips.push('Finish with a short conclusion that repeats your opinion in new words.');
      if (cons.length < 5) tips.push('Use more linking words: however, therefore, moreover, as a result.');
      con = half(con);
      tr = [['Content (estimate)', con, 6], ['Form', form, 2], ['Structure and coherence (estimate)', half(dsc), 6], ['Grammar (estimate)', gram, 2], ['Linguistic range (estimate)', half(glr), 6],
        ['Vocabulary (estimate)', ttr > 0.70 && longw > 0.20 ? 2 : longw > 0.11 ? 1 : 0, 2], ['Spelling', spl, 2]];
    }
    if (sp.length) tips.push('Check spelling: ' + sp.slice(0, 6).map(s => s.suggest ? `${s.word} → ${s.suggest}` : s.word).join(', ') + '.');
    if (gr.length) tips.push('Check grammar: ' + gr.slice(0, 4).map(g => `“${g.text}”: ${g.tip}`).join(' '));
    let total = null;
    if (con === 0 || form === 0) {
      tr = tr.map(([a, b, c]) => [a, /^(Content|Form)/.test(a) ? b : 0, c]); total = [0, sum(tr.map(x => x[2]))];
      if (con === 0 && form) tips.unshift('Content is 0, so the whole answer gets 0. Write about the main points of this topic.');
    }
    return result(it, tr, tips, total, {written: text, wordcount: n, hit, miss, spelling: sp, grammar: gr});
  }

  const uniq = a => [...new Set(a || [])].sort((x, y) => x - y);
  function choice(it, ans) {
    const t = it.type;
    if (t === 'RMM' || t === 'LMM') {
      ans = uniq(ans); const good = ans.filter(a => it.correct.includes(a)).length, bad = ans.length - good, tips = [];
      if (bad) tips.push(`${bad} wrong choice${plural(bad)} took away ${bad} mark${plural(bad)}. Choose an option only when you can point to the evidence.`);
      if (good < it.correct.length) tips.push(`There were ${it.correct.length} correct answers and you found ${good}.`);
      return result(it, [['Correct choices', Math.max(0, good - bad), it.correct.length]], tips, null, {chosen: ans, correct: it.correct, options: it.options});
    }
    if (['RMS', 'LMS', 'HCS', 'SMW'].includes(t)) {
      const a = Array.isArray(ans) && ans.length ? ans[0] : Number.isInteger(ans) ? ans : null, ok = it.correct.includes(a);
      const tip = {RMS: 'Read the question first, then find the sentence that answers it. Wrong options often use words from the text with a different meaning.', LMS: 'Read the question before the audio starts and listen for that one idea only.',
        HCS: 'Take short notes of the main idea. Remove summaries with one wrong detail or a detail that was never said.', SMW: "Follow the direction of the talk. The missing words must finish the speaker's idea, not only fit the grammar."}[t];
      return result(it, [['Correct answer', +ok, 1]], ok ? [] : [tip], null, {chosen: a === null ? [] : [a], correct: it.correct, options: it.options});
    }
    if (t === 'RO') {
      const pos = (ans || []).filter(i => Number.isInteger(i) && i >= 0 && i < it.boxes.length), real = pos.map(i => it.boxes[i].id), e = real.slice(1).filter((b, i) => b === real[i] + 1).length;
      const right = [...it.boxes].sort((a, b) => a.id - b.id).map(b => b.text);
      return result(it, [['Correct pairs', e, right.length - 1]], e === right.length - 1 ? [] : ["Find the topic sentence first: it has no words like 'this', 'they' or 'however' pointing back. Then link each pronoun to its noun."], null, {order: pos.map(i => it.boxes[i].text), right});
    }
    if (['FBD', 'FBG', 'LFB'].includes(t)) {
      const rows = it.blanks.map((b, i) => { const y = ((ans || [])[i] || '').trim(); return {yours: y, answer: b.answer, ok: y.toLowerCase() === b.answer.toLowerCase()}; }), e = rows.filter(r => r.ok).length, tips = [];
      if (e < rows.length) tips.push(`Learn these words with the words around them: ${rows.filter(r => !r.ok).map(r => r.answer).join(', ')}.`,
        t === 'LFB' ? 'Write the words on paper while you listen, then type them. Check the plural -s and the -ed ending.' : 'Decide the word type first (noun, verb, adjective), then choose the word that normally goes with its neighbour.');
      return result(it, [['Correct blanks', e, rows.length]], tips, null, {blanks: rows, display: it.display});
    }
    if (t === 'HIW') {
      ans = uniq(ans); const w = new Set(it.wrong.map(x => x.i)), good = ans.filter(a => w.has(a)).length, bad = ans.length - good, tips = [];
      if (bad) tips.push(`${bad} wrong click${plural(bad)} took away marks. Click only when you are sure.`);
      if (good < w.size) tips.push('Follow the text with your mouse at the speed of the speaker, and keep your eyes one word ahead.');
      return result(it, [['Incorrect words found', Math.max(0, good - bad), w.size]], tips, null, {chosen: ans, wrong: it.wrong, tokens: it.tokens});
    }
    if (t === 'WFD') {
      const low = s => words(s).map(w => w.toLowerCase().replace(/’/g, "'")), a = low(it.text), ok = a.map(() => false);
      for (const [tag, i1, i2] of opcodes(a, low(ans || ''))) if (tag === 'equal') ok.fill(true, i1, i2);
      const marks = words(it.text).map((w, i) => ({w, ok: ok[i]})), missed = missedWords(marks);
      return result(it, [['Correct words', ok.filter(Boolean).length, a.length]], missed.length ? ['Missed or misspelled: ' + missed.join(', ') + '.', 'Write the first letters of every word while you listen, then rebuild the sentence. Check plurals and articles.'] : [], null, {marks, written: ans || ''});
    }
    throw new Error('Unknown question type ' + t);
  }

  const SPEAKING = ['RA', 'RS', 'DI', 'RL', 'ASQ', 'SGD', 'RTS'], WRITING = ['SWT', 'WE', 'SST'];
  function score(it, {answer = null, speech = null} = {}) {
    if (SPEAKING.includes(it.type)) return speaking(it, speech || {text: '', words: []});
    return WRITING.includes(it.type) ? writing(it, answer) : choice(it, answer);
  }
  function report(rows) {
    const agg = {}, types = {};
    for (const r of rows) {
      for (const s of SKILLS[r.type]) { const a = agg[s] = agg[s] || [0, 0]; a[0] += r.earned; a[1] += r.max; }
      const a = types[r.type] = types[r.type] || [0, 0, 0]; a[0] += r.earned; a[1] += r.max; a[2]++;
    }
    const map = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)])), skills = map(agg, v => est(pct(...v))), v = Object.values(skills);
    return {skills, overall: v.length ? round(sum(v) / v.length) : 10, types: map(types, x => ({score: est(pct(x[0], x[1])), n: x[2]}))};
  }
  return {
    init(rules, types) { RULES = rules.map(([r, m]) => [new RegExp(r, 'gi'), m]); SKILLS = Object.fromEntries(Object.entries(types).map(([t, v]) => [t, v[2]])); },
    dictionary(text) { DICT = new Map(text.split('\n').map(l => { const i = l.indexOf(' '); return [l.slice(0, i), +l.slice(i + 1)]; })); },
    ready: () => !!DICT, needsDictionary: t => WRITING.includes(t), score, report, est, round
  };
})();
