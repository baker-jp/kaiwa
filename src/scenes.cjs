'use strict';
// Backgrounds you add yourself: pictures in scenes/.
const fs = require('fs'),
  path = require('path');
const DIR = process.env.KAIWA_SCENES || path.join(require('./root.cjs'), 'scenes');
let all = null;
// Without a list.json every picture in the folder is a background with its file name as its name. 海-day.jpg, 海-evening.jpg and 海-night.jpg become one place that follows the clock.
const TIMES = { day: 'day', evening: 'eve', night: 'night' },
  files = new Map(),
  code = (n) => require('crypto').createHash('md5').update(n).digest('hex').slice(0, 10);
function folder() {
  const places = new Map();
  let names = [];
  try {
    names = fs
      .readdirSync(DIR)
      .filter((n) => /\.(jpe?g|png|webp)$/i.test(n))
      .sort();
  } catch {
    /* no folder yet */
  }
  for (const n of names) {
    const m = n
        .replace(/\.[^.]+$/, '')
        .normalize('NFC')
        .match(/^(.+?)(?:-(day|evening|night))?$/),
      name = m[1],
      f = code(n),
      o = places.get(name) || { id: f, name, group: '自分の背景', v: [] };
    files.set(f, n);
    o.v.push({ t: TIMES[m[2]] || 'day', f });
    places.set(name, o);
  }
  for (const o of places.values()) {
    o.v.sort((a, b) => ['day', 'eve', 'night'].indexOf(a.t) - ['day', 'eve', 'night'].indexOf(b.t));
    o.id = o.v[0].f;
  }
  return [...places.values()];
}
const list = () =>
  all ||
  (all = (() => {
    try {
      return JSON.parse(fs.readFileSync(path.join(DIR, 'list.json'), 'utf8'));
    } catch {
      return folder();
    }
  })());
const read = (p) => {
  const m = p.match(/^(t\/)?([a-z0-9_-]+)\.jpg$/);
  if (!m) return null;
  list();
  const f = path.join(DIR, files.get(m[2]) || p);
  return fs.existsSync(f) ? fs.readFileSync(f) : null;
};
function find(what) {
  // 「背景を夜の海にして」 → the sea at night
  const s = String(what || '')
      .normalize('NFKC')
      .replace(/[\s、。]/g, '')
      .replace(/^夜景$/, '夜の都会'),
    t = /夜|深夜/.test(s) ? 'night' : /夕方|夕焼け|夕暮れ/.test(s) ? 'eve' : /昼|日中|朝/.test(s) ? 'day' : null,
    n = s.replace(/^(?:夜|深夜|夕方|夕焼け|夕暮れ|昼間?|日中|朝)の/, '').replace(/の(?:夜|夕方|昼間?|中|背景)$/, ''),
    l = list();
  const o =
    l.find((x) => x.name === n) || l.find((x) => x.name.replace(/（.*/, '') === n) || (n.length > 1 && l.find((x) => x.name.includes(n))) || null;
  if (!o) return null;
  const v = t && o.v.find((x) => x.t === t);
  return { bg: v ? v.f : o.id, name: (v ? { night: '夜の', eve: '夕方の', day: '昼の' }[t] : '') + o.name };
}
const any = (not) => {
  const l = list().filter((x) => x.id !== not);
  const o = l[Math.floor(Math.random() * l.length)];
  return o ? { bg: o.id, name: o.name } : null;
};
function add(buf, name) {
  // one more wallpaper, under the name it will be called by
  const jpg = buf.length > 100 && buf.readUInt16BE(0) === 0xffd8;
  if (!jpg) return { error: 'picture' };
  const base =
    String(name)
      .normalize('NFC')
      .replace(/\.[^.]+$/, '')
      .replace(/[<>:"/\\|?*\x00-\x1f.]/g, '')
      .trim()
      .slice(0, 40) || '背景';
  fs.mkdirSync(DIR, { recursive: true });
  let n = base,
    i = 2;
  while (fs.existsSync(path.join(DIR, n + '.jpg'))) n = base + i++;
  fs.writeFileSync(path.join(DIR, n + '.jpg'), buf);
  all = null;
  files.clear();
  const f = code(n + '.jpg');
  return { ok: true, id: list().find((x) => x.v.some((v) => v.f === f))?.id };
}
module.exports = { list, read, find, any, add };
