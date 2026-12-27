'use strict';
// Her own voice engine (own/engine.py) next to AivisSpeech: the same voice from the same file, but the first sound leaves while the rest is still being made. Works for every AivisSpeech voice, one at a time. Off by default. Anything that goes wrong falls back to AivisSpeech.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'); let first = () => {}; try { first = require('./first.cjs'); } catch { /* not in the public copy */ }
const APP = path.join(process.env.APPDATA || '', 'AivisSpeech-Engine'), PY = process.env.KAIWA_PYTHON || path.join(os.homedir(), 'anki-miner/.venv/Scripts/python.exe'), DIR = require('./place.cjs').first('own'), KOHAKU = '22e8ed77-94fe-4ef2-871f-a86f94e9a579.aivmx'; let MODEL = path.join(DIR, 'kohaku'), SRC = path.join(APP, 'Models', KOHAKU), gain = 2.1; // gain: every voice file is a different loudness, own/gains.json (made by tools/voices.py) evens them out
const PYG = path.join(DIR, 'py/Scripts/python.exe'); let card = true, carded = false, busy = 0; // own/py holds Microsoft's WebGPU runtime: the sound is made on the graphics card, and the processor takes over when that fails
const RATE = 48000, LEAD = 30; let proc = null, up = false, starting = null, seq = 0, lead = LEAD, fails = 0, note = () => {}; const jobs = new Map();
function bert() { try { const d = path.join(APP, 'BertModelCaches/models--tsukumijima--deberta-v2-large-japanese-char-wwm-onnx/snapshots'); for (const x of fs.readdirSync(d)) for (const n of ['model_fp16.onnx', 'model.onnx']) { const f = path.join(d, x, n); if (fs.existsSync(f)) return f; } } catch { /* none */ } return null; }
const can = () => fs.existsSync(PY) && !!bert() && (fs.existsSync(MODEL + '/dec.onnx') || fs.existsSync(SRC));
function wav(pcm) { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]); }
const run = (args) => new Promise((r) => { const p = spawn(PY, ['-X', 'utf8', '-I', ...args], { windowsHide: true, stdio: 'ignore' }); p.on('exit', (c) => r(c === 0)); p.on('error', () => r(false)); });
function on() {
  if (up) return Promise.resolve(true); if (starting) return starting; if (!can() || fails > 2) return Promise.resolve(false);
  return starting = (async () => {
    if (!fs.existsSync(MODEL + '/dec.onnx') && !await run([path.join(DIR, 'split.py'), SRC, MODEL])) return false;
    try { if (!/JP-Extra/.test(JSON.parse(fs.readFileSync(MODEL + '/hyper.json', 'utf8')).version)) return false; } catch { /* no note in the file: just try */ } // the older kind of voice (three languages) needs a different reader: AivisSpeech speaks it
    return new Promise((ok) => {
      const g = card && fs.existsSync(PYG), p = proc = spawn(g ? PYG : PY, ['-X', 'utf8', '-I', path.join(DIR, 'engine.py'), MODEL, bert()], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, OWN_GAIN: String(gain), OWN_CARD: g ? '1' : '0' } }); first(p.pid); let b = Buffer.alloc(0); const t = setTimeout(() => { ok(false); try { p.kill(); } catch { /* gone */ } }, 60e3);
      p.stdin.on('error', () => {}); p.on('error', () => ok(false)); p.on('exit', () => { clearTimeout(t); if (proc === p) { proc = null; if (g) card = false; else if (up) fails++; up = false; note(false); if (g) setTimeout(() => on(), 500); } ok(false); for (const j of jobs.values()) j.fail(); jobs.clear(); });
      p.stdout.on('data', (d) => { b = b.length ? Buffer.concat([b, d]) : d; while (b.length >= 9) { const n = b.readUInt32LE(5); if (b.length < 9 + n) break; const id = b.readUInt32LE(0), kind = b[4], x = b.subarray(9, 9 + n); if (!id && kind === 2) { clearTimeout(t); up = true; try { carded = !!JSON.parse(x.toString()).card; } catch { carded = false; } note(true); ok(true); } else jobs.get(id)?.got(kind, x); b = b.subarray(9 + n); } });
    });
  })().finally(() => { starting = null; });
}
function use(file) { // which voice; true when this engine can speak it
  const name = path.basename(file || KOHAKU), to = name === KOHAKU ? path.join(DIR, 'kohaku') : path.join(DIR, 'voices', name.slice(0, 8)), from = path.join(APP, 'Models', name); if (to === MODEL) return can(); if (!fs.existsSync(from)) return false;
  let g = {}; try { g = JSON.parse(fs.readFileSync(path.join(DIR, 'gains.json'), 'utf8')); } catch { /* never measured */ } MODEL = to; SRC = from; gain = g[name.slice(0, 8)] || 2.1; fails = 0; const was = !!proc || !!starting; if (was) { const before = starting; off(); (before || Promise.resolve()).then(() => on()); } return can();
}
function off() { up = false; const p = proc; proc = null; if (p) try { p.kill(); } catch { /* gone */ } }
// put(wav, last) gets each piece as it is ready. Resolves true when everything came, false when AivisSpeech should do it (nothing was played), null when it was cancelled.
function say(q, text, { style = 0, speed = 1, head = false, live = () => true, put }) {
  if (!up) return Promise.resolve(false); const id = ++seq, asked = Date.now(), alone = !jobs.size;
  return new Promise((r) => {
    let n = 0, t0 = 0, played = 0, stopped = false; const end = (v) => { clearInterval(eye); clearTimeout(slow); jobs.delete(id); r(v); }, stop = () => { if (stopped) return; stopped = true; try { proc?.stdin.write(JSON.stringify({ stop: id }) + '\n'); } catch { /* gone */ } };
    const eye = setInterval(() => { if (!live()) stop(); }, 60), slow = setTimeout(() => { stop(); if (!n) fails++; end(n ? true : false); }, 8000);
    jobs.set(id, { fail: () => end(n ? true : false), got(kind, x) {
      if (kind === 3) return end(n ? true : false); if (kind === 2) return end(stopped ? null : true); if (stopped) { if (kind === 1) end(null); return; } if (!x.length) return;
      const now = Date.now(), len = x.length / 2 / RATE * 1000; if (!n) { t0 = now; if (carded && alone) { busy = now - asked > 340 ? busy + 1 : 0; if (busy > 2) { busy = 0; card = false; setTimeout(() => { off(); on(); }, 6000); } } } // something else keeps the graphics card busy: back to the processor until the next start
      else if (now - t0 > played - 25) lead = Math.min(90, lead + 12); // a piece came too late: start the next ones with a longer first piece
      played += len; n++; put(wav(Buffer.from(x)), kind === 1);
    } }); proc.stdin.write(JSON.stringify({ id, q: { accent_phrases: q.accent_phrases }, text, style, speed, first: head, lead }) + '\n');
  });
}
module.exports = { card: (v) => { if (v == null) return carded; if (card !== !!v) { card = !!v; if (proc) { off(); on(); } } }, can, on, off, use, say, up: () => up, watch: (f) => { note = f; }, lead: () => lead };
