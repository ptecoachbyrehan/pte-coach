'use strict';
/* Turns a recording into words with times and clearness, on the phone itself. The heavy work runs in speech-worker.js. */
const Speech = (() => {
  let worker = null, jobs = new Map(), n = 0, ready = null, got = {};
  const notReady = m => Object.assign(new Error(m), {notReady: true});
  function toast(html) { const t = document.getElementById('toast'); if (!t) return; t.hidden = !html; if (html) t.innerHTML = html; }
  function start() {
    worker = new Worker('speech-worker.js', {type: 'module'});
    worker.onmessage = ({data: m}) => {
      if (m.progress) {
        got[m.progress.file] = [m.progress.loaded, m.progress.total]; const v = Object.values(got), a = v.reduce((s, x) => s + x[0], 0), b = v.reduce((s, x) => s + x[1], 0);
        if (b > 5e6 && a < b) toast(`Getting the speech checker, only once: ${Math.round(a / 1e6)} of ${Math.round(b / 1e6)} MB<div class="meter"><i style="width:${a / b * 100}%"></i></div>`); else toast('');
        return;
      }
      const j = jobs.get(m.id); if (!j) return; jobs.delete(m.id); m.error ? j.no(m.load ? notReady(m.error) : new Error(m.error)) : j.ok(m.result);
    };
    worker.onerror = e => { e.preventDefault(); reset('The speech checker stopped. Please try again'); };
  }
  function reset(msg) { toast(''); if (worker) worker.terminate(); worker = null; ready = null; got = {}; for (const j of jobs.values()) j.no(notReady(msg)); jobs.clear(); }
  function send(type, data, move) { if (!worker) start(); return new Promise((ok, no) => { const id = ++n; jobs.set(id, {ok, no}); worker.postMessage({id, type, ...data}, move || []); }); }
  function warm() { ready = ready || send('load').finally(() => toast('')); ready.catch(() => { ready = null; }); return ready; }
  /* any recording format -> one channel, 16,000 samples a second */
  async function samples(blob) {
    const c = Sound.ctx || new (window.AudioContext || window.webkitAudioContext)(), data = await blob.arrayBuffer(), a = await c.decodeAudioData(data.slice(0)).catch(() => new OfflineAudioContext(1, 16000, 16000).decodeAudioData(data));
    const o = new OfflineAudioContext(1, Math.max(1, Math.ceil(a.duration * 16000)), 16000), s = o.createBufferSource(); s.buffer = a; s.connect(o.destination); s.start();
    return (await o.startRendering()).getChannelData(0);
  }
  async function listen(blob) {
    if (!blob || blob.size < 200) return {text: '', words: []};
    const pcm = new Float32Array(await samples(blob));
    await warm(); return send('listen', {pcm}, [pcm.buffer]);
  }
  return {listen, samples, ready: warm, warm: () => { warm().catch(() => {}); }};
})();
