'use strict';
// What became of each thing he said: heard, decided, done, how long it took. Shown on the page and kept on this PC only, so that a mistake can be looked at again instead of guessed about.
const fs = require('fs'), path = require('path');
const NO = /^(?:いや|いえ|違う|ちがう|ちゃう|ちゃうちゃう|そうじゃ|そっちじゃ|それじゃな|じゃなくて|だから)/, cap = (s, n) => (s = String(s ?? '').replace(/\s+/g, ' ').trim(), s.length > n ? s.slice(0, n - 1) + '…' : s);
class Trail {
  constructor({ dir, tx = () => {}, max = 400, now = Date.now }) { this.file = path.join(dir, 'trail.jsonl'); this.marks = path.join(dir, 'wrong.jsonl'); this.tx = tx; this.now = now; this.max = max; this.list = []; this.cur = null; this.id = 0; this.seen = new WeakSet(); this.trim(); }
  trim() { try { const l = fs.readFileSync(this.file, 'utf8').trim().split('\n'); if (l.length > this.max * 1.5) fs.writeFileSync(this.file, l.slice(-this.max).join('\n') + '\n'); } catch { /* nothing kept yet */ } }
  /* he said something; a sentence that goes on after a pause is still the same one */
  start(text, { alt = '', sure = 0, end = 0, via = '', vp = null } = {}) {
    const n = this.now(), p = this.cur, more = p && !p.did.length && n - p.at < 15e3 && text !== p.heard && text.startsWith(p.heard.replace(/[。、！？]+$/, ''));
    if (p && !more) { if (NO.test(text) && n - p.at < 30e3 && p.did.length) { p.doubt = true; this.doubted = p; } this.keep(); }
    this.cur = { id: more ? p.id : ++this.id, at: n, end: end || n, heard: text, ...(alt && { alt }), sure: +(+sure || 0).toFixed(2), via, ...(vp != null && { vp: +vp.toFixed(2) }), by: '', orders: [], did: [], say: '' }; if (!more) { this.list.push(this.cur); this.list = this.list.slice(-30); } else this.list[this.list.length - 1] = this.cur; this.show(); return this.cur;
  }
  by(who, what) { const c = this.cur; if (!c) return; if (!/^(?:other|guest)$/.test(c.by)) c.by = who; if (what) c.orders.push(typeof what === 'string' ? what : JSON.stringify(what).slice(0, 300)); this.show(); }
  asked(msg) { if (this.cur) this.cur.msg = String(msg).slice(-1500); } // exactly what Claude was told, to try it again later
  order(x) { if (this.cur) this.cur.orders.push(String(x).slice(0, 300)); }
  did(x, ok) { const c = this.cur; if (!c || this.now() - c.at > 60e3) return; c.did.push({ x: cap(x, 60), ok: !!ok, ms: this.now() - c.end }); this.show(); }
  proof(row, x, r) { const d = row?.did.findLast((y) => y.x === cap(x, 60)); if (!d || r.ok == null) return; d.seen = r.ok; if (r.again) d.again = true; if (!r.ok) d.ok = false; if (row === this.cur) this.show(); } // she looked: is it really so?
  time(k, ms) { const c = this.cur; if (!c || c[k] != null || ms < 0 || ms > 60e3) return; c[k] = ms; this.show(); }
  say(ja) { if (this.cur) { this.cur.say = cap(ja, 200); this.show(); } }
  view(c) { return { id: c.id, heard: cap(c.heard, 60), by: c.by, did: c.did, sound: c.sound ?? null, wrong: !!c.wrong }; }
  show() { if (!this.cur) return; this.tx({ t: 'trail', r: this.view(this.cur) }); clearTimeout(this.quiet); this.quiet = setTimeout(() => this.keep(), 20e3); this.quiet.unref?.(); } // written down once nothing more happens
  all() { return this.list.map((c) => this.view(c)); }
  keep() { const c = this.cur; if (!c || this.seen.has(c)) return; this.seen.add(c); try { fs.appendFileSync(this.file, JSON.stringify(c) + '\n'); } catch { /* only a record */ } }
  /* he pressed "that was wrong": only these are ever looked at by someone else, and only when he says so */
  wrong(id) { const c = this.list.find((x) => x.id === id); if (!c) return null; c.wrong = !c.wrong; let l = []; try { l = fs.readFileSync(this.marks, 'utf8').trim().split('\n').filter(Boolean).map((x) => JSON.parse(x)); } catch { /* the first one */ } l = l.filter((x) => x.at !== c.at); if (c.wrong) { const i = this.list.indexOf(c), next = this.list[i + 1]; l.push({ ...c, before: this.list.slice(Math.max(0, i - 2), i).map((x) => ({ heard: x.heard, did: x.did.map((d) => d.x) })), ...(next && { after: next.heard }) }); } fs.writeFileSync(this.marks, l.map((x) => JSON.stringify(x)).join('\n') + (l.length ? '\n' : '')); this.tx({ t: 'trail', r: this.view(c) }); return c.wrong; }
}
module.exports = { Trail };
