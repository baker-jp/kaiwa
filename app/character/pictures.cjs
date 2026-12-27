'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const MiB = 1024 * 1024;
function decode(pictures) {
  const { PNG } = require('pngjs');
  const files = {}, previews = [];
  let total = 0, pixels = 0;
  for (const [look, text] of Object.entries(pictures)) {
    if (typeof text !== 'string' || text.length > 4 * MiB) throw Error();
    const buf = Buffer.from(text, 'base64');
    if (buf.toString('base64') !== text || buf.length > 3 * MiB || (total += buf.length) > 15 * MiB ||
        buf.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452' || buf[28] !== 0) throw Error();
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    if (!w || !h || w > 2048 || h > 2048 || (pixels += w * h) > 12000000) throw Error();
    let end = false;
    for (let i = 8; i < buf.length;) {
      const type = buf.toString('ascii', i + 4, i + 8);
      if ((type === 'IHDR' && i !== 8) || type === 'acTL' || end) throw Error();
      i += 12 + buf.readUInt32BE(i);
      if (type === 'IEND') end = i === buf.length;
    }
    if (!end) throw Error();
    const image = PNG.sync.read(buf, { checkCRC: true });
    if (image.width !== w || image.height !== h) throw Error();
    // Strip metadata and ancillary chunks. Only a small copy goes to the safety check.
    files[look] = PNG.sync.write(image);
    const scale = Math.min(1, 384 / Math.max(w, h));
    const thumb = new PNG({ width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) });
    for (let y = 0; y < thumb.height; y++) for (let x = 0; x < thumb.width; x++) {
      const at = (Math.floor(y / scale) * w + Math.floor(x / scale)) * 4;
      thumb.data.writeUInt32LE(image.data.readUInt32LE(at), (y * thumb.width + x) * 4);
    }
    previews.push(PNG.sync.write(thumb).toString('base64'));
  }
  return { files, previews };
}
if (!isMainThread && workerData?.type === 'expressions') {
  const result = decode(workerData.pictures);
  parentPort.postMessage(result);
}
function check(pictures, looks) {
  if (!pictures || typeof pictures !== 'object' || !pictures.neutral ||
      !Object.keys(pictures).every(k => looks.includes(k))) throw Error();
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: { type: 'expressions', pictures } });
    const timer = setTimeout(() => worker.terminate(), 20000);
    worker.once('message', resolve).once('error', reject).once('exit', () => {
      clearTimeout(timer);
      reject(Error('Picture decoding stopped'));
    });
  });
}
module.exports = { check };
