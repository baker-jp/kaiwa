'use strict';
// 今のなし: a picture of how things are before an order and just after it. Whatever differs is what the order changed, and that is put back.
// Works for every order without knowing about it. What it cannot see (words typed, a page left) stays with Claude.
const LIFE = 5 * 60e3, PHRASE = /^(?:(?:ごめん|あ|あー|待って|ちょっと待って|違う|ちがう|いや|やっぱり?|やっぱ)、?)*(?:(?:今|さっき)(?:の|やったの|したの)?(?:は|を|、)?(?:全部|やっぱり?|やっぱ)?(?:なし(?:で|にして)?|取り消(?:して|し)|キャンセル(?:して)?|元に戻して|戻して)|(?:全部)?(?:元に戻して|取り消して)|なかったことにして|undo(?: that| it)?|take that back)(?:くれる|ください|ね|よ)?$/i;
const STATE = /^(?:place|swap|media|music|appvol|volume|mute|bg|power|timer|untimer|alarm|list|listadd|listcut|listclear|pomo|unpomo)$/, COVERS = new RegExp(STATE.source.slice(0, -2) + '|play|album|song|playlist|note|status|dstatus|button|push|pushwhich|tile|open|web|tube|search|fill)$'), READS = /^(?:pet|petdo|takeback|time|date|left|listread|noteread|look|lookup|find|weather|clip|said|saidword|words|lyrics|playing|news|hang|stat|desk|tr|define|opinion|about|compare|source|count|countleft|liked|like|hint|spot|page|subs|other|more|show|dice|coin|janken|pun|riddle|goto)$/;
const kind = (l) => (l = l.filter((k) => !READS.test(k)), !l.length ? 'none' : l.every((k) => COVERS.test(k)) ? 'all' : 'part'); // part: something in it cannot be put back from here, so Claude undoes it with ordinary orders
class Undo {
  // see() → Promise of a flat { key: value }; put(key, value, now) → Promise
  constructor({ see, put, now = Date.now, wait = 1500 }) { this.see = see; this.put = put; this.now = now; this.wait = wait; this.l = []; }
  mark(text, part = false, kinds = []) { // call right before the orders of one sentence; the returned function is called when they are done
    const e = { part, kinds, more: [], text, at: this.now(), before: null, diff: null }; e.before = Promise.resolve(this.see(true, kinds)).catch((x) => { console.error(x); return null; }); e.ready = new Promise((r) => { e.done = r; }); this.l = [...this.l, e].slice(-5); let once = false;
    const end = () => { if (once) return; once = true; e.at = this.now(); const t = setTimeout(async () => { const a = await e.before, b = await Promise.resolve(this.see(false, kinds)).catch(() => null); e.diff = a && b ? Object.keys({ ...a, ...b }).filter((k) => k in a && k in b && a[k] !== b[k]).map((k) => [k, a[k], b[k]]) : []; if (process.env.KAIWA_TRACE) console.log('changed', JSON.stringify(e.text), JSON.stringify(e.diff)?.slice(0, 300)); e.done(); }, this.wait); t.unref?.(); };
    e.end = end; return { end, ready: e.ready, before: e.before };
  }
  also(fn) { this.l.at(-1)?.more.push(fn); } // an order that knows its own way back: fn(seconds since then) → true when it worked
  external(fn) {
    this.l = [...this.l, { at: this.now(), kinds: [], more: [fn], diff: [], end() {}, external: true }].slice(-5);
  }
  last() { return Promise.race([this.l.at(-1)?.before, new Promise((r) => setTimeout(r, 400))]); }
  has() { const z = this.l.at(-1); return !!z && !z.part && !(z.diff && this.blank(z)) && this.l.some((e) => this.now() - e.at < LIFE && (!e.diff || e.diff.length || e.more.length)); }
  blank(e) { return !e.diff.length && !e.more.length && e.kinds.some((k) => !STATE.test(k) && !READS.test(k)); } // a button was pressed and nothing we can see has changed: not ours to undo, and the order before it stays
  async back() { // → how many things were put back; the latest sentence that changed something
    while (this.l.length) { const e = this.l.pop(); if (this.now() - e.at > LIFE) return 0; if (e.external) return await Promise.resolve().then(e.more[0]).catch(() => false) ? 1 : 0; e.end(); await e.ready; if (this.blank(e)) return 0; if (!e.diff.length && !e.more.length) continue; let n = 0; for (const f of [...e.more].reverse()) if (await Promise.resolve(f(Math.ceil((this.now() - e.at) / 1000) + 20)).catch(() => false)) n++; const now = await this.see(false, e.kinds); for (const [k, was, then] of e.diff.sort((a, b) => /^(?:song|url):/.test(b[0]) - /^(?:song|url):/.test(a[0]))) if (now[k] === then) { await this.put(k, was, then); n++; } if (n) return n; } return 0; // he changed it himself since: left alone
  }
}
module.exports = { kind, Undo, PHRASE };
