'use strict';
// Finding a file or a folder by what the user calls it, and opening it. Only the user's own everyday folders and what Windows lists as recently used; programs and scripts are never opened.
const fs = require('fs'),
  path = require('path'),
  os = require('os'),
  D = require('./dict.cjs'),
  { flat, bones } = require('./hands.cjs');
const H = os.homedir();
const EXT = {
  pdf: ['pdf'],
  pic: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'heic', 'avif'],
  shot: ['png', 'jpg'],
  vid: ['mp4', 'mkv', 'mov', 'webm', 'avi', 'm4v'],
  snd: ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac'],
  doc: ['docx', 'doc', 'odt', 'rtf'],
  xls: ['xlsx', 'xls', 'csv', 'ods', 'tsv'],
  ppt: ['pptx', 'ppt', 'odp'],
  txt: ['txt', 'md', 'log', 'epub', 'srt'],
};
const SAFE = new Set(Object.values(EXT).flat().concat('zip', 'apkg', 'psd', 'clip', 'kra', 'blend', 'svg')),
  ext = (n) => path.extname(n).slice(1).toLowerCase();
const SKIP = /^(?:\.|\$|node_modules|__pycache__|appdata|venv|site-packages|windows|program files)|\.(?:tmp|crdownload|part)$/i;
const roots = () => {
  const one = (n) => [path.join(H, n), path.join(H, 'OneDrive', n)].filter((p) => fs.existsSync(p));
  return { down: one('Downloads'), desk: one('Desktop'), docs: one('Documents'), pics: one('Pictures'), vids: one('Videos'), music: one('Music') };
};
class Files {
  constructor({ run, dirs, recent, extra = ['D:\\'], born = true }) {
    this.run = run;
    this.born = born;
    this.dirs = dirs || roots();
    this.recent = recent || path.join(process.env.APPDATA || '', 'Microsoft/Windows/Recent');
    this.extra = extra;
    this.at = 0;
    this.list = [];
  }
  async walk(dir, deep, out, tag) {
    let l;
    try {
      l = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const x of l) {
      if (SKIP.test(x.name) || out.length > 20000) continue;
      const p = path.join(dir, x.name);
      if (x.isDirectory()) {
        out.push({ n: x.name, p, dir: true, tag });
        if (deep > 0) await this.walk(p, deep - 1, out, tag);
      } else if (x.isFile() && SAFE.has(ext(x.name))) out.push({ n: x.name, p, tag });
    }
  }
  async load(force) {
    if (!force && Date.now() - this.at < 60e3) return this.list;
    const out = [];
    for (const [k, l] of Object.entries(this.dirs)) for (const d of l) await this.walk(d, k === 'docs' ? 3 : 2, out, k);
    for (const d of this.extra) {
      try {
        for (const x of await fs.promises.readdir(d, { withFileTypes: true }))
          if (x.isDirectory() && !SKIP.test(x.name)) out.push({ n: x.name, p: path.join(d, x.name), dir: true, tag: 'disk' });
      } catch {
        /* no such disk */
      }
    }
    this.at = Date.now();
    return (this.list = out);
  }
  async used() {
    let l;
    try {
      l = await fs.promises.readdir(this.recent);
    } catch {
      return [];
    }
    const o = [];
    for (const n of l) {
      const m = n.match(/^(.+)\.lnk$/i);
      if (!m) continue;
      const e = ext(m[1]);
      if (e && e.length < 5 && !SAFE.has(e) && /^[a-z0-9]+$/.test(e)) continue;
      const p = path.join(this.recent, n);
      try {
        o.push({ n: m[1], p, dir: !e, at: (await fs.promises.stat(p)).mtimeMs, tag: 'recent' });
      } catch {
        /* gone */
      }
    }
    return o.sort((a, b) => b.at - a.at);
  }
  async stamp(l) {
    await Promise.all(
      l.map(async (x) => {
        if (x.at) return;
        try {
          const s = await fs.promises.stat(x.p);
          x.at = Math.max(s.mtimeMs, x.tag === 'down' && this.born ? s.birthtimeMs : 0);
        } catch {
          x.at = 0;
        }
      }),
    );
    return l;
  }
  // 「さっきのPDF」: the one last opened or saved. 「ダウンロードしたやつ」: the last one that came in.
  async newest(kind, { down = false, yday = false } = {}) {
    const ok = (x) => !x.dir && (kind === 'any' || EXT[kind]?.includes(ext(x.n))),
      shot = (x) => /screenshot|スクリーンショット|スクショ|\d{4}-\d\d-\d\d/i.test(x.n) || /Screenshots|スクリーンショット/i.test(x.p),
      all = await this.load(true);
    let l = all.filter((x) => ok(x) && (!down || x.tag === 'down') && (kind !== 'shot' || shot(x)));
    await this.stamp(l);
    if (!down && kind !== 'shot') l = l.concat((await this.used()).filter(ok));
    if (yday) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      l = l.filter((x) => x.at < +d && x.at > +d - 864e5);
    }
    return l.sort((a, b) => b.at - a.at)[0] || null;
  }
  score(n, f, r, b) {
    const s = flat(n.replace(/\.[a-z0-9]{2,5}$/i, ''));
    if (!s) return 0;
    if (s === f) return 10;
    if (f.length > 1 && s.startsWith(f)) return 8 - Math.min(2, (s.length - f.length) / 12);
    if (f.length > 1 && s.includes(f)) return 6 - Math.min(2, (s.length - f.length) / 14);
    if (b.length > 2 && /^[ァ-ヶー]+$/.test(f) && bones(s).includes(b)) return 4;
    if (r.length > 3 && /[一-龯ぁ-んァ-ヶ]/.test(s)) {
      const k = D.hira(D.reading(n)).replace(/[^ぁ-んー]/g, '');
      if (k === r) return 7;
      if (k.includes(r)) return 5 - Math.min(2, (k.length - r.length) / 14);
    }
    return 0;
  }
  async byName(name, kind = 'any') {
    const f = flat(name),
      r = D.hira(D.reading(name)).replace(/[^ぁ-んー]/g, ''),
      b = bones(name),
      ok = (x) => (kind === 'dir' ? x.dir : kind === 'any' ? true : !x.dir && EXT[kind]?.includes(ext(x.n))),
      l = [...(await this.used()), ...(await this.load())]
        .filter(ok)
        .map((x) => ({ x, k: this.score(x.n, f, r, b) }))
        .filter((x) => x.k > 0)
        .sort((a, b) => b.k - a.k)
        .slice(0, 12);
    await this.stamp(l.map((y) => y.x));
    const top = l[0]?.k || 0;
    return l.filter((y) => y.k > top - 0.6).sort((a, b) => (b.x.at || 0) - (a.x.at || 0))[0]?.x || null;
  }
  open(x) {
    if (!x.dir && !SAFE.has(ext(x.n))) return false;
    this.run('explorer.exe', [x.p]);
    return true;
  }
  show(x) {
    this.run('explorer.exe', ['/select,', x.p]);
  }
  say(x) {
    return x.n
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[_\-]+/g, ' ')
      .replace(/[「」]/g, '')
      .trim()
      .slice(0, 28);
  }
}
module.exports = { Files, SAFE, EXT };
