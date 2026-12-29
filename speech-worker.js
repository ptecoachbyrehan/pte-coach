/* Speech to words on the phone: Whisper with a time and a clearness value for every word.
   Gives the same kind of answer as listen() in app/server.py. */
import {env, AutoProcessor, AutoTokenizer, WhisperForConditionalGeneration, LogitsProcessor, LogitsProcessorList} from './speech/transformers.js';

const HERE = new URL('./speech/', self.location.href).href, RATE = 16000, NAME = new URL(self.location.href).searchParams.get('model') || 'model';
const EXTRA = +(new URL(self.location.href).searchParams.get('extra') ?? 6);  // seconds of silence after the voice
const THREADS = +new URL(self.location.href).searchParams.get('threads') || 1;
env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = new URL(HERE).pathname;  // it refuses full addresses here
env.useBrowserCache = false; env.useWasmCache = false;  // sw.js keeps the files
Object.assign(env.backends.onnx.wasm, {numThreads: THREADS, wasmPaths: {mjs: HERE + 'ort.mjs', wasm: HERE + 'ort.wasm'}});
/* Saves every speech file here, after it has arrived in full: Edge refuses to keep files over about 10 MB while they are still arriving, so sw.js cannot do it. */
const SIZES = {"model/onnx/decoder_model_merged_quantized.onnx": 53712196, "model/onnx/encoder_model_quantized.onnx": 23113771, "model/tokenizer.json": 2405679, "ort.wasm": 14848852}, net = self.fetch.bind(self);
self.fetch = env.fetch = async (q, o) => {
  const url = new URL(q.url || q, self.location.href).href;
  if (!url.startsWith(HERE) || !self.caches || (o && o.method && o.method !== 'GET')) return net(q, o);
  const c = await caches.open('speech-1').catch(() => null), hit = c && await c.match(url); if (hit) return hit;
  const r = await net(url, {headers: {'x-keep': '1'}}); if (!c || r.status !== 200) return r;
  const file = url.slice(HERE.length), total = SIZES[file] || 0, parts = [], from = r.body.getReader(); let loaded = 0, told = 0;
  for (let x; !(x = await from.read()).done;) {
    parts.push(x.value); loaded += x.value.length;
    if (total && (loaded - told > 5e5 || loaded === total)) { told = loaded; self.postMessage({progress: {file, loaded, total}}); }
  }
  const type = r.headers.get('content-type') || 'application/octet-stream', all = new Blob(parts, {type}), made = () => new Response(all, {headers: {'content-type': type, 'content-length': String(all.size)}});
  if (total && all.size !== total) throw new Error(file + ' did not arrive in full');
  await c.put(url, made()).catch(e => console.warn('not kept', file, e));  // no room on the phone: use it without keeping it
  return made();
};
let ready = null;  // the opened model
const spent = {encoder: 0, decoder: 0};  // milliseconds, for the speed test
/* The library gives every word piece the time of the next one. Starting one row earlier gives the right time, as Whisper itself does. */
function onTime(model) { const f = model._extract_token_timestamps.bind(model); model._extract_token_timestamps = (o, heads, frames, step, start) => f(o, heads, frames, step, start - 1); return model; }
function clock(model) { for (const [k, s] of Object.entries(model.sessions)) { const run = s.run.bind(s), n = /decoder/.test(k) ? 'decoder' : 'encoder'; s.run = async (...a) => { const t = performance.now(); try { return await run(...a); } finally { spent[n] += performance.now() - t; } }; } return model; }

function load() {
  return ready = ready || (async () => {
    const [processor, tokenizer] = await Promise.all([AutoProcessor.from_pretrained(NAME), AutoTokenizer.from_pretrained(NAME)]);
    return {processor, tokenizer, model: onTime(clock(await WhisperForConditionalGeneration.from_pretrained(NAME, {dtype: 'q8', device: 'wasm'})))};
  })().catch(e => { ready = null; throw e; });
}

/* Remembers how likely each chosen word piece was */
class Watch extends LogitsProcessor {
  constructor(end) { super(); this.end = end; this.last = null; this.p = []; }
  _call(ids, logits) {
    if (this.last) { const id = Number(ids[0][ids[0].length - 1]); this.p.push(id < this.end ? prob(this.last, id) : 0); }
    this.last = Float32Array.from(logits[0].data.subarray(0, this.end)); return logits;
  }
}
function prob(l, id) { let m = -Infinity, s = 0; for (const x of l) if (x > m) m = x; for (const x of l) s += Math.exp(x - m); return Math.exp(l[id] - m) / s; }

