'use strict';
// Her ears. The local model does nearly all the work; Groq is asked only when the local one sounds unsure (usually English in the sentence).
const Dev = require('./dev-monitor.cjs'); const path = require('path'); process.env.PATH += path.delimiter + path.join(__dirname, 'node_modules/sherpa-onnx-win-x64'); // its DLLs live there
const S = require('sherpa-onnx-node'), place = require('./place.cjs'), M = place('models'), VAD = place.first('models/vad/silero_vad.onnx'), RATE = 16000;
const KEY = () => (process.env.KAIWA_NOCLOUD || place.installed ? '' : process.env.GROQ_API_KEY); // KAIWA_NOCLOUD=1: his sound never leaves the PC (tests with his own recordings). The installed program never sends sound either, whatever keys this PC knows
/* Every Japanese listener she could use. Which one leads and which one checks can be swapped for tests: KAIWA_EAR1, KAIWA_EAR2. */
const KINDS = { kanaria: { dir: M + '/kanaria', dim: 80, type: 'transducer' }, reazon: { dir: M + '/reazon', dim: 80, type: 'transducer' }, haas: { dir: process.env.KAIWA_HAAS || M + '/haas', enc: 'encoder.int8.onnx', dim: 128, type: 'nemo_transducer', loud: true } }, ONE = KINDS[process.env.KAIWA_EAR1] || KINDS.kanaria, TWO = KINDS[process.env.KAIWA_EAR2] || KINDS.reazon;
const setup = (k, threads, more) => ({ featConfig: { sampleRate: RATE, featureDim: k.dim }, modelConfig: { transducer: { encoder: k.dir + '/' + (k.enc || 'encoder.onnx'), decoder: k.dir + '/decoder.onnx', joiner: k.dir + '/joiner.onnx' }, tokens: k.dir + '/tokens.txt', numThreads: threads, provider: 'cpu', modelType: k.type }, decodingMethod: 'greedy_search', ...more });
let rec = null; const ready = () => (rec ||= require('fs').existsSync(ONE.dir + '/' + (ONE.enc || 'encoder.onnx')) ? new S.OfflineRecognizer(setup(ONE, +process.env.KAIWA_T1 || 4, process.env.KAIWA_BEAM ? { decodingMethod: 'modified_beam_search', maxActivePaths: +process.env.KAIWA_BEAM } : {})) : null); ready(); // null: her ears are not downloaded yet
const D = require('./deep.cjs'); // the big ear on the graphics card, when it is there
/* The models hear better when a clip is loud enough and has a little quiet on both sides. */
const PREP = process.env.KAIWA_PREP == null ? 0 : +process.env.KAIWA_PREP, PAD = RATE * 0.32 | 0;
function dress(x) { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const g = m > 1e-4 ? Math.min(20, 0.7 / m) : 1, y = new Float32Array(x.length + 2 * PAD), f = 160; for (let i = 0; i < x.length; i++) y[i + PAD] = x[i] * g * Math.min(1, i / f, (x.length - 1 - i) / f); return y; }
async function local(samples) {
  if (!ready()) return { text: '', sure: 0, tokens: [], times: [], probs: [] }; const pad = PREP || ONE.loud, s = rec.createStream(); s.acceptWaveform({ samples: pad ? dress(samples) : samples, sampleRate: RATE }); await rec.decodeAsync(s); const o = rec.getResult(s), p = o.ys_log_probs || [], times = (o.timestamps || []).map((t) => (pad ? Math.max(0, t - PAD / RATE) : t));
  Dev.event('hearing',ONE===KINDS.reazon?'Reazon':'Kanaria',{score:p.length?p.reduce((a,b)=>a+b,0)/p.length:undefined},()=>({reading:o.text})); return { text: tidy(o.text), sure: p.length ? p.reduce((a, b) => a + b, 0) / p.length : 0, tokens: o.tokens || [], times, probs: p };
}
/* English has its own small model. It is loaded the first time it is needed. */
let en = null, enP = null; const EN = M + '/english', hasEn = () => require('fs').existsSync(EN + '/encoder.int8.onnx');
const loadEn = () => enP ||= S.OfflineRecognizer.createAsync({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: EN + '/encoder.int8.onnx', decoder: EN + '/decoder.int8.onnx', joiner: EN + '/joiner.int8.onnx' }, tokens: EN + '/tokens.txt', numThreads: 3, provider: 'cpu', modelType: 'nemo_transducer' }, decodingMethod: 'greedy_search' });
async function english(samples) {
  if (!hasEn()) return null; en ||= await loadEn();
  const s = en.createStream(); s.acceptWaveform({ samples, sampleRate: RATE }); await en.decodeAsync(s); const o = en.getResult(s), p = o.ys_log_probs || []; Dev.event('hearing','English recognizer',{},()=>({reading:o.text})); return { text: o.text.trim(), sure: p.length ? p.reduce((a, b) => a + b, 0) / p.length : null };
}
/* A second Japanese listener. When the first is not sure, both versions go to Claude, who knows what the talk is about. */
let two = null, twoP = null; const hasTwo = () => require('fs').existsSync(TWO.dir + '/' + (TWO.enc || 'encoder.onnx'));
const wake = () => (hasTwo() ? twoP ||= S.OfflineRecognizer.createAsync(setup(TWO, +process.env.KAIWA_T2 || 4)).then((r) => (two = r)).catch(() => null) : Promise.resolve(null));
/* A call begins: what would otherwise load in the middle of his first sentence that needs it (the English ear takes over a second) is loaded now. */
const warm = () => { if (hasEn()) loadEn().catch(() => {}); if (!D.up()) wake(); };
async function second(samples) { if (!two && !await wake()) return ''; const s = two.createStream(); s.acceptWaveform({ samples: PREP || TWO.loud ? dress(samples) : samples, sampleRate: RATE }); await two.decodeAsync(s); const out=tidy(two.getResult(s).text || ''); Dev.event('hearing',TWO===KINDS.reazon?'Reazon':'Kanaria',{},()=>({reading:out})); return out; }
const tidy = (t) => t.replace(/[・…]{2,}|…|\.{3,}/g, '、').replace(/\s+/g, ' ').replace(/([ぁ-んァ-ヶ一-龯、。]) (?=[ぁ-んァ-ヶ一-龯])/g, '$1').trim();
/* Beeps, clicks and squeaks are turned into ぴっ or あ, and the cloud model invents whole phrases for them, even in Icelandic. None of that is him talking. */
const SQUEAK = /^(?:[ぴピぷプぽポぶブびビぼボ][ぁぃぅぇぉゃゅょァィゥェォャュョっッーｰ~〜]*|[っッー])+$/, letters = (t) => String(t).replace(/[\s、。，．,.!?！？「」…・~〜]/g, ''), foreign = (t) => /[^\x00-\x7F\u3000-\u30ff\u3400-\u9fff\uff00-\uffef々〆‘’“”–—…・·°×éèêáàâíóôúüöäñç]/i.test(t);
const MADEUP = /^(?:(?:ご(?:視|清)聴|見てくれて|ご覧いただき)(?:いただき)?(?:本当に)?ありがとう(?:ございま(?:した|す))?|チャンネル登録.{0,20}|字幕.{0,12}|thank(?:s| you)(?: so much)? for watching|subtitles? by.*|(?:please )?subscribe.*|\(?(?:music|applause|音楽|拍手)\)?)$/i;
function words(t) { return String(t).split(/(?<=[、。！？!?])/).filter((p) => !letters(p) || !SQUEAK.test(letters(p))).join('').replace(/^[、。\s]+/, '').trim(); } // drops 、ぴっ from an otherwise real sentence
function speech(t, sure = 0) { // what is left when the noises are gone; '' when nothing was said
  const w = words(t), l = letters(w); if (!l || foreign(w) || MADEUP.test(w.replace(/[。.!！]+$/, ''))) return ''; if (/^(.{1,6}?)\1{4,}$/.test(l.replace(/\s/g, ''))) return ''; return (l.length <= 3 && sure < -0.6) || (l.length <= 6 && sure < -0.85) || sure < -1.1 ? '' : w;
}
// English comes out as a long run of katakana with low confidence.
const unsure = (r, threshold = tuning.unsure) => !!r.text && (r.sure < threshold || /[ァ-ヶー]{12,}/.test(r.text) || (/[ァ-ヶー]{8,}/.test(r.text) && r.sure < -0.13) || (/^[ァ-ヶー]{4,}[。？]?$/.test(r.text) && r.sure < -0.12));
// English in the middle of Japanese is simply left out by the model. It shows as a stretch of clear speech with no letters.
function holes(x, r, mid = 50, edge = 72) {
  const step = RATE / 100 | 0, e = []; for (let i = 0; i + step <= x.length; i += step) { let s = 0; for (let j = i; j < i + step; j++) s += x[j] * x[j]; e.push(Math.sqrt(s / step)); } const top = [...e].sort((a, b) => b - a)[Math.floor(e.length * 0.1)] || 0, on = e.map((v) => v > top * 0.12);
  const t = [0, ...r.times, x.length / RATE], out = []; for (let i = 0; i + 1 < t.length; i++) { let a = Math.round((t[i] + (i ? 0.2 : 0)) * 100), b = Math.round((t[i + 1] - 0.04) * 100); while (a < b && !on[a]) a++; while (b > a && !on[b - 1]) b--; let n = 0; for (let k = a; k < b; k++) n += on[k] || 0; if (n >= (i && i + 2 < t.length ? mid : edge) && n / (b - a) > 0.55) out.push({ after: i, from: a / 100, to: b / 100 }); } return out;
}

