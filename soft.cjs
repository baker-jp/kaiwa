'use strict';
// Takes the sting out of a voice. Where the ear is most sensitive (2.3-6 kHz) loud, high syllables can hurt; only in those moments that band is turned down, in step with the sound itself. No look-ahead, so no waiting: a sample goes in, a sample comes out.
const RATE = 48000, band = (f, q) => { const w = 2 * Math.PI * f / RATE, a = Math.sin(w) / (2 * q), n = 1 + a; return [a / n, -2 * Math.cos(w) / n, (1 - a) / n]; };
const BANDS = [band(3000, 1.6), band(4600, 1.8)], UP = 1 - Math.exp(-1 / (RATE * 0.0015)), DOWN = 1 - Math.exp(-1 / (RATE * 0.035)), SLOW = 1 - Math.exp(-1 / (RATE * 0.03));
class Soft {
  constructor({ over = [0.2, 0.15], most = 0.3, level = 0.84 } = {}) { this.over = over; this.most = most; this.level = level; this.z = BANDS.map(() => [0, 0]); this.e = BANDS.map(() => 0); this.g = BANDS.map(() => 1); this.all = 0; }
  run(b) { // 16-bit sound, changed in place
    const n = b.length >> 1, x = new Int16Array(b.buffer, b.byteOffset, b.byteOffset % 2 ? 0 : n), even = x.length === n;
    for (let i = 0; i < n; i++) {
      const v = (even ? x[i] : b.readInt16LE(i * 2)) / 32768; let o = v; this.all += (v * v - this.all) * SLOW; const all = Math.sqrt(this.all) + 1e-4;
      for (let k = 0; k < BANDS.length; k++) { const [a, c, d] = BANDS[k], z = this.z[k], y = a * v + z[0]; z[0] = z[1] - c * y; z[1] = -a * v - d * y;
        const p = y * y; this.e[k] += (p - this.e[k]) * (p > this.e[k] ? UP * 0.5 : DOWN); const r = Math.sqrt(this.e[k]) / all, want = r > this.over[k] ? Math.max(this.most, this.over[k] / r) : 1; this.g[k] += (want - this.g[k]) * (want < this.g[k] ? UP : DOWN); o -= y * (1 - this.g[k]); }
      o *= this.level; const m = Math.abs(o); if (m > 0.8) o = Math.sign(o) * (0.8 + 0.16 * Math.tanh((m - 0.8) / 0.16)); const s = Math.round(o * 32767); if (even) x[i] = s; else b.writeInt16LE(s, i * 2);
    } return b;
  }
}
module.exports = { Soft };
