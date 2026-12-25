'use strict';
// Your own things and clothes for the character. Things are see-through pictures in wardrobe/; the page sticks each one to the part of the model it was put on.
// Clothes are repainted copies of the model's own texture images, in avatars/<model>/outfits/<name>/.
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto');
const PIC = /\.(png|webp)$/i,
  USUAL = /^(?:いつもの|元の|普通の|最初の)(?:服|やつ|格好)?$/,
  code = (n) => crypto.createHash('md5').update(n).digest('hex').slice(0, 10);
const link = (p) => p.split('/').map(encodeURIComponent).join('/');
const isPic = (b) =>
  b.length > 60 && (b.readUInt32BE(0) === 0x89504e47 || (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'));
const extOf = (b) => (b.readUInt32BE(0) === 0x89504e47 ? '.png' : '.webp');
const safe = (n) =>
  String(n)
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\x00-\x1f.]/g, '')
    .trim()
    .slice(0, 40);
// 猫耳、ねこみみ.png has two names: the first is shown, both can be said
const names = (n) =>
  n
    .replace(PIC, '')
    .normalize('NFC')
    .split(/[、,=]+/)
    .map((x) => x.trim())
    .filter(Boolean);
const fold = (s) =>
  String(s)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s、。・_-]/g, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const ON = [
    /^(.+?)(?:を)?(?:つけて|付けて|着けて|かぶって|被って|かけて|着て|出して|持って)(?:みて)?$/,
    /^(?:please )?(?:put on|wear|hold|take out)(?: the| your| my| a| an)? (.+)$/i,
  ],
  OFF = [
    /^(.+?)(?:を)?(?:外して|はずして|取って|とって|脱いで|しまって|片付けて|片づけて)$/,
    /^(?:please )?(?:take off|put away|remove)(?: the| your| my)? (.+)$/i,
  ],
  ALL = /^(?:小物|アクセサリー|つけてるもの|身につけてるもの)?(?:を)?(?:全部|ぜんぶ|全て|すべて)(?:を)?(?:外して|はずして|取って|しまって)$/,
  SET = [
    /^(?:服を)?(.+?)に(?:着替えて|きがえて|着がえて|戻して|変えて|かえて|して)(?:みて)?$/,
    /^(?:please )?change into(?: the| your| my| a| an)? (.+)$/i,
  ];
