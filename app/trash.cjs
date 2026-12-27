'use strict';
// The index is also the order of deletion. Neither the clock nor a display name
// chooses which item to undo, or which directory to remove.
const fs = require('fs'), path = require('path'), { randomUUID } = require('crypto');
const DAY = 86400000, WEEK = 7 * DAY, ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const kinds = ['fact', 'diary', 'skill', 'habit', 'app', 'character', 'pictures'];
const clock = () => ({ wall: Date.now(), up: Math.floor(require('os').uptime() * 1000) });
const valid = (n) => Number.isSafeInteger(n) && n >= 0;
const conflict = () => { throw Error('conflict'); };
function child(dir, name) {
  if (typeof name !== 'string' || !name || /[\\/:<>|?*"\x00-\x1f]|[. ]$/.test(name)) throw Error('unsafe name');
  return path.join(dir, name);
}
// Check every parent before touching its child. lstat sees Windows junctions
// and dangling links too. A missing final component is allowed for creation.
function check(file) {
  const f = path.resolve(file), root = path.parse(f).root;
  let p = root, st;
  for (const part of f.slice(root.length).split(path.sep)) {
    p = child(p, part);
    st = fs.lstatSync(p, { throwIfNoEntry: false });
    if (!st && p === f) return;
    if (!st || st.isSymbolicLink() || !(st.isDirectory() || (p === f && st.isFile()))) throw Error('unsafe path');
  }
  return st;
}
function* tree(dir) {
  if (!check(dir)?.isDirectory()) throw Error('missing set');
  for (const name of fs.readdirSync(dir)) {
    const f = child(dir, name);
    if (check(f).isDirectory()) yield* tree(f);
    else yield f;
  }
  yield dir;
}
function verify(dir) { for (const file of tree(dir)) { /* validate before moving */ } }
function move(from, to) {
  if (!check(from)) throw Error('missing source');
  if (check(to)) conflict();
  fs.renameSync(from, to);
}
class Trash {
  constructor(data, now = clock) {
    this.root = path.resolve(data, 'trash');
    this.file = path.join(this.root, 'index.json');
    this.now = now;
    this.items = [];
    this.age = 0;
    this.last = now();
    this.busy = new Set();
    try {
      if (!check(this.root)) fs.mkdirSync(this.root);
      if (!check(this.file)) return;
      const { items, age, last } = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (!valid(age) || !valid(last.wall) || !valid(last.up) || !Array.isArray(items) ||
          items.some(x => !ID.test(x.id) || !kinds.includes(x.kind) || !valid(x.at) || x.at > age || typeof x.name !== 'string') ||
          new Set(items.map(x => x.id)).size !== items.length) throw Error('invalid index');
      // Count ordinary downtime. A changed boot time and a large gap could
      // also be a bad clock. Give extra recovery time in that case.
      const gap = this.last.wall - last.wall, up = this.last.up - last.up;
      const sameBoot = up >= 0 && Math.abs(gap - up) < 60000;
      const shortRestart = gap > 0 && gap <= DAY && this.last.up < gap;
      this.age = age + (sameBoot ? up : shortRestart ? gap : Math.max(0, up));
      this.items = items;
    } catch { this.blocked = true; }
  }
  time() {
    const n = this.now();
    return this.age + Math.max(0, n.up - this.last.up);
  }
  save(items) {
    if (this.blocked) throw Error('trash unavailable');
    const age = this.time(), last = this.now(), tmp = this.file + '.' + randomUUID();
    if (!valid(age) || !valid(last.up) || !valid(last.wall)) throw Error('invalid clock');
    check(this.file);
    fs.writeFileSync(tmp, JSON.stringify({ items, age, last }), { flag: 'wx', flush: true });
    fs.renameSync(tmp, this.file);
    this.items = items;
  }
  put(kind, name, value, index) {
    if (!kinds.includes(kind) || typeof name !== 'string') throw Error('invalid item');
    const x = { id: randomUUID(), kind, name, value: structuredClone(value), index, at: this.time() };
    this.save([x, ...this.items]);
    return x;
  }
  list() {
    const now = this.time();
    return this.items.map(({ id, kind, name, at }) => ({ id, kind, name, days: Math.max(0, Math.ceil((at + WEEK - now) / DAY)) }));
  }
  remove(x) { this.save(this.items.filter(y => y !== x)); }
  restore(id, apply) {
    const x = this.items.find(y => y.id === id);
    if (!x || this.busy.has(id) || this.time() - x.at >= WEEK) return false;
    check(this.file);
    apply(x);
    this.remove(x);
    return true;
  }
  // One imported folder can contain several models. Keep their generated
  // thumbnails with them. No path supplied by the client is used here.
  pictures(dir, pics, name, ids, names) {
    const from = child(dir, name);
    verify(from);
    const thumbs = check(pics) ? ids.map(require('./looks.cjs').pic).filter(f => check(child(pics, f))?.isFile()) : [];
    const x = this.put('pictures', name, { names, thumbs });
    const dest = child(this.root, x.id);
    try {
      fs.mkdirSync(dest);
      this.transfer([[from, child(dest, 'set')], ...thumbs.map(f => [child(pics, f), child(dest, f)])]);
    } catch (e) {
      if (!e.rollbackFailed) this.remove(x);
      throw e;
    }
  }
  bringPictures(x, dir, pics) {
    const from = child(this.root, x.id), dest = child(dir, x.name);
    verify(from);
    if (!check(dir)) fs.mkdirSync(dir);
    if (x.value.thumbs.length && !check(pics)) fs.mkdirSync(pics);
    this.transfer([[child(from, 'set'), dest], ...x.value.thumbs.map(f => [child(from, f), child(pics, f)])]);
    if (check(from)?.isDirectory()) fs.rmdirSync(from);
  }
  transfer(pairs) {
    const done = [];
    try { for (const [a, b] of pairs) { move(a, b); done.push([a, b]); } }
    catch (e) {
      for (const [a, b] of done.reverse()) try { move(b, a); } catch { e.rollbackFailed = true; }
      throw e;
    }
  }
  async purge(id) {
    const x = this.items.find(y => y.id === id);
    if (!x || this.busy.has(id)) return false;
    this.busy.add(id);
    try {
      check(this.file);
      if (x.kind === 'pictures') {
        // Preflight the whole tree, then recheck each path immediately before
        // removal. Never hand recursive removal a path. Yield between batches.
        const files = [];
        for (const file of tree(child(this.root, x.id))) {
          files.push(file);
          if (files.length % 16 === 0) await new Promise(r => setImmediate(r));
        }
        for (let i = 0; i < files.length; i++) {
          if (i && i % 16 === 0) await new Promise(r => setImmediate(r));
          const f = files[i];
          if (check(f).isDirectory()) fs.rmdirSync(f);
          else fs.unlinkSync(f);
        }
      }
      this.remove(x);
      return true;
    } finally { this.busy.delete(id); }
  }
  async sweep() {
    if (!this.items.length || this.blocked) return;
    // Checkpoint the clock and expire all text entries in one atomic write.
    const now = this.time();
    this.save(this.items.filter(x => x.kind === 'pictures' || now - x.at < WEEK));
    for (const x of this.items) if (x.kind === 'pictures' && now - x.at >= WEEK) {
      await new Promise(r => setImmediate(r));
      try { await this.purge(x.id); } catch { /* locked or linked: leave it for a later pass */ }
    }
  }
}
module.exports = { Trash, conflict };
