'use strict';
// A power cut, a full disk or a hand edit must neither stop her nor lose what she knows: a broken file is set aside, the copy from the last good start comes back, and a write that fails is told instead of thrown.
const fs = require('fs'), path = require('path');
const LISTS = { memory: 't', diary: 't', self: 't', log: 'o', habits: 'o', threads: 'o', timers: 'o', slips: 'o', words: 'o', list: '', news: '', pace: '' }; // t: rows with a text, o: rows, '': plain values
const BOXES = { settings: {}, soul: { view: [], wonder: [] }, skills: { list: [], apps: {} }, usage: { days: {}, calls: [] }, rhythm: { on: [], said: [], asked: 0, first: 0 }, level: {}, music: { info: {}, heard: {}, liked: [] }, modes: {}, decks: {}, 'today-news': {}, greet: {}, door: {}, plugins: {}, jokes: { off: {}, ours: {} }, print: {}, 'her-weather': {} };
const kind = (x) => (Array.isArray(x) ? 'list' : x === null ? 'null' : typeof x), row = (need) => (x) => (need === '' ? x != null : kind(x) === 'object' && (need !== 't' || typeof x.t === 'string'));
function mend(name, x) { // the value as it can be used, or undefined when it is no use at all
  if (name in LISTS) return Array.isArray(x) ? x.filter(row(LISTS[name])) : undefined; if (kind(x) !== 'object') return undefined; const o = { ...x }; for (const [k, v] of Object.entries(BOXES[name])) if (kind(o[k]) !== kind(v)) o[k] = v; return o;
}
function check(dir, now = Date.now()) { // → the names that were broken
  const broken = [];
  for (const name of [...Object.keys(LISTS), ...Object.keys(BOXES)]) {
    const f = path.join(dir, name + '.json'); let text, x; try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
    try { x = mend(name, JSON.parse(text)); } catch { x = undefined; }
    try {
      if (x === undefined) { fs.renameSync(f, `${f}.broken-${now}`); broken.push(name); try { const good = mend(name, JSON.parse(fs.readFileSync(f + '.good', 'utf8'))); if (good !== undefined) fs.writeFileSync(f, JSON.stringify(good, null, 1)); } catch { /* there was no good one yet */ } continue; }
      if (JSON.stringify(x) !== JSON.stringify(JSON.parse(text))) { fs.copyFileSync(f, `${f}.broken-${now}`); broken.push(name); fs.writeFileSync(f, JSON.stringify(x, null, 1)); } else fs.writeFileSync(f + '.good', text);
    } catch { /* locked or the disk is full: it is read as it is */ }
  }
  try { const f = path.join(dir, 'talk.jsonl'), l = fs.readFileSync(f, 'utf8'), ok = l.split('\n').filter((s) => { if (!s) return false; try { return kind(JSON.parse(s)) === 'object'; } catch { return false; } }); const whole = ok.map((s) => s + '\n').join(''); if (whole !== l) { fs.copyFileSync(f, `${f}.broken-${now}`); fs.writeFileSync(f, whole); } } catch { /* no talk yet */ } // a line cut off in the middle would swallow the next one
  return broken;
}
let told = () => {}; const lost = new Set(); // by file, so one that saves fine in between does not make it be told again
function write(file, text) { // tmp and rename, so the old one stays whole when this fails
  try { fs.writeFileSync(file + '.tmp', text); fs.renameSync(file + '.tmp', file); lost.delete(file); return true; } catch (e) { const first = !lost.size; if (!lost.has(file)) console.error('not saved:', file, e.message); lost.add(file); if (first) told(); return false; }
}
module.exports = { check, write, mend, failed: (f) => { told = f; }, unsaved: () => lost.size > 0 };