class Closet {
  constructor({ load, save, avatars, dir }) {
    this.dir = dir;
    this.A = avatars;
    this.store = save;
    this.s = { on: [], fit: {}, outfit: {}, ...load('closet.json', {}) };
  }
  keep() {
    this.store('closet.json', this.s);
  }
  things() {
    let l = [];
    try {
      l = fs
        .readdirSync(this.dir)
        .filter((n) => PIC.test(n) && names(n).length)
        .sort();
    } catch {
      /* none yet */
    }
    return l.map((file) => ({ id: code(file), file, names: names(file) }));
  }
  read(id) {
    const t = this.things().find((x) => x.id === id);
    return t ? { ext: t.file.split('.').pop().toLowerCase(), body: fs.readFileSync(path.join(this.dir, t.file)) } : null;
  }
  add(buf, name) {
    if (!isPic(buf)) return { error: 'picture' };
    const base = safe(String(name).replace(PIC, '')) || '小物';
    let n = base,
      i = 2;
    fs.mkdirSync(this.dir, { recursive: true });
    const taken = new Set(this.things().map((t) => t.file.replace(PIC, '').toLowerCase()));
    while (taken.has(n.toLowerCase())) n = base + i++;
    fs.writeFileSync(path.join(this.dir, n + extOf(buf)), buf);
    return { ok: true, id: code(n + extOf(buf)) };
  }
  rename(id, name) {
    const t = this.things().find((x) => x.id === id),
      n = safe(name);
    if (!t || !names(n).length) return null;
    const file = n + path.extname(t.file),
      to = path.join(this.dir, file);
    if (file === t.file) return id;
    if (fs.existsSync(to) && file.toLowerCase() !== t.file.toLowerCase()) return null;
    fs.renameSync(path.join(this.dir, t.file), to);
    const now = code(file);
    this.s.on = this.s.on.map((x) => (x === id ? now : x));
    for (const f of Object.values(this.s.fit))
      if (f[id]) {
        f[now] = f[id];
        delete f[id];
      }
    this.keep();
    return now;
  }
  remove(id) {
    const t = this.things().find((x) => x.id === id);
    if (!t) return;
    fs.unlinkSync(path.join(this.dir, t.file));
    this.s.on = this.s.on.filter((x) => x !== id);
    for (const f of Object.values(this.s.fit)) delete f[id];
    this.keep();
  }
  put(id, on) {
    this.s.on = this.s.on.filter((x) => x !== id);
    if (on && this.things().some((t) => t.id === id)) this.s.on.push(id);
    this.keep();
  }
  fit(girl, id, f) {
    // where it sits: which piece of the model, and where on it when she is at rest
    const n = (v, a, b) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : 0);
    if (!girl || !this.things().some((t) => t.id === id) || !f) return;
    (this.s.fit[girl] ??= {})[id] = {
      part: String(f.part || '').slice(0, 80),
      x: n(f.x, -1e5, 1e5),
      y: n(f.y, -1e5, 1e5),
      w: n(f.w, 1, 1e5),
      r: n(f.r, -7, 7),
      back: !!f.back,
    };
    this.keep();
  }
  /* ---- clothes ---- */
  textures(girl) {
    const f = girl && this.A.list().some((x) => x.id === girl) && this.A.read(girl);
    try {
      return JSON.parse(f.body).FileReferences.Textures.map((x) => String(x));
    } catch {
      return [];
    }
  }
  outfits(girl) {
    const tex = this.textures(girl).map((t) =>
      path
        .basename(t)
        .replace(/\.[^.]+$/, '')
        .toLowerCase(),
    );
    if (!tex.length) return [];
    const at = path.join(this.A.DIR, path.dirname(girl), 'outfits'),
      url = '/avatars/' + path.posix.dirname(girl) + '/outfits/';
    let dirs = [];
    try {
      dirs = fs.readdirSync(at, { withFileTypes: true }).filter((d) => d.isDirectory());
    } catch {
      /* none */
    }
    return dirs
      .map((d) => ({
        name: d.name.normalize('NFC'),
        files: fs
          .readdirSync(path.join(at, d.name))
          .filter((n) => PIC.test(n))
          .map((n) => [tex.length === 1 ? 0 : tex.indexOf(n.replace(PIC, '').toLowerCase()), link(url + d.name + '/' + n)])
          .filter(([i]) => i >= 0),
      }))
      .filter((o) => o.files.length);
  }
  addOutfit(girl, name, file, buf) {
    const tex = this.textures(girl).map((t) => path.basename(t).replace(/\.[^.]+$/, '')),
      n = safe(name);
    if (!isPic(buf)) return { error: 'picture' };
    if (!tex.length || !n) return { error: 'model' };
    const stem = path.basename(String(file)).replace(PIC, '').toLowerCase(),
      hit = tex.length === 1 ? tex[0] : tex.find((t) => t.toLowerCase() === stem);
    if (!hit) return { error: 'name', want: tex.map((t) => t + '.png') };
    const at = path.join(this.A.DIR, path.dirname(girl), 'outfits', n);
    fs.mkdirSync(at, { recursive: true });
    for (const x of ['.png', '.webp']) fs.rmSync(path.join(at, hit + x), { force: true });
    fs.writeFileSync(path.join(at, hit + extOf(buf)), buf);
    return { ok: true, name: n };
  }
  dress(girl, name) {
    if (name && this.outfits(girl).some((o) => o.name === name)) this.s.outfit[girl] = name;
    else delete this.s.outfit[girl];
    this.keep();
  }
  outfit(girl) {
    const n = this.s.outfit[girl];
    return n && this.outfits(girl).some((o) => o.name === n) ? n : null;
  }
  /* ---- what the page draws, what is said and what the AI is told ---- */
  view(girl) {
    const fit = this.s.fit[girl] || {};
    return {
      girl,
      things: this.things().map((t) => ({
        id: t.id,
        name: t.names[0],
        names: t.names.join('、'),
        url: '/things/' + t.id,
        on: this.s.on.includes(t.id),
        fit: fit[t.id] || null,
      })),
      outfits: this.outfits(girl),
      outfit: this.outfit(girl),
      textures: this.textures(girl).map((t) => link('/avatars/' + path.posix.join(path.posix.dirname(girl), t))),
    };
  }
  order(text, girl, called = '') {
    if (called && text.startsWith(called)) text = text.slice(called.length).replace(/^(?:ちゃん|さん)?[、,\s]*/, '');
    // a whole sentence with the exact name of something that exists, so ordinary talk never sets it off
    const s = String(text)
        .replace(/[。！!？?\s]+$/, '')
        .trim(),
      hit = (l) => l.map((re) => s.match(re)?.[1]).find(Boolean),
      l = this.things(),
      find = (w) => l.find((t) => t.names.some((n) => fold(n) === fold(w)));
    if (ALL.test(s)) return this.s.on.some((id) => l.some((t) => t.id === id)) ? { do: 'dress', off: this.s.on.slice(), say: ['alloff'] } : null;
    let w = hit(OFF);
    if (w) {
      const t = find(w);
      return t && this.s.on.includes(t.id) ? { do: 'dress', off: [t.id], say: ['takeoff', t.names[0]] } : null;
    }
    w = hit(ON);
    const t = w && find(w);
    if (t) return { do: 'dress', on: t.id, say: ['puton', t.names[0]] };
    w = hit(SET) || (w && /着て|wear|put on/i.test(s) ? w : null);
    if (!w) return null;
    const o = this.outfits(girl());
    if (!o.length) return null;
    if (USUAL.test(w)) return { do: 'dress', set: null, say: ['wear', 'いつもの服'] };
    const x = o.find((y) => fold(y.name) === fold(w));
    return x ? { do: 'dress', set: x.name, say: ['wear', x.name] } : null;
  }
  obey(o, girl) {
    if (o.off) for (const id of o.off) this.put(id, false);
    if (o.on) this.put(o.on, true);
    if ('set' in o) this.dress(girl, o.set);
  }
  text(girl) {
    const set = this.outfit(girl),
      on = this.things()
        .filter((t) => this.s.on.includes(t.id))
        .map((t) => t.names[0]);
    return set || on.length
      ? `あなたの今の姿：${[set && `服は「${set}」`, on.length && `「${on.join('」「')}」を身につけているか持っている`].filter(Boolean).join('、')}（相手にも見えている）`
      : '';
  }
}
module.exports = { Closet, isPic };
