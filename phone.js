'use strict';
/* Loaded after app.js (the Windows app's screens) and replaces only what is different on a phone. */
api = async function (path, body, raw) { const j = await Engine.api(path, body, raw); if (j && j.signin) { signIn('login', '', j.note); throw 'left'; } return j; };
Object.assign(HOW, {DI: 'Study the image, then describe it in 40 seconds. Turn your phone sideways to see it larger.', RO: 'Put the paragraphs in the right order with the arrow buttons.', FBG: 'Tap a word to fill the next gap. Tap a filled gap to empty it.', HIW: 'Listen and tap the words that are DIFFERENT from what you hear. Wrong taps lose marks.'});

// ---------- sound: iPhones only allow it after a tap, so one player and one context are opened then and kept ----------
const Sound = {
  el: new Audio(), ctx: null, open: false,
  unlock() {
    Sound.ctx = Sound.ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (Sound.ctx.state !== 'running') Sound.ctx.resume().catch(() => {});
    if (!Sound.open && Sound.el.paused) { Sound.el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; Sound.el.play().then(() => Sound.open = true, () => {}); }
  }
};
Sound.el.setAttribute('playsinline', '');
['click', 'touchend', 'keydown'].forEach(e => addEventListener(e, Sound.unlock, true));

play = async function (hash, t, el) {
  const url = URL.createObjectURL(await Engine.audio(hash)); alive(t);
  const a = Sound.el, prev = stopAll; let dead = false;
  try {
    await new Promise((ok, no) => {
      stopAll = () => { dead = true; a.pause(); prev(); no('left'); };
      a.ontimeupdate = () => { if (a.duration && !dead) el.querySelector('i').style.width = a.currentTime / a.duration * 100 + '%'; };
      a.onended = () => t === token ? ok() : no('left');
      a.onerror = () => no(new Error('The audio for this question could not be played'));
      a.src = url;
      a.play().catch(e => {
        if (dead || e.name !== 'NotAllowedError') return dead ? 0 : no(new Error('The audio for this question could not be played'));
        const b = document.createElement('button'); b.className = 'p'; b.textContent = 'Tap to play the audio'; b.onclick = () => { b.remove(); a.play().catch(no); }; el.append(b);
      });
    });
  } finally { a.onended = a.onerror = a.ontimeupdate = null; URL.revokeObjectURL(url); }
};
tone = function () {
  const c = Sound.ctx; if (!c) return Promise.resolve(); if (c.state !== 'running') c.resume().catch(() => {});
  const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.value = .12; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + .18);
  return new Promise(r => setTimeout(r, 230));
};
openMic = async function () {
  if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('This browser cannot record your voice. Open the app in Chrome on Android, or Safari on iPhone');
  try { return await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: true, autoGainControl: true}}); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow the microphone for this page in your browser settings, then try again' : 'The microphone could not be opened. Close other apps that use it and try again'); }
};
record = async function (sec, t, box) {
  const st = await openMic(), stopMic = () => st.getTracks().forEach(x => x.stop()); if (t !== token) { stopMic(); throw 'left'; }
  Speech.warm();
  const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m)), rec = new MediaRecorder(st, mime ? {mimeType: mime} : {}), parts = [];
  const c = Sound.ctx, an = c && c.createAnalyser(), src = c && c.createMediaStreamSource(st), buf = new Uint8Array(512); if (c) { if (c.state !== 'running') c.resume().catch(() => {}); src.connect(an); }
  const close = () => { stopMic(); if (src) src.disconnect(); }, prev = stopAll; stopAll = () => { close(); prev(); };
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  box.innerHTML = `<div class="row"><b class="no">Recording</b><span class="sp"></span><span class="timer"></span><button class="p">Finish</button></div><div class="meter rec"><i></i></div><div class="meter lvl"><i></i></div><div class="small mute">The lower line shows your voice level.</div>`;
  const stopped = new Promise(r => rec.onstop = r); rec.start(); box.querySelector('button').onclick = () => box.skip(); box.scrollIntoView({block: 'nearest'});
  try {
    await countdown(box, sec, t, left => {
      box.querySelector('.timer').textContent = mmss(left); box.querySelector('.rec i').style.width = (1 - left / sec) * 100 + '%';
      if (an) { an.getByteTimeDomainData(buf); box.querySelector('.lvl i').style.width = Math.min(100, Math.max(...buf.map(v => Math.abs(v - 128))) / 128 * 160) + '%'; }
    });
  } finally { if (rec.state !== 'inactive') rec.stop(); await stopped; close(); }
  return new Blob(parts, {type: rec.mimeType || mime || 'audio/mp4'});
};

// ---------- screens ----------
const feedbackPC = feedback;
feedback = (it, r) => feedbackPC(it, {...r, tips: r.tips.map(x => x.replace('wrong click', 'wrong tap').replace('Click only', 'Tap only').replace('with your mouse', 'with your finger'))})
  .replace(/src="\/rec\/([^"]+)"/g, 'data-rec="$1"').replace(/src="\/audio\/([^"]+)\.mp3"/g, 'data-aud="$1"');
/* Players for recordings and transcripts get their sound when they appear */
new MutationObserver(() => document.querySelectorAll('audio[data-rec],audio[data-aud]').forEach(async a => {
  const {rec, aud} = a.dataset; a.removeAttribute('data-rec'); a.removeAttribute('data-aud');
  const url = rec ? await Engine.urlOf(rec) : await Engine.audio(aud).then(b => URL.createObjectURL(b), () => null);
  if (url) a.src = url; else a.outerHTML = `<span class="mute">${rec ? 'This recording is not on this phone.' : 'Connect to the internet to listen again.'}</span>`;
})).observe(main, {childList: true, subtree: true});
const accountPC = accountPage;
accountPage = () => {
  accountPC();
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  main.insertAdjacentHTML('beforeend', `<div class="card"><h2 style="margin-top:0">Put the app on your home screen</h2><p>${ios ? 'In Safari, tap the Share button, then “Add to Home Screen”.' : 'Open the browser menu (three dots), then tap “Add to Home screen” or “Install app”.'}</p>${Install.ask ? '<button class="p" id="inst">Install now</button>' : ''}</div>`);
  if ($('#inst')) $('#inst').onclick = () => { Install.ask.prompt(); Install.ask = null; $('#inst').remove(); };
};
HIDDEN.account[1] = accountPage;
const Install = {ask: null}; addEventListener('beforeinstallprompt', e => { e.preventDefault(); Install.ask = e; });

// ---------- keep the screen on during a question ----------
let awake = null;
setInterval(async () => {
  const need = document.visibilityState === 'visible' && (inMock || !!$('#rec,#sub'));
  try { if (need && !awake && navigator.wakeLock) { awake = await navigator.wakeLock.request('screen'); awake.onrelease = () => awake = null; } else if (!need && awake) await awake.release(); } catch (e) { /* not allowed now */ }
}, 3000);
// closes the app soon after the owner stops this account, also in the middle of a question
setInterval(() => { const a = Engine.info(); if (!a.user && a.note && document.body.className !== 'signin') signIn('login', '', a.note); }, 3000);
addEventListener('beforeunload', e => { if (inMock) e.preventDefault(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
Engine.start().then(() => go('today'));
