'use strict'; // Her picture at half the size for the phone: node small.cjs in.png out.png. A phone screen shows no difference, and it needs a quarter of the memory.
const fs = require('fs'), Z = require('zlib');
function size(f) { const h = Buffer.alloc(33), d = fs.openSync(f, 'r'); fs.readSync(d, h, 0, 33, 0); fs.closeSync(d); return h.toString('latin1', 1, 4) === 'PNG' ? { w: h.readUInt32BE(16), h: h.readUInt32BE(20), plain: h[24] === 8 && (h[25] === 6 || h[25] === 2) && h[28] === 0, n: h[25] === 6 ? 4 : 3 } : null; }
const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = (b) => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }, chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t, 'latin1'), d]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o; };
function half(from, to) {
  const { w, h, n } = size(from), f = fs.readFileSync(from), parts = []; for (let i = 8; i < f.length;) { const l = f.readUInt32BE(i), t = f.toString('latin1', i + 4, i + 8); if (t === 'IDAT') parts.push(f.subarray(i + 8, i + 8 + l)); i += 12 + l; }
  const raw = Z.inflateSync(Buffer.concat(parts)), row = w * n, W = w >> 1, H = h >> 1, out = Buffer.alloc((W * 4 + 1) * H); let up = new Uint8Array(row), two = null, was = new Uint8Array(W * 4);
  for (let y = 0; y < H * 2; y++) {
    const s = y * (row + 1), k = raw[s], a = new Uint8Array(raw.buffer, raw.byteOffset + s + 1, row);
    if (k === 1) for (let i = n; i < row; i++) a[i] += a[i - n]; else if (k === 2) for (let i = 0; i < row; i++) a[i] += up[i]; else if (k === 3) for (let i = 0; i < row; i++) a[i] += ((i < n ? 0 : a[i - n]) + up[i]) >> 1; else if (k === 4) for (let i = 0; i < row; i++) { const l = i < n ? 0 : a[i - n], u = up[i], c = i < n ? 0 : up[i - n], p = l + u - c, x = Math.abs(p - l), z = Math.abs(p - u), q = Math.abs(p - c); a[i] += x <= z && x <= q ? l : z <= q ? u : c; }
    up = a; if (!(y & 1)) { two = a; continue; }
    const at = (y >> 1) * (W * 4 + 1), now = new Uint8Array(W * 4); for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, m = 0; for (const [q, i] of [[two, x * 2 * n], [two, (x * 2 + 1) * n], [a, x * 2 * n], [a, (x * 2 + 1) * n]]) { const v = n === 4 ? q[i + 3] : 255; r += q[i] * v; g += q[i + 1] * v; b += q[i + 2] * v; m += v; } if (m) { now[x * 4] = Math.round(r / m); now[x * 4 + 1] = Math.round(g / m); now[x * 4 + 2] = Math.round(b / m); } now[x * 4 + 3] = (m + 2) >> 2; } // clear pixels do not colour the edges
    out[at] = 2; for (let i = 0; i < W * 4; i++) out[at + 1 + i] = now[i] - was[i]; was = now;
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 6; const tmp = to + '.part'; fs.writeFileSync(tmp, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', Z.deflateSync(out, { level: 6 })), chunk('IEND', Buffer.alloc(0))])); fs.renameSync(tmp, to);
}
module.exports = { size, half }; if (require.main === module) half(process.argv[2], process.argv[3]);
