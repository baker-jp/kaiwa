'use strict';
// Any Live2D girl the user drops in: a zip from BOOTH or a folder in avatars/. Loose expressions and motions are added to the model file, as VTube Studio does.
const fs = require('fs'),
  path = require('path'),
  { unzipSync } = require('fflate');
const DIR = process.env.KAIWA_AVATARS || path.join(require('./root.cjs'), 'avatars');
fs.mkdirSync(DIR, { recursive: true });
const walk = (d, r = d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name), r) : [path.relative(r, path.join(d, x.name)).replace(/\\/g, '/')]));
function list() {
  return fs
    .readdirSync(DIR, { withFileTypes: true })
    .filter((x) => x.isDirectory())
    .flatMap((x) =>
      walk(path.join(DIR, x.name))
        .filter((f) => /\.model3\.json$/i.test(f))
        .map((f) => ({ id: x.name + '/' + f, name: path.basename(f).replace(/\.model3\.json$/i, '') })),
    );
}
function read(p) {
  const f = path.normalize(path.join(DIR, p));
  if (!f.startsWith(DIR + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return null;
  const ext = f.split('.').pop().toLowerCase();
  if (!/\.model3\.json$/i.test(f)) return { ext, body: fs.readFileSync(f) };
  const j = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')),
    R = (j.FileReferences ??= {}),
    base = path.dirname(f),
    all = walk(base),
    have = new Set((R.Expressions || []).map((x) => x.File));
  R.Expressions = [...(R.Expressions || [])];
  for (const x of all)
    if (/\.exp3\.json$/i.test(x) && !have.has(x)) R.Expressions.push({ Name: path.basename(x).replace(/\.exp3\.json$/i, ''), File: x });
  if (!Object.keys(R.Motions || {}).length) {
    const m = all.filter((x) => /idle.*\.motion3\.json$/i.test(x));
    if (m.length) R.Motions = { Idle: m.map((File) => ({ File })) };
  }
  return { ext, body: JSON.stringify(j) };
}
const name8 = (n) => {
  const b = Buffer.from(n, 'latin1');
  if (/[^\x00-\xff]/.test(n)) return n;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('shift_jis').decode(b);
  }
};
function add(buf, name) {
  if (buf.readUInt32LE(0) !== 0x04034b50) return { error: 'zip' };
  const id =
      name
        .replace(/\.zip$/i, '')
        .replace(/[<>:"/\\|?*\x00-\x1f.]/g, '_')
        .slice(0, 60) || 'avatar',
    to = path.join(DIR, id);
  let total = 0;
  const files = unzipSync(buf, {
    filter: (f) => {
      total += f.originalSize;
      if (total > 1.5e9) throw Error('too big');
      return /\.(json|moc3|png|jpg|jpeg|txt|pdf|zip)$/i.test(f.name);
    },
  });
  let n = 0;
  for (const [k, v] of Object.entries(files)) {
    const f = path.normalize(path.join(to, name8(k)));
    if (!f.startsWith(to + path.sep)) continue;
    if (/\.zip$/i.test(f)) continue;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, v);
    n++;
  }
  const got = list().filter((x) => x.id.startsWith(id + '/'));
  return got.length ? { ok: true, id: got[0].id, files: n } : { error: 'nomodel' };
}
module.exports = { list, read, add, DIR };
