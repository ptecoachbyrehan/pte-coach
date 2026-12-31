'use strict';
/* Loaded after app.js (the Windows app's screens) and replaces only what is different on a phone. */
api = async function (path, body, raw) { const j = await Engine.api(path, body, raw); if (j && j.signin) { signIn('login', '', j.note); throw 'left'; } return j; };
Object.assign(HOW, {DI: 'Study the image, then describe it in 40 seconds. Turn your phone sideways to see it larger.', RO: 'Put the paragraphs in the right order with the arrow buttons.', FBG: 'Tap a word to fill the next gap. Tap a filled gap to empty it.', HIW: 'Listen and tap the words that are DIFFERENT from what you hear. Wrong taps lose marks.'});

// ---------- sound: iPhones only allow it after a tap, so one player and one context are opened then and kept ----------
const APPLE = /Apple/.test(navigator.vendor);  // every browser on an iPhone
/* A tenth of a second of silence. Safari refuses to play a sound file with nothing in it. */
const SILENCE = 'data:audio/wav;base64,' + btoa('RIFF\x44\x03\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0\x40\x1f\0\0\x40\x1f\0\0\x01\0\x08\0data\x20\x03\0\0' + '\x80'.repeat(800));
const Sound = {
  el: new Audio(), ctx: null, open: false, busy: false,  // busy: recording now, so nothing may be played
  unlock() {
    Sound.ctx = Sound.ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (Sound.ctx.state !== 'running') Sound.ctx.resume().catch(() => {});
    if (!Sound.open && !Sound.busy && Sound.el.paused) { Sound.el.src = SILENCE; Sound.el.play().then(() => Sound.open = true, () => {}); }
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
  const get = audio => navigator.mediaDevices.getUserMedia({audio});
  try { return await get({echoCancellation: false, noiseSuppression: true, autoGainControl: true}); }
  catch (e) {
    if (e.name !== 'NotAllowedError') { await new Promise(r => setTimeout(r, 500)); try { return await get(true); } catch (x) { e = x; } }  // the phone may still be closing the last sound
    if (e.name !== 'NotAllowedError') throw new Error(`The microphone could not be opened (${e.name}). End any phone call, close other apps that use the microphone and try again`);
    throw new Error(APPLE ? 'The microphone is blocked. In Safari, tap the page button in the address bar, then Website Settings, and set Microphone to Allow. If you do not see it, open the iPhone Settings, then Apps, Safari, Microphone, and choose Allow. Then close this page and open it again'
      : 'The microphone is blocked. Allow the microphone for this page in your browser settings, then try again');
  }
};
const MicInfo = {};  // what happened in the last recording, for the microphone test
/* Safari can record WebM but cannot always read it back, so an iPhone uses its own format. */
const FORMATS = APPLE ? ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus'] : ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];
record = async function (sec, t, box) {
  const st = await openMic(), track = st.getAudioTracks()[0], stopMic = () => st.getTracks().forEach(x => x.stop()); if (t !== token) { stopMic(); throw 'left'; }
  Speech.warm(); Sound.busy = true;
  // The level line has its own sound context, made after the microphone is open: an older one can stay silent on an iPhone. Without it the recording still works.
  let c = null, an = null, rec, mime; const buf = new Uint8Array(512), parts = [];
  const close = () => { Sound.busy = false; stopMic(); if (c && c.state !== 'closed') c.close().catch(() => {}); c = null; }, prev = stopAll; stopAll = () => { close(); prev(); };
  try { c = new (window.AudioContext || window.webkitAudioContext)(); an = c.createAnalyser(); c.createMediaStreamSource(st).connect(an); if (c.state !== 'running') c.resume().catch(() => {}); } catch (e) { console.warn('level', e); an = null; }
  let stopped, peak = 0;
  try {
    mime = FORMATS.find(m => MediaRecorder.isTypeSupported(m)); rec = new MediaRecorder(st, mime ? {mimeType: mime} : {});
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    box.innerHTML = `<div class="row"><b class="no">Recording</b><span class="sp"></span><span class="timer"></span><button class="p">Finish</button></div><div class="meter rec"><i></i></div><div class="meter lvl"><i></i></div><div class="small mute">The lower line shows your voice level.</div>`;
    stopped = new Promise(r => rec.onstop = r); rec.start(); box.querySelector('button').onclick = () => box.skip(); box.scrollIntoView({block: 'nearest'});
    track.onended = () => box.skip && box.skip();  // a phone call or another app took the microphone
    await countdown(box, sec, t, left => {
      box.querySelector('.timer').textContent = mmss(left); box.querySelector('.rec i').style.width = (1 - left / sec) * 100 + '%';
      if (an) { an.getByteTimeDomainData(buf); const lv = Math.max(...buf.map(v => Math.abs(v - 128))) / 128; peak = Math.max(peak, lv); box.querySelector('.lvl i').style.width = Math.min(100, lv * 160) + '%'; }
    });
  } finally {
    Object.assign(MicInfo, {level: an ? c && c.state : 'no level', peak, track: track.readyState + (track.muted ? ' muted' : '')});
    track.onended = null;
    if (rec) { if (rec.state !== 'inactive') rec.stop(); if (stopped) await Promise.race([stopped, new Promise(r => setTimeout(r, 4000))]); }  // some iPhones never say that the recording has stopped
    close();
  }
  const b = new Blob(parts, {type: rec.mimeType || mime || 'audio/mp4'}); Object.assign(MicInfo, {type: b.type, size: b.size});
  if (b.size < 200) throw new Error('Your phone gave no sound to the app. End any phone call, close other apps that use the microphone and try again. You can test the microphone on the Account page');
  return b;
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
  main.insertAdjacentHTML('beforeend', '<div class="card"><h2 style="margin-top:0">Microphone</h2><p>Check that this phone can record your voice and understand it.</p><button id="mtest">Test the microphone</button></div>'); $('#mtest').onclick = micTest;
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  main.insertAdjacentHTML('beforeend', `<div class="card"><h2 style="margin-top:0">Put the app on your home screen</h2><p>${ios ? 'In Safari, tap the Share button, then “Add to Home Screen”.' : 'Open the browser menu (three dots), then tap “Add to Home screen” or “Install app”.'}</p>${Install.ask ? '<button class="p" id="inst">Install now</button>' : ''}</div>`);
  if ($('#inst')) $('#inst').onclick = () => { Install.ask.prompt(); Install.ask = null; $('#inst').remove(); };
};
/* Goes through every step of a spoken answer and names the one that fails */
async function micTest() {
  stopAll(); stopAll = () => {}; const t = ++token; scrollTo(0, 0); for (const k in MicInfo) delete MicInfo[k];
  main.innerHTML = '<div class="row"><button id="bk">Back</button></div><div class="card"><h1>Microphone test</h1><p>Say: “I am ready to start my practice test today.”</p><div id="mic" class="box"></div><div id="steps"></div></div>'; $('#bk').onclick = () => go('account');
  const step = (ok, text) => $('#steps').insertAdjacentHTML('beforeend', `<p><b class="${ok ? 'ok' : 'no'}">${ok ? 'OK' : 'Problem'}</b> ${esc(text)}</p>`);
  const end = () => { $('#mic').className = ''; $('#mic').innerHTML = $('#mic').querySelector('audio') ? $('#mic').innerHTML : ''; $('#steps').insertAdjacentHTML('beforeend', `<p class="small mute">Details for support: ${esc([MicInfo.type, MicInfo.size, MicInfo.level, 'peak ' + (MicInfo.peak || 0).toFixed(3), 'sound ' + (MicInfo.sound ?? '-'), MicInfo.track, MicInfo.fail, navigator.userAgent].filter(x => x != null).join(' | '))}</p><button class="p" id="ag">Test again</button>`); $('#ag').onclick = micTest; };
  let now = 'The microphone did not record.';
  try {
    const b = await record(6, t, $('#mic')); alive(t); step(true, 'The microphone opened and recorded.');
    const url = URL.createObjectURL(b); $('#mic').innerHTML = `<audio controls src="${url}"></audio><p class="small mute">Tap play to hear yourself.</p>`; stopAll = () => URL.revokeObjectURL(url);
    now = 'The app could not read the recording.'; const pcm = await Speech.samples(b); alive(t); let top = 0; for (const x of pcm) top = Math.max(top, Math.abs(x)); MicInfo.sound = top.toFixed(3);
    if (top < .01) { step(false, 'The recording is silent. Speak closer to the phone, disconnect Bluetooth headphones and test again.'); return end(); }
    step(true, 'Your voice is in the recording.');
    now = 'The speech checker did not work.'; $('#steps').insertAdjacentHTML('beforeend', '<p id="wt" class="mute">Checking your words. The first time needs a 90 MB download…</p>');
    const r = await Speech.listen(b); alive(t); $('#wt').remove(); step(!!r.words.length, r.words.length ? `We heard: “${r.text}”` : 'No words were heard. Speak louder and test again.');
  } catch (e) { if (e === 'left' || t !== token) return; if ($('#wt')) $('#wt').remove(); MicInfo.fail = `${e.name || ''} ${e.message || e}`; step(false, `${now} ${e.message || e}.`); }
  end();
}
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