// Short English: either a small gap, or a bit of katakana the model did not believe itself (マイボース for "my boss"). Real loanwords score close to zero.
function spots(x, r) {
  const n = r.tokens.length, kata = (t) => /^[ァ-ヶー]+$/.test(t), out = holes(x, r, 25, 28).map((g) => ({ a: g.after, b: g.after, from: g.from, to: g.to }));
  for (let i = 0; i < n;) {
    if (!kata(r.tokens[i])) { i++; continue; } let j = i, sum = 0; while (j < n && kata(r.tokens[j])) sum += r.probs[j++] || 0;
    if (j - i > 1 && sum < -0.75 && sum / (j - i) < -0.15) { let a = i, b = j; while (a > 0 && i - a < 3 && r.probs[a - 1] < -0.25 && r.times[a] - r.times[a - 1] < 0.25 && !/[、。]/.test(r.tokens[a - 1])) a--; while (b < n && b - j < 2 && r.probs[b] < -0.45) b++; out.push({ a, b, from: Math.max(0, r.times[a] - 0.4, a ? Math.min(r.times[a] - 0.06, r.times[a - 1] + 0.22) : 0), to: b < n ? r.times[b] - 0.02 : Math.min(x.length / RATE, r.times[b - 1] + 0.35) }); }
    i = j;
  }
  out.sort((p, q) => p.a - q.a || p.b - q.b); const m = []; for (const s of out) { const l = m[m.length - 1]; if (l && s.a <= l.b && s.from - l.to < 0.25) { l.b = Math.max(l.b, s.b); l.to = Math.max(l.to, s.to); } else m.push(s); } return m;
}

