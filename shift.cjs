'use strict';
// Test copy only: lets hours or days pass, so memory can be tried without waiting. Every jump is a clean restart with a clock that runs ahead.
// The first jump copies her data to data/before-jump; going back puts that copy in place again (settings stay as they are now).
const fs = require('fs'), path = require('path'), R = Date, DATA = process.env.KAIWA_DATA || require('./place.cjs')('data'), FILE = path.join(DATA, 'shift.json'), SAFE = path.join(DATA, 'before-jump'), KEEP = /^(?:settings|print|pace|shift)\.json$/;
const dev = path.basename(__dirname) === 'kaiwa-test' || !!process.env.KAIWA_DEV, files = (d) => fs.readdirSync(d).filter((f) => /\.jsonl?$/.test(f) && !KEEP.test(f));
if (process.env.KAIWA_AGAIN) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000); // the old one is still closing
let hours = 0; if (dev) try { const s = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (s.back) { const undone = path.join(DATA, 'undone-jump'); fs.mkdirSync(undone, { recursive: true }); for (const f of files(DATA)) { fs.copyFileSync(path.join(DATA, f), path.join(undone, f)); if (!fs.existsSync(path.join(SAFE, f))) fs.rmSync(path.join(DATA, f)); } for (const f of files(SAFE)) fs.copyFileSync(path.join(SAFE, f), path.join(DATA, f)); fs.rmSync(FILE); } else hours = +s.hours || 0; } catch { /* no jump */ }
if (hours) { const off = hours * 36e5; global.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }
function plan(h) { // h hours further, or 0 = back to the real time. false = nothing to do
  if (!dev || !(h >= 0 && h <= 24 * 60) || (!h && !hours)) return false; if (h && !hours) { fs.mkdirSync(SAFE, { recursive: true }); for (const f of files(SAFE)) fs.rmSync(path.join(SAFE, f)); return () => { for (const f of files(DATA)) fs.copyFileSync(path.join(DATA, f), path.join(SAFE, f)); fs.writeFileSync(FILE, JSON.stringify({ hours: h })); }; }
  return () => fs.writeFileSync(FILE, JSON.stringify(h ? { hours: hours + h } : { back: true }));
}
module.exports = { dev, hours, plan };
