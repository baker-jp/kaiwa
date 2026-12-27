'use strict';
// He says her name while no call is on. All of it happens on this PC, and sound without the name is thrown away at once.
// Only the first second and a half of whatever is said gets read, so a talk in the room or a video costs next to nothing.
const { apart, bone, readings } = require('./sounds.cjs'), RATE = 16000;
const LEAD = /^(?:ねえ*ね*え*|なあ+|お+い|おーい|あの(?:さ|ね)?|もしもし|えっと|ヘイ|へい|ちょっと|よ[、。]|hey|hi|ok|okay|オーケー)[、。,\s！!？?ー〜]*/i;
const ABOUT = /^(?:ちゃん|さん)?(?:が(?!んば)|は(?![いーぁ])|の(?!り)|に(?!げ)|を|も(?!う|し|っ)|って|と(?=一緒|いう|話|の|か)|から|より|なら|だ(?!め|れ)|じゃ|です|みたい|っぽい)/; // about her, not to her
const SLUR = new Set(['よろ', 'ひぴ', 'ひび', 'よお', 'よや', 'よゆ', 'よあ', 'やあ', 'ゆう', 'わあ', 'ひき', 'ひし', 'ひい', 'はあ', 'ほお', 'へえ', 'ふう'].flatMap((p) => [p, p[1] + p[0]])); // sounds the listeners mix up in a name they do not know: ヒアリ, きより
const GAP = /^[、。,.\s！!？?ー〜]+/;
// What he said → { rest } when he calls her, else null. rest is what comes after the name.
function called(text, name) {
  let t = String(text || '').normalize('NFKC').trim(); const key = bone(readings(name)[0] || name); if (!t || key.length < 2) return null; for (let i = 0; i < 2; i++) t = t.replace(LEAD, ''); t = t.replace(GAP, ''); let best = null;
  for (let n = 1; n <= Math.min(t.length, name.length + 3); n++) { const p = t.slice(0, n); if (/[、。,.\s！!？?]/.test(p)) continue; for (const r of readings(p)) { const b = bone(r); if (b.length < 2) continue; const s = apart(b, key, SLUR) / Math.max(b.length, key.length); if (s <= 0.2 && (!best || s < best.s)) best = { s, n }; } }
  if (!best) { const all = readings(t.replace(/[、。,.\s！!？?ー〜]/g, ''))[0]; return key.length > 2 && all && t.length <= name.length && (bone(all) === key.slice(0, -1) || bone(all) === key.slice(1)) ? { rest: '' } : null; } // only her name, with one end swallowed: ひよ, より
  const rest = t.slice(best.n).replace(/^\s+/, ''); if (rest.length > 1) { const again = called(rest, name); if (again) return again; } if (ABOUT.test(rest)) return null; return { rest: rest.replace(/^(?:っ(?![てちた])|ちゃん|さん)/, '').replace(GAP, '').trim() };
}
class Called {
  // read(sound) → [texts], every way it was heard; stranger(sound) → true when it is surely not him; on({ rest, tail }) when she is called
  constructor({ vad, read, name, stranger = () => false, on, first = 1.5, max = 9 }) { this.vad = vad; this.read = read; this.name = name; this.stranger = stranger; this.on = on; this.first = first * RATE; this.max = max * RATE; this.gain = 1; this.floor = 0.01; this.n = 0; this.reset(); }
  reset() { this.pre = []; this.utt = null; this.dull = false; this.tail = null; this.len = 0; this.peak = 0; this.id = (this.id || 0) + 1; try { this.vad.reset(); this.vad.clear?.(); } catch { /* new */ } }
  feed(x) {
    let e = 0; for (const v of x) e += v * v; e = Math.sqrt(e / x.length) + 1e-6; this.floor = Math.min(this.floor * 1.004, Math.max(e, 2e-5)); const raw = x; // how quiet this room is, for the call that may follow
    if (this.gain !== 1) x = x.map((v) => Math.max(-1, Math.min(1, v * this.gain))); this.vad.acceptWaveform(x); while (!this.vad.isEmpty()) this.vad.pop(); const d = this.vad.isDetected(); if (this.tail) this.tail.push(raw); this.back = [...(this.back || []).slice(-6), raw];
    if (d && !this.utt) { this.utt = [...this.pre]; this.len = 0; this.dull = false; this.look = null; this.peak = 0; }
    if (this.utt) { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); this.peak = Math.max(this.peak, p); this.len += x.length; if (!this.dull) this.utt.push(x); if (!this.look && !this.dull && this.len > this.first) { const mine = this.utt; this.look = this.find(join(mine)).catch(() => null).then((w) => { if (!w && this.utt === mine) { this.dull = true; mine.length = 0; } return w; }); } if (this.len > this.max) this.dull = true; }
    this.pre.push(x); let n = this.pre.reduce((s, y) => s + y.length, 0); while (n - this.pre[0].length > RATE * 0.4) n -= this.pre.shift().length;
    if (!d && this.utt) { const u = this.dull ? null : join(this.utt); this.utt = null; if (this.peak > 0) this.gain += (Math.max(0.25, Math.min(40, this.gain * 0.5 / this.peak)) - this.gain) * 0.5; if (u && u.length > RATE * 0.35) this.end(u).catch(() => {}); }
  }
  async find(u) { if (u.length < RATE * 0.3) return null; this.n++; for (const t of await this.read(u)) { const w = called(t, this.name()); if (w) return w; } return null; }
  async end(u) { // the whole sentence is there: her name, and maybe already what he wants
    const me = this.id, look = this.look, tail = this.tail = [...this.back]; if (look && !await look) return; const w = await this.find(u); if (me !== this.id) return; if (!w || this.stranger(u)) { if (this.tail === tail) this.tail = null; return; } this.reset(); this.on({ ...w, tail });
  }
}
const join = (l) => { const o = new Float32Array(l.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
module.exports = { Called, called };
