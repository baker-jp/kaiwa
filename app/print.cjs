'use strict';
// Knows his voice. She learns it while he talks, without any setup, and then voices from a video or other people cannot give her orders.
// One print for each microphone: the same person scores 0.6 to 0.9 on the microphone he was learned on, but only 0.2 to 0.4 on another one, which is as low as a stranger.
// A print is a row of numbers, not sound. It stays in the data folder on this PC, and one click forgets it.
const fs = require('fs'), path = require('path'), RATE = 16000, MODEL = process.env.KAIWA_PRINT || require('./place.cjs')('print/campplus.onnx');
const NEED = 5, LIMIT = 0.36, SURE = 0.55, limit = (sec = 9) => (sec < 0.48 ? 0.08 : sec < 0.9 ? 0.12 : sec < 1.4 ? 0.18 : 0.26), // the shorter the piece, the surer it must be. Rather let a video through than ignore him: in the first real call one of his 60 sentences was blocked at 0.2
  unit = (v) => { const l = Math.hypot(...v) || 1; return Array.from(v, (x) => x / l); }, cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
function core(x, max = 2.2) { // the part with a voice in it, at most two seconds: enough to know, and it takes about 20 ms
  let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); const th = top * 0.08; let a = 0, b = x.length; while (a < b && Math.abs(x[a]) < th) a++; while (b > a && Math.abs(x[b - 1]) < th) b--; const n = max * RATE | 0; if (b - a > n) { a += (b - a - n) >> 1; b = a + n; } return x.subarray(a, b);
}
class Print {
  constructor({ dir, read = null, now = Date.now }) { this.file = path.join(dir, 'print.json'); this.now = now; this.mic = ''; this.x = null; this.read_ = read; this.all = {}; try { this.all = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* nobody yet */ } }
  can() { return !!this.read_ || fs.existsSync(MODEL); }
  use(mic) { this.mic = String(mic || '').slice(0, 80); }
  get me() { return this.all[this.mic] || null; }
  known() { return (this.me?.n || 0) >= NEED; }
  read(x) { // → the numbers of this voice, or null when it is too short to tell
    if (!this.can()) return null; const c = core(x); if (c.length < RATE * 0.3) return null; if (this.read_) return unit(this.read_(c)); try { if (!this.x) { const S = require('sherpa-onnx-node'); this.x = new S.SpeakerEmbeddingExtractor({ model: MODEL, numThreads: 2, provider: 'cpu' }); } const s = this.x.createStream(); s.acceptWaveform({ samples: c, sampleRate: RATE }); s.inputFinished(); return Object.assign(unit(this.x.compute(s)), { sec: c.length / RATE }); } catch { return null; }
  }
  score(e) { return e && this.me ? cos(e, unit(this.me.v)) : null; }
  other(e, x = null) { // x: the whole sound. He may have talked over the video, so a long piece is only someone else's when he is in no part of it
    const s = this.known() ? this.score(e) : null; if (s == null || s >= limit(e.sec)) return false; if (x && !this.read_) { const w = 1.6 * RATE | 0; for (let i = 0, n = 0; i + w <= x.length && n < 6; i += Math.max(w, (x.length - w) / 5 | 0), n++) { const p = this.read(x.subarray(i, i + w)); if (p && this.score(p) >= limit(p.sec)) return false; } } return true;
  }
  learn(e, sure = false, loud = false) { // only from sentences that are his beyond doubt: nothing else was making a sound, or he sounds just like the one heard in a quiet moment
    if (!e || !this.mic || (!sure && (e.sec || 9) < 1.4)) return; const m = this.me, s = this.score(e); if (loud && !sure && (!m || this.known() || s < SURE)) return; if (!m) this.all[this.mic] = { v: [...e], n: 1 };
    else if (sure) { m.v = m.v.map((x, i) => x + e[i] * Math.max(1, Math.min(m.n, 20) / 3)); m.n++; }
    else if (!this.known()) { if (s < LIMIT) { if ((m.miss = (m.miss || 0) + 1) > 2) this.all[this.mic] = { v: [...e], n: 1 }; return; } m.v = m.v.map((x, i) => x + e[i]); m.n++; m.miss = 0; } // someone else at the very start: begin again
    else if (s >= SURE) { const k = Math.min(m.n, 40), u = unit(m.v); m.v = u.map((x, i) => x * k + e[i]); m.n++; } else return; this.save();
  }
  save() { try { fs.writeFileSync(this.file, JSON.stringify(this.all, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(5) : v))); } catch { /* next time */ } }
  forget() { this.all = {}; try { fs.unlinkSync(this.file); } catch { /* none */ } }
  state() { return { can: this.can(), n: Math.min(NEED, this.me?.n || 0), need: NEED, known: this.known() }; }
}
module.exports = { Print, core };
