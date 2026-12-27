'use strict'; const fs = require('fs'), path = require('path');
// Things she pulls out: drinks, snacks, a plush. The clock and the talk decide, her lines are ready-made, and Claude is only told what she is holding.
// name, the words for it, and when she may take it out by herself (null: only when he asks)
const ITEMS = {
  bear: ['くまのタピオカ', /タピオカ|ボバ|boba/i, (h) => h >= 14 && h < 20], boba: ['タピオカ', /タピオカ|ボバ|boba/i, (h) => h >= 14 && h < 20], choco: ['ホットチョコ', /ココア|ホットチョコ|cocoa/i, (h, m) => (m >= 11 || m <= 2) && (h >= 17 || h < 2)], toast: ['トースト', /トースト|食パン/, (h) => h >= 5 && h < 10], dragon: ['ドラゴンのぬいぐるみ', /ドラゴン|ぬいぐるみ/, (h) => h >= 22 || h < 4],
  matcha: ['抹茶タピオカ', /抹茶/, null], rose: ['いちごのタピオカ', /いちご(?:の)?タピオカ/, null], mug: ['猫のカップのタピオカ', /猫(?:の)?(?:カップ|タピオカ)|タピオカ/, null], latte: ['カフェラテ', /コーヒー|カフェラテ|ラテ|coffee/i, null], tea: ['緑茶', /緑茶|お茶|紅茶/, null], pudding: ['プリン', /プリン(?!ト|タ|セ)|pudding/i, null], cocoa: ['ホットチョコ', /ココア|ホットチョコ|cocoa/i, null], milk: ['いちごミルク', /いちごミルク|いちご牛乳/, null],
};
for (const k of Object.keys(ITEMS)) if (!fs.existsSync(path.join(__dirname, 'public', 'wear', `h-${k}.webp`))) delete ITEMS[k];
const itemOf = (s) => [...(/猫/.test(s) ? ['mug'] : []), 'matcha', 'rose', 'milk', ...Object.keys(ITEMS)].find((k) => ITEMS[k]?.[1].test(s)) || null, MIN = 60e3;
class Door { // about every other day, one delivery in a long call: ordered quietly, and it comes a while later, in a pause
  constructor({ now = Date.now, rnd = Math.random, min = MIN, day = '' } = {}) { this.now = now; this.rnd = rnd; this.min = min; this.day = day; this.reset(); }
  reset() { this.what = null; this.due = 0; this.first = this.now() + (9 + this.rnd() * 25) * this.min; } // a new call
  order(luck = .5) { const d = new Date(this.now()), k = d.toDateString(), h = d.getHours(); if (this.what || this.day === k || this.now() < this.first || (this.min === MIN && (h < 12 || h >= 21))) return null; const can = this.any || ['boba', 'bear'].filter((x) => ITEMS[x]); if (!can.length) return null; this.day = k; if (this.rnd() > luck) return null; this.what = can[Math.floor(this.rnd() * can.length)]; this.due = this.now() + (12 + this.rnd() * 8) * this.min; return this.what; }
  here() { return !!this.what && this.now() >= this.due; }
}
class Bits {
  constructor({ now = Date.now, rnd = Math.random } = {}) { this.now = now; this.rnd = rnd; this.start = now(); this.last = 0; this.held = null; this.until = 0; this.used = new Map(); }
  begin() { this.start = this.now(); } // a new call
  take(id, mins = 6) { this.held = id; this.until = this.now() + mins * MIN; this.used.set(id, this.now()); return id; }
  drop() { const x = this.held; this.held = null; return x; }
  over() { return !!this.held && this.now() > this.until; }
  own() { // now and then, by herself: not at the start of a call, 35 minutes apart, the same thing once in four hours
    const t = this.now(), d = new Date(t); if (this.held || t - this.start < 12 * MIN || (this.last && t - this.last < 60 * MIN)) return null; const l = Object.keys(ITEMS).filter((k) => ITEMS[k][2]?.(d.getHours(), d.getMonth() + 1) && t - (this.used.get(k) || -1e12) > 240 * MIN); if (!l.length) return null; this.last = t; return this.take(l[Math.floor(this.rnd() * l.length)]);
  }
  mention(s) { const k = itemOf(s || ''); if (!k || !ITEMS[k][2] || this.held === k || (this.held && this.now() - this.used.get(this.held) < 90e3) || this.now() - (this.said || -1e12) < 8 * MIN || this.now() - (this.used.get(k) || -1e12) < 20 * MIN) return null; this.said = this.now(); return this.take(k, 5); } // it came up: out it comes, without a word
}
module.exports = { Bits, Door, ITEMS, itemOf };