/* Parts with a voice in them. Silence of 2 seconds or more is left out, so the model does not invent words there. */
const F = 480;
function levels(pcm) {
  const n = Math.floor(pcm.length / F), level = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * F; k < (i + 1) * F; k++) s += pcm[k] * pcm[k]; level[i] = Math.sqrt(s / F); }
  return level;
}
function voiced(pcm) {
  const level = levels(pcm), n = level.length;
  const sorted = [...level].sort((a, b) => a - b), floor = sorted[Math.floor(n * .1)] || 0, top = sorted[Math.floor(n * .95)] || 0;
  if (top < .006) return [];
  const limit = Math.min(Math.max(floor * 2.5, .004, top * .04), top * .5), parts = []; let run = 0;
  for (let i = 0; i < n; i++) {
    run = level[i] > limit ? run + 1 : 0;
    if (run < 3) continue;  // clicks are shorter than 0.1 second
    const a = (i - 2) * F, b = (i + 1) * F, l = parts[parts.length - 1];
    if (l && a - l[1] < 2 * RATE) l[1] = b; else parts.push([a, b]);
  }
  return parts.map(([a, b]) => [Math.max(0, a - .4 * RATE), Math.min(pcm.length, b + .4 * RATE)]);
}
/* The voice parts in one row, and the way back to the real times. Whole sentences are easier to hear than pieces. */
function join(pcm, parts) {
  const out = new Float32Array(parts.reduce((n, [a, b]) => n + b - a, 0)), map = []; let at = 0;
  for (const [a, b] of parts) { out.set(pcm.subarray(a, b), at); map.push([at / RATE, (at + b - a) / RATE, (a - at) / RATE]); at += b - a; }
  const real = w => { const mid = (w.s + w.e) / 2, m = map.find(x => mid < x[1]) || map[map.length - 1], t = v => +(Math.min(Math.max(v, m[0]), m[1]) + m[2]).toFixed(2); return {...w, s: t(w.s), e: t(w.e)}; };
  return {out, real};
}
/* Long recordings are cut at the quietest moment, because the model hears 30 seconds at a time */
function pieces(pcm) {
  const level = levels(pcm), out = []; let a = 0;
  while (pcm.length - a > 29 * RATE) {
    let best = 0, low = Infinity;
    for (let i = Math.floor((a + 18 * RATE) / F); i < Math.floor((a + 28.5 * RATE) / F); i++) { let s = 0; for (let k = -4; k <= 4; k++) s += level[i + k] || 0; if (s < low) { low = s; best = i; } }
    out.push([a, best * F]); a = best * F;
  }
  if (pcm.length > a) out.push([a, pcm.length]);
  return out;
}
/* Three or more words said twice in a row: the model sometimes does this when the sound is short */
function repeats(words) {
  const t = words.map(w => w.w.toLowerCase().replace(/[^a-z0-9']/g, ''));
  for (let n = 3; n <= t.length / 2; n++) for (let i = 0, same = 0; i + n < t.length; i++) { same = t[i] === t[i + n] ? same + 1 : 0; if (same >= n) return true; }
  return false;
}

async function hear({processor, tokenizer, model}, pcm, offset, took, whole) {
  const t0 = performance.now();
  const heard = whole ? 3000 : Math.min(3000, 2 * Math.ceil((pcm.length / RATE + EXTRA) * 50));  // 100 steps a second; shorten.py made shorter sound possible
  const input_features = (await processor(pcm)).input_features.slice(null, null, [0, heard]), end = Number([].concat(model.generation_config.eos_token_id)[0]), watch = new Watch(end), list = new LogitsProcessorList(); list.push(watch);
  const t1 = performance.now(), seconds = pcm.length / RATE, out = await model.generate({inputs: input_features, logits_processor: list, return_token_timestamps: true, num_frames: Math.min(heard / 2, Math.floor(pcm.length / 320)), max_new_tokens: Math.min(400, Math.ceil(seconds * 8) + 12)});
  took.sound += t1 - t0; took.model += performance.now() - t1;
  const ids = out.sequences[0].tolist().map(Number), times = [0, ...out.token_timestamps[0].tolist()], from = ids.length - watch.p.length - 1, words = []; let w = null, open = '';
  for (let i = from; i < ids.length; i++) {
    if (ids[i] >= end) continue;
    const text = tokenizer.decode([ids[i]]), sign = !/[\p{L}\p{N}]/u.test(text), p = watch.p[i - from], s = times[i], e = times[i + 1] ?? seconds;
    if (sign) { if (w && !/^\s/.test(text)) w.w += text; else open += text.trim(); continue; }  // marks do not count as sound
    if (p === undefined) break;
    if (!w || /^\s/.test(text) || open) { w = {w: open + text.trim(), s, e, ps: [p]}; open = ''; words.push(w); } else { w.w += text; w.e = e; w.ps.push(p); }
  }
  return words.map(x => ({w: x.w, s: +(x.s + offset).toFixed(2), e: +(Math.max(x.e, x.s) + offset).toFixed(2), p: +(x.ps.reduce((a, b) => a + b, 0) / x.ps.length).toFixed(4)}));
}

self.onmessage = async ({data: m}) => {
  let kit;
  try { kit = await load(); }
  catch (e) { console.warn('speech files', e); return self.postMessage({id: m.id, load: true, error: 'The speech checker could not be opened. Connect to the internet and try again'}); }
  try {
    if (m.type === 'load') return self.postMessage({id: m.id, result: true});
    const words = [], took = {sound: 0, model: 0, inside: {...spent}};
    const {out, real} = join(m.pcm, voiced(m.pcm));
    for (const [a, b] of pieces(out)) {
      const part = out.slice(a, b); let got = await hear(kit, part, a / RATE, took);
      if (repeats(got)) { took.again = (took.again || 0) + 1; got = await hear(kit, part, a / RATE, took, true); }
      words.push(...got.map(real));
    }
    for (const k in spent) took.inside[k] = Math.round(spent[k] - took.inside[k]);
    self.postMessage({id: m.id, result: {text: words.map(w => w.w).join(' '), words, took}});
  } catch (e) { console.warn('speech', e); self.postMessage({id: m.id, error: String(e.message || e)}); }
};
