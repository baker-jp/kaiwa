'use strict';
// Any Live2D girl he drops in: a zip as it was downloaded, a folder in avatars/, several models in one zip. Loose expressions and motions are added to the model file, as VTube Studio does.
const fs = require('fs'), path = require('path'), { unzipSync } = require('fflate'); const at = require('./place.cjs'), BASE = at('avatars'), OWN = process.env.KAIWA_AVATARS || path.join(process.env.KAIWA_DATA || at('data'), 'avatars'), DIRS = [BASE, OWN]; fs.mkdirSync(BASE, { recursive: true }); // what comes with the program, and what he added
const packs = require('./character/pack.cjs');
const walk = (d, r = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name), r) : [path.relative(r, path.join(d, x.name)).replace(/\\/g, '/')]));
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const usable = (f) => { try { const R = json(f).FileReferences, d = path.dirname(f); return !!R?.Moc && fs.existsSync(path.join(d, R.Moc)) && (R.Textures || []).every((t) => fs.existsSync(path.join(d, t))); } catch { return false; } };
let seen = { key: '', l: [] };
function list() {
  const key = DIRS.filter((d) => fs.existsSync(d)).map((d) => d + fs.statSync(d).mtimeMs + fs.readdirSync(d).length).join('|'); if (key === seen.key) return seen.l; const l = [], names = new Set();
  for (const D of DIRS) if (fs.existsSync(D)) for (const x of fs.readdirSync(D, { withFileTypes: true })) if (x.isDirectory()) {
    if (D === OWN && packs.reserved.test(x.name)) {
      const pack = packs.read(D, x.name);
      if (pack) { const { card, ...entry } = pack; l.push(entry); }
      continue;
    }
    const m = walk(path.join(D, x.name)).filter((f) => /\.model3\.json$/i.test(f) && usable(path.join(D, x.name, f))); for (const f of m) { const id = x.name + '/' + f; if (l.some((q) => q.id === id)) continue; let name = path.basename(f).replace(/\.model3\.json$/i, ''); if (names.has(name.toLowerCase())) name += ` (${x.name})`; names.add(name.toLowerCase()); l.push({ id, name, own: D === OWN }); } }
  seen = { key, l }; return l;
}
function find(p) { for (const D of DIRS) { const f = path.normalize(path.join(D, p)); if (f.startsWith(D + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return f; } return null; }
function read(p) {
  const f = find(p); if (!f) return null; const ext = f.split('.').pop().toLowerCase(); if (!/\.model3\.json$/i.test(f)) return { ext, body: fs.readFileSync(f) };
  const j = json(f), R = (j.FileReferences ??= {}), base = path.dirname(f), all = walk(base), have = new Set((R.Expressions || []).map((x) => x.File)); R.Expressions = [...(R.Expressions || [])];
  for (const x of all) if (/\.exp3\.json$/i.test(x) && !have.has(x)) R.Expressions.push({ Name: path.basename(x).replace(/\.exp3\.json$/i, ''), File: x });
  for (const k of ['Physics', 'Pose', 'DisplayInfo', 'UserData']) if (R[k] && !fs.existsSync(path.join(base, R[k]))) delete R[k]; if (!R.Physics) { const x = all.find((y) => /\.physics3\.json$/i.test(y)); if (x) R.Physics = x; } if (!R.DisplayInfo) { const x = all.find((y) => /\.cdi3\.json$/i.test(y)); if (x) R.DisplayInfo = x; }
  if (!Object.keys(R.Motions || {}).length) { const m = all.filter((x) => /idle.*\.motion3\.json$/i.test(x)); if (m.length) R.Motions = { Idle: m.map((File) => ({ File })) }; } return { ext, body: JSON.stringify(j) };
}
/* Old zips do not say how their names are written. The right way is the one with which the model finds its own files. */
const raw = (n) => (/[^\x00-\xff]/.test(n) ? null : Buffer.from(n, 'latin1')), READ = ['utf-8', 'shift_jis', 'gb18030', 'big5', 'euc-kr'];
function names(files) {
  const keys = Object.keys(files); let best = null; for (const enc of READ) { let m; try { m = new Map(keys.map((k) => { const b = raw(k); return [k, (b ? new TextDecoder(enc, { fatal: true }).decode(b) : k).replace(/\\/g, '/')]; })); } catch { continue; } const all = new Set(m.values()); let ok = 0; for (const [k, n] of m) if (/\.model3\.json$/i.test(n)) { try { const R = JSON.parse(Buffer.from(files[k]).toString('utf8').replace(/^\uFEFF/, '')).FileReferences; for (const f of [R.Moc, ...(R.Textures || [])]) if (all.has(path.posix.join(path.posix.dirname(n), f))) ok++; } catch { /* not a model file */ } } if (!best || ok > best.ok) best = { ok, m }; } return best?.m || new Map(keys.map((k) => [k, k]));
}
const clean = (n) => n.replace(/\.zip$/i, '').replace(/[<>:"/\\|?*\x00-\x1f.#%]/g, '_').trim().slice(0, 60) || 'avatar';
function add(buf, name, deep = 0) {
  if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) return { error: 'zip' }; const id = clean(name); if (packs.reserved.test(id) || !id) return { error: 'zip' }; const to = path.join(OWN, id); let total = 0, n = 0; const old = new Set(list().map((x) => x.id));
  const files = unzipSync(buf, { filter: (f) => { total += f.originalSize; if (total > 1.5e9) throw Error('too big'); return /\.(json|moc3|png|jpg|jpeg|txt|pdf|zip)$/i.test(f.name) && !/(?:^|\/)__MACOSX\//.test(f.name); } }), as = names(files);
  for (const [k, v] of Object.entries(files)) { const f = path.normalize(path.join(to, as.get(k))); if (!f.startsWith(to + path.sep)) continue; if (/\.zip$/i.test(f)) { if (deep < 2) add(Buffer.from(v), id + ' ' + path.basename(f), deep + 1); continue; } fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, v); n++; }
  seen.key = ''; const got = list().filter((x) => x.id.startsWith(id + '/') || !old.has(x.id)); return got.length ? { ok: true, id: got[0].id, all: got.map((x) => x.id), files: n } : { error: 'nomodel' };
}
module.exports = { list, read, add, DIR: OWN, BASE };
