'use strict'; // The private line between his phone and this PC: every frame is locked with a key that only the two of them have (it was in the QR code).
const C = require('crypto');
const id = (key) => C.createHash('sha256').update('kaiwa id').update(key).digest('hex').slice(0, 16), mix = (key, way, a, b) => C.createHmac('sha256', key).update(way).update(a).update(b).digest();
class Line { // up = phone to PC. Each way has its own key and counts its frames, so nothing can be played back or swapped
  constructor(sock, key, a, b, phone, on, lost) {
    this.s = sock; this.kin = mix(key, phone ? 'down' : 'up', a, b); this.kout = mix(key, phone ? 'up' : 'down', a, b); this.in = 0; this.out = 0; this.buf = Buffer.alloc(0); this.on = on; this.lost = lost; this.dead = false;
    sock.setNoDelay(true); sock.on('data', (d) => this.take(d)); for (const e of ['close', 'error', 'end']) sock.on(e, () => this.end());
  }
  n(i) { const b = Buffer.alloc(12); b.writeBigUInt64BE(BigInt(i), 4); return b; }
  take(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (!this.dead && this.buf.length >= 4) { const len = this.buf.readUInt32BE(0); if (len < 17 || len > 4e6) return this.end(); if (this.buf.length < 4 + len) return; const f = this.buf.subarray(4, 4 + len); this.buf = this.buf.subarray(4 + len); let p; try { const x = C.createDecipheriv('aes-256-gcm', this.kin, this.n(this.in++)); x.setAuthTag(f.subarray(len - 16)); p = Buffer.concat([x.update(f.subarray(0, len - 16)), x.final()]); } catch { return this.end(); } this.on(p[0], p.subarray(1)); }
  }
  put(kind, body) { if (this.dead) return; const x = C.createCipheriv('aes-256-gcm', this.kout, this.n(this.out++)), a = x.update(Buffer.from([kind])), b = x.update(body); x.final(); const h = Buffer.alloc(4); h.writeUInt32BE(1 + body.length + 16); this.s.write(Buffer.concat([h, a, b, x.getAuthTag()])); }
  say(o) { this.put(0, Buffer.from(JSON.stringify(o))); }
  get full() { return this.s.writableLength; }
  end() { if (this.dead) return; this.dead = true; this.s.destroy(); this.lost?.(); }
}
/* a quarter of the data for a connection that is paid by the megabyte (IMA ADPCM, each piece stands alone) */
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], TURN = [-1, -1, -1, -1, 2, 4, 6, 8];
const move = (st, c) => { const s = STEP[st.i]; let d = s >> 3; if (c & 4) d += s; if (c & 2) d += s >> 1; if (c & 1) d += s >> 2; st.p = Math.max(-32768, Math.min(32767, st.p + (c & 8 ? -d : d))); st.i = Math.max(0, Math.min(88, st.i + TURN[c & 7])); return st.p; };
function pack(pcm, st = { p: 0, i: 0 }) { const n = pcm.length >> 1, o = Buffer.alloc(3 + ((n + 1) >> 1)); o.writeInt16LE(st.p, 0); o[2] = st.i; for (let k = 0; k < n; k++) { let d = pcm.readInt16LE(k * 2) - st.p, c = 0, s = STEP[st.i]; if (d < 0) { c = 8; d = -d; } if (d >= s) { c |= 4; d -= s; } if (d >= s >> 1) { c |= 2; d -= s >> 1; } if (d >= s >> 2) c |= 1; move(st, c); o[3 + (k >> 1)] |= k & 1 ? c << 4 : c; } return o; }
function unpack(b) { const st = { p: b.readInt16LE(0), i: Math.min(88, b[2]) }, n = (b.length - 3) * 2, o = Buffer.alloc(n * 2); for (let k = 0; k < n; k++) o.writeInt16LE(move(st, k & 1 ? b[3 + (k >> 1)] >> 4 : b[3 + (k >> 1)] & 15), k * 2); return o; }
module.exports = { Line, id, pack, unpack };