/* ---- Groq: free plan is 100 clips a day, 10 a minute; its answers say how many are left ---- */
const groq = { left: null, limit: 100, rest: 0, used: 0 };
function wav(samples) { const b = Buffer.alloc(44 + samples.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40); for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2); return b; }
async function cloud(samples, ms = 900, part = false) {
  if (!KEY() || Date.now() < groq.rest || groq.left === 0) return null;
  try {
    const f = new FormData(); f.append('file', new Blob([wav(samples)]), 'a.wav'); f.append('model', 'whisper-large-v3-turbo'); f.append('response_format', 'verbose_json'); if (!part) f.append('prompt', '日本語と English が混ざった会話です。');
    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + KEY() }, body: f, signal: AbortSignal.timeout(ms) });
    const left = r.headers.get('x-ratelimit-remaining-requests'), lim = r.headers.get('x-ratelimit-limit-requests'); if (left != null) groq.left = +left; if (lim) groq.limit = +lim;
    if (r.status === 429) { groq.rest = Date.now() + (+(r.headers.get('retry-after') || 30)) * 1000; return null; }
    if (!r.ok) { groq.rest = Date.now() + 60e3; return null; }
    groq.used++; const o = await r.json(), sg = o.segments || []; if (sg.length && sg.every((x) => x.no_speech_prob > 0.6 || x.avg_logprob < -1.1)) return null; if (o.language && !/^(?:ja|en|japanese|english)$/i.test(o.language)) return null; return speech(tidy(o.text || '')) || null;
  } catch { return null; }
}
const STOCK = /^(thank you|thanks for watching|bye|you|you know|okay|oh|yeah|hey|mm|uh|um)[.!?,]*$/i, latin = (t) => (String(t).toLowerCase().match(/[a-z']{2,}/g) || []);
const SMALL = /^(?:to|the|a|an|your?|you're|i|i'm|it|it's|is|in|on|at|of|and|or|so|oh|uh|um|no|not|now|new|go|do|to do|me|my|we|he|she|they|this|that|there|here|what|who|are|was|be|kind|got|get|can|can't|don't|for|with|from|but|if|as|up|out|all|one|two|well|yeah|yes|okay|ok|hey|hi|mm|ah|eh)$/i; // little words are what his own drawn-out vowels sound like
/* Japanese with a strong accent sounds like English to the English model, but it never believes itself then: real English scores above -0.2, アイスマン as "I suman" below -0.25. The words must also exist. Right after he really spoke English the bar is lower. */
let book = null, lately = []; const bar = o => o.sample ? o.profile.english : lately.some(Boolean) ? -0.34 : tuning.english, known = (w) => { try { book ||= new Set(require('fs').readFileSync(__dirname + '/words.txt', 'utf8').split('\n')); } catch { book = new Set(); } if (!book.size) return true; const b = w.replace(/'(?:s|re|ve|ll|d|m)?$|n't$/, ''); return [b, b.replace(/s$/, ''), b.replace(/es$/, ''), b.replace(/e?d$/, ''), b.replace(/ed$/, 'e'), b.replace(/ing$/, ''), b.replace(/ing$/, 'e'), b.replace(/(.)\1(?:ing|ed)$/, '$1')].some((t) => book.has(t)); };
const defaults = Object.freeze({ english: -.2, unsure: -.25, review: -.11, prefer: false });
let tuning = defaults;
function tune(value = defaults) {
  const p = typeof value === 'number' ? { ...tuning, english: value } : value;
  const bound = (k, min, max) => Number.isFinite(p?.[k]) ? Math.max(min, Math.min(max, p[k])) : defaults[k];
  tuning = { english: bound('english', -.3, -.08), unsure: bound('unsure', -.45, -.25), review: bound('review', -.35, -.11), prefer: p?.prefer === true };
  lately = [];
  return tuning;
}
// The setup replay has its own local results and cannot use the network.
function readEnglish(samples, o, key) {
  if (!o.sample) return english(samples);
  const cache = o.sample.en;
  if (!cache.has(key)) cache.set(key, english(samples).catch(() => null));
  return cache.get(key);
}
const real = (e, o, loose = 0, threshold = bar(o)) => { const l = latin(e.text); if (!l.length) return false; const n = l.filter(known).length / l.length; return (e.sure > threshold - loose && n >= 0.75) || (e.sure > -0.12 && n >= 0.5); };
async function again(x, g, o) { const r = await again_(x, g, o); return r?.text && latin(r.text).some((w) => w.length > 2 && !SMALL.test(w)) ? r : r?.like ? { like: r.like } : null; }
async function again_(x, g, o = {}) { // two listens with a little more or less around it; English counts when they agree
  const cut = (pad) => x.slice(Math.max(0, (g.from - pad) * RATE | 0), Math.min(x.length, (g.to + pad) * RATE | 0)), big = g.a === g.b && g.to - g.from > 0.7, l = (await Promise.all([readEnglish(cut(0.05), o, g.from + '/small'), readEnglish(cut(0.15), o, g.from + '/big')])).filter((e) => e && e.sure != null && latin(e.text).length && !STOCK.test(e.text)).sort((p, q) => q.sure - p.sure), [p, q] = l;
  let agree = false;
  if (p && q) { const u = latin(p.text), v = latin(q.text), same = u.filter((w) => v.includes(w)).length; agree = same / Math.min(u.length, v.length) >= 0.6 || u.join('') === v.join(''); if (agree && real(p, o, 0.04)) return { text: p.text, via: 'en' }; }
  if (p && big && real(p, o)) return { text: p.text, via: 'en' };
  if (!p || g.to - g.from < 0.4) return null;
  // Tuning may select another local reading, never add a cloud round trip.
  if (!o.sample && bar(o) > defaults.english && (big || agree) && real(p, o, agree ? .04 : 0, defaults.english)) return null;
  const cutoff = !o.sample && !lately.some(Boolean) ? Math.max(defaults.english, tuning.english) : bar(o);
  if (p.sure < cutoff - 0.2) return { like: p.text }; if (o.early && !o.deep && KEY()) { o.more = true; return null; } const w = o.sample ? null : o.deep ? await D.hear(cut(0.12), { language: 'en', part: true }) : await cloud(cut(0.12), 700, true); if (w && latin(w).length && !/[ぁ-んァ-ヶ一-龯]/.test(w) && !STOCK.test(w)) return latin(w).some((t) => t.length > 2 && !SMALL.test(t) && (latin(p.text).includes(t) || latin(q?.text || '').includes(t))) || p.sure > bar(o) - 0.04 ? { text: w, via: 'groq' } : { like: w }; // whisper always writes something nice: it needs the local ear to agree
  return !w && g.a === g.b && real(p, o) && latin(p.text).join('').length > 4 ? { text: p.text, via: 'en' } : { like: p.text }; // nobody to ask: one clear listen is better than a missing word
}
const same = (a, b) => R_(a) === R_(b), R_ = (t) => t.normalize('NFKC').replace(/[^ぁ-んァ-ヶー一-龯々A-Za-z0-9]/g, '').toLowerCase();
async function hear(samples, ahead, o = {}) { // both listeners start together; the second is only waited for when it can matter
  if (ahead?.first) { if (ahead.hold) ahead.hold.keep = true; /* from here on this early reading is the real one */ const e = await ahead.full.catch(() => null); if (e && !e.more) return e; ahead = ahead.first; } // everything was already done in the first moment of silence
  const profile = o.profile || tuning, T0 = performance.now();
  const deep = !o.sample && !o.one && D.up() ? D.hear(samples, { soon: !!o.early, hold: o.hold }) : null; if (deep) { const r = await hear_(samples, ahead, { ...o, deep: true }), t = await deep; if (t != null || D.up()) { Dev.event('hearing','GPU recognizer',{},()=>({reading:t})); const m = D.merge(r, t, speech); m.ms = Math.round(performance.now() - T0); return m; } }
  const long = !o.one && samples.length > RATE * 0.9 && (o.sample ? !!o.sample.second : hasTwo()), b = long && !o.sample ? second(samples).catch(() => '') : null, t0 = performance.now(), r = await hear_(samples, ahead, o); if (o.more) r.more = true; if (!long || !r.text || (r.sure > profile.review && r.via === 'pc')) return r;
  const alt = o.sample ? o.sample.second : await Promise.race([b, new Promise((f) => setTimeout(f, 260, ''))]);
  if (alt && !same(alt, r.text) && alt.length > r.text.length * 0.5) {
    if (profile.prefer && r.via === 'pc' && !latin(r.text).length && speech(alt)) {
      r.alt = r.text; r.text = alt;
    } else r.alt = alt;
  } r.ms = Math.round(performance.now() - t0); return r;
}
async function hear_(samples, ahead, o = {}) { // ahead: the same words, already being read since the first moment of silence
  const t0 = performance.now(), a = (ahead && await ahead.catch(() => null)) || await local(samples), heard = speech(a.text, a.sure); if (a.text && !heard && letters(a.text).length <= 6) return { text: '', via: 'pc', sure: a.sure, noise: a.text, ms: Math.round(performance.now() - t0) }; let text = heard || a.text, via = 'pc', like = '';
  const gap = o.sample?.spots || spots(samples, a);
  if (gap.length && gap.length < 4) { // only the doubtful bits are heard again, then put back in their place
    const got = await Promise.all(gap.map((g) => again(samples, g, o))); let s = '', at = 0;
    gap.forEach((g, i) => { const w = got[i]; if (w?.like && !like) like = w.like; if (!w?.text) return; s += a.tokens.slice(at, g.a).join('') + ' ' + w.text.replace(/[.,]+$/, '') + ' '; at = g.b; via = w.via === 'groq' ? 'groq' : via === 'groq' ? via : 'en'; });
    if (via !== 'pc') text = tidy(s + a.tokens.slice(at).join(''));
  }
  if (via === 'pc' && (!gap.length || gap.length > 3) && unsure(a, o.profile?.unsure) && samples.length > RATE * 1.3) { const e = await readEnglish(samples, o, 'full'); if (e && /[A-Za-z]{2}/.test(e.text) && e.sure != null && e.sure > a.sure + 0.12 && real(e, o, -0.02)) return { text: e.text, via: 'en', sure: e.sure, ms: Math.round(performance.now() - t0) }; if (e?.text && latin(e.text).length > 1) like ||= e.text;
    const localOnly = o.sample || (bar(o) > defaults.english && e?.sure != null && e.sure > a.sure + .12 && real(e, o, -.02, defaults.english));
    if (!localOnly && !o.deep && o.early && KEY()) o.more = true;
    const g = o.early || o.deep || localOnly ? null : await cloud(samples); if (g && /[A-Za-zぁ-んァ-ヶ一-龯]/.test(g)) { text = g; via = 'groq'; } }
  return { text, via, sure: a.sure, ...(like && via === 'pc' && a.sure < -0.2 ? { like: like.replace(/[.]+$/, '') } : {}), ...(via !== 'pc' && text !== (heard || a.text) ? { was: heard || a.text } : {}), ms: Math.round(performance.now() - t0) };
}

/* ---- when he starts and stops talking ---- */
class Listener { // a sound counts from 0.06 s on: with 0.1 the 音楽 of 音楽、止めて was often lost
  constructor({ start, pause, partial, early, max = 0 }) {
    this.on = { start, pause, partial, early }; this.max = max * RATE; this.len = 0; this.pre = []; this.utt = null; this.talking = false; this.busy = false; this.since = 0; this.gain = 1; this.floor = 0.01; this.peak = 0; this.still = 0; // a quiet microphone is turned up, a loud one down
    this.quick = early ? new S.Vad({ sileroVad: { model: VAD, threshold: 0.5, minSpeechDuration: 0.06, minSilenceDuration: +process.env.KAIWA_QUICK || 0.04, windowSize: 512, maxSpeechDuration: 60 }, sampleRate: RATE, numThreads: 1, provider: 'cpu' }, 90) : null; // sees the first gap about 0.1 s before the careful one, even in a room that hums
    this.vad = new S.Vad({ sileroVad: { model: VAD, threshold: 0.5, minSpeechDuration: 0.06, minSilenceDuration: 0.15, windowSize: 512, maxSpeechDuration: 60 }, sampleRate: RATE, numThreads: 1, provider: 'cpu' }, 90);
  }
  feed(x) { // Float32Array, 16 kHz
    if (this.gain !== 1) x = x.map((v) => Math.max(-1, Math.min(1, v * this.gain))); let e = 0; for (const v of x) e += v * v; e = Math.sqrt(e / x.length) + 1e-6;
    this.floor = Math.min(this.floor * 1.004, Math.max(e, 2e-5)); this.vad.acceptWaveform(x); while (!this.vad.isEmpty()) this.vad.pop(); let d = this.vad.isDetected(), gone = false; if (this.quick) { this.quick.acceptWaveform(x); while (!this.quick.isEmpty()) this.quick.pop(); gone = this.talking && !this.quick.isDetected(); }
    if (d) { this.peak = Math.max(this.peak * 0.995, e); this.still = e < Math.max(this.floor * 1.8, this.peak * 0.05) ? this.still + x.length : 0; if (this.still >= RATE * 0.19) { d = false; this.vad.reset(); } } else this.still = 0; // clearly silent, even if the detector still hopes for more
    this.calm = this.talking && e < Math.max(this.floor * 1.8, this.peak * 0.01) ? (this.calm || 0) + 1 : 0; if (!this.calm && !gone) this.ahead = null; // a soft ending like て is not calm yet
    if ((this.calm >= 2 || gone) && !this.ahead) { const u = join([...this.utt, x, hush(x)]); const f = local(u); const hold = {}; this.ahead = this.on.early ? { first: f, hold, full: hear(u, f, { early: true, hold, one: this.on.early(u) === 'more' }) } : f; this.ahead.full?.catch(() => {}); } // the room is quiet: start reading now, throw it away if he goes on
    if (d && !this.talking) { this.talking = true; this.utt = [...this.pre]; this.since = this.len = 0; this.on.start(); }
    if (this.talking) { this.utt.push(x); this.since += x.length; this.len += x.length; if (this.max && this.len > this.max) return this.cut(); if (this.on.partial && this.since > RATE * 0.7) { this.since = 0; this.peek(); } }
    this.pre.push(x); let n = this.pre.reduce((s, y) => s + y.length, 0); while (n - this.pre[0].length > RATE * 0.4) n -= this.pre.shift().length;
    if (!d && this.talking) { this.talking = false; const u = join(this.utt); this.utt = null; if (this.peak > 0) { const want = Math.max(0.25, Math.min(40, this.gain * 0.12 / this.peak)); this.gain += (want - this.gain) * 0.6; this.peak = 0; } const ahead = this.ahead; this.ahead = null; this.on.pause(u, ahead); }
  }
  cut() { if (!this.talking) return; const u = join(this.utt); this.talking = false; this.utt = null; this.pre = []; this.vad.reset(); this.on.pause(u); } // hand over what there is, mid-sentence
  async peek() { if (this.busy || !this.utt) return; this.busy = true; try { const r = await local(join(this.utt)); if (this.talking) this.on.partial(speech(r.text, r.sure)); } finally { this.busy = false; } }
  async sofar() { if (!this.utt) return ''; const r = await local(join(this.utt)); return speech(r.text, r.sure); }
  reset() { this.quick?.reset(); this.quick?.clear(); this.vad.reset(); this.vad.clear(); this.pre = []; this.utt = null; this.talking = false; }
}
const hush = (x) => { const o = new Float32Array(1536); for (let i = 0; i < o.length; i++) o[i] = x[Math.floor(i / x.length) % 2 ? x.length - 1 - i % x.length : i % x.length]; return o; }; // the same quiet a little longer, so an early read hears what a later one would
const join = (l) => { const o = new Float32Array(l.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const vad = (gap) => new S.Vad({ sileroVad: { model: VAD, threshold: 0.5, minSpeechDuration: 0.06, minSilenceDuration: gap, windowSize: 512, maxSpeechDuration: 60 }, sampleRate: RATE, numThreads: 1, provider: 'cpu' }, 60);
const ear = (r) => (r?.was ? `日本語の耳には「${r.was}」` : r?.like ? `英語の耳には「${r.like}」` : ''); // how the other ear heard it, for Claude
async function sample(samples) {
  const first = await local(samples);
  const data = { en: new Map(), second: await second(samples).catch(() => ''), spots: spots(samples, first) };
  return { first, second: data.second, replay: profile => hear(samples, Promise.resolve(first), { sample: data, profile }) };
}
module.exports = { ready, deep: D, defaults, sample, wav, tune, ear, spoke: (en) => { lately = [!!en, ...lately].slice(0, 2); }, vad, second, wake, warm, spots, speech, words, hear, holes, local, english, hasEn, hasTwo, cloud, unsure, Listener, groq, RATE };
