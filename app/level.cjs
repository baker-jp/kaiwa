'use strict';
// What he has not got yet: words he asked about or keeps missing, sentences he said a little off. They come back only when the talk is about just that, in her own words. After a call: a small sheet with them. And, if he likes, a little push to learn. A friend, never a coach.
const D = require('./dict.cjs'), { Index, words } = require('./mind.cjs'), DAY = 864e5, flat = (s) => String(s || '').normalize('NFKC').replace(/[\s、。！？!?…〜~ー「」『』♪]/g, '');
const EVERY = /^(?:今日|明日|昨日|今|時間|人|物|事|話|言葉|意味|気|手|目|前|後|中|時|方|所|自分|本当|感じ|相手|状態|様子|場合|一つ|一番|全部|何か|誰か|どこか|使|思|言|見|行|来|出|入|食|好|良|悪|多|少|大|小|高|低|長|新|古|早)$/;
const topic = (s) => { const t = String(s).toLowerCase(); return [...new Set(words(t))].filter((x) => !EVERY.test(x) && (!/^[ぁ-んー]+$/.test(x) || !t.includes(x))); }; // what a sentence is about: kanji and katakana words only
function far(a, b) { // how different two sentences are, 0 to 1
  a = flat(a); b = flat(b); const m = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = m[0]; m[0] = i; for (let j = 1; j <= b.length; j++) { const t = m[j]; m[j] = Math.min(m[j] + 1, m[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return m[b.length] / Math.max(a.length, b.length, 1);
}
class Level {
  constructor({ load, save, book, weak, now = Date.now }) { Object.assign(this, { load, save, book, weak, now }); this.slips = load('slips.json', []); this.back = load('level.json', {}); this.last = 0; }
  slip(me, re) { // his sentence and how it is really said
    const d = far(me, re); if (flat(me).length < 6 || d < 0.12 || d > 0.75) return; const old = this.slips.find((x) => far(x.re, re) < 0.2); if (old) { old.n++; old.at = this.now(); } else this.slips.push({ me: String(me).slice(0, 90), re: String(re).slice(0, 90), at: this.now(), n: 1 }); this.slips = this.slips.slice(-240); this.save('slips.json', this.slips);
  }
  /* everything that could come back, findable by what it is about */
  gather() {
    const book = this.book() || [], weak = this.weak() || [], key = `${book.length}/${weak.length}/${weak[0]?.word}/${this.slips.length}`; if (key === this.key) return this.index; this.key = key; const ix = this.index = new Index(), put = (o, s) => { const w = topic(s); o.set = new Set(w); if (w.length) ix.add({ kind: o.kind, x: o, w, worth: 1 }); }, seen = new Set();
    for (const x of weak) if (x.word && x.word.length < 12 && !seen.has(x.word) && !/^[ぁ-ん]{1,3}$/.test(x.word)) { seen.add(x.word); put({ kind: 'word', w: x.word }, `${x.word} ${x.line || ''} ${x.mean || ''}`); }
    for (const x of book) if (!seen.has(x.w) && this.now() - x.at > 20 * 60e3 && this.now() - x.at < 150 * DAY && D.rank(x.w) < 40000) { seen.add(x.w); const e = D.look(x.w); put({ kind: 'word', w: x.w }, `${x.w} ${x.sent || ''} ${(e?.ja || []).slice(0, 2).join(' ').slice(0, 120)}`); }
    for (const x of this.slips) if (this.now() - x.at > 30 * 60e3) put({ kind: 'slip', w: x.re, me: x.me }, `${x.me} ${x.re}`); return ix;
  }
  fit(text) { // → '' or one thing for Claude, for the sentence he has just said
    if (this.now() - this.last < 5 * 60e3) return ''; const q = topic(text); if (!q.length) return ''; const said = flat(text); for (const { doc } of this.gather().find(q).slice(0, 6)) { const o = doc.x, id = o.kind + o.w; if (q.reduce((n, x) => n + (o.set.has(x) ? (x.length > 1 ? 1 : 0.5) : 0), 0) < 1.5 || this.now() - (this.back[id] || 0) < 3 * DAY || (o.kind === 'word' && said.includes(flat(o.w)))) continue;
      this.last = this.back[id] = this.now(); for (const [k, v] of Object.entries(this.back)) if (this.now() - v > 30 * DAY) delete this.back[k]; this.save('level.json', this.back); return o.kind === 'word' ? `相手がまだ覚えきれていない言葉「${o.w}」が、今の話に合いそう。自然に入る時だけ、説明しないで自分のせりふの中で使う。合わなければ使わない。このことは言わない` : `前に相手は「${o.me}」と言った。自然な言い方は「${o.w}」。今の話に合うなら、その言い方を自分のせりふの中でそっと使う。直さない、このことは言わない`; } return '';
  }
  /* the sheet after a call */
  sheet(rows, from, known) {
    const has = (w) => !!known?.has(w), asked = (this.book() || []).filter((x) => x.at >= from).slice(-8).map((x) => ({ w: x.w, r: x.r || D.look(x.w)?.read || '', sent: x.sent || '', asked: true, have: has(x.w) || !!x.done })), seen = new Set(asked.map((x) => x.w)), l = [];
    for (const r of rows) for (const s of String(r.ja || '').split(/(?<=[。！？!?])/)) for (const x of D.hard(s, has)) if (!seen.has(x.e.term) && x.e.ja.length && x.k >= (known?.size > 500 ? 1300 : 2500) && x.k < 22000 && /[一-龯]/.test(x.e.term)) { seen.add(x.e.term); l.push({ w: x.e.term, r: x.e.read, sent: s.trim(), k: x.k }); }
    const mean = (w) => { const e = D.look(w), t = (e?.ja[0] || e?.en?.[0] || '').replace(/[（(〔［][^）)〕］]*[）)〕］]/g, '').replace(/[①-⑳]/g, '').trim(); return t.length > 60 ? t.slice(0, 58) + '…' : t; }, list = [...asked, ...l.sort((a, b) => a.k - b.k).slice(0, Math.max(0, 5 - asked.length))].map(({ k, ...x }) => ({ ...x, m: mean(x.w) }));
    const ways = rows.filter((r) => r.me && r.re && flat(r.me).length > 5).map((r) => ({ me: r.me, re: r.re, d: far(r.me, r.re) })).filter((x) => x.d > 0.15 && x.d < 0.7).sort((a, b) => b.d * Math.min(30, flat(b.me).length) - a.d * Math.min(30, flat(a.me).length)).slice(0, 4).map(({ d, ...x }) => x); return list.length || ways.length ? { words: list, ways } : null;
  }
}
/* A little push, only with the switch on: she wants to hear what a word means in his own words, and asks once in the evening about cards still waiting */
class Push {
  constructor({ anki, now = Date.now }) { Object.assign(this, { anki, now }); this.at = 0; this.n = 0; this.day = ''; this.open = null; }
  explain() { // the card he has just answered; never the one he is looking at
    const a = this.anki, c = a.last; if (!a.busy() || !c || c.id === this.id || !c.word || c.word.length > 10 || /\s/.test(c.word) || !(c.def || c.mean)) return null; if (this.now() - this.at < 9 * 60e3 || a.n - this.n < 12 || a.n - a.n0 < 8) return null; this.at = this.now(); this.n = a.n; this.id = c.id; this.open = { w: c.word, r: c.read, mean: (c.def || c.mean).slice(0, 160), at: this.now() }; return this.open;
  }
  told(text) { // what he says next is his own explanation
    const o = this.open; if (!o) return ''; this.open = null; if (this.now() - o.at > 50e3 || flat(text).length < 3) return ''; return `〔あなたは「${o.w}」を自分の言葉で言うとどんな意味か、相手に聞いた。カードの意味：${o.mean}。相手の説明に、友だちとして短く反応する。合っていれば乗っかる。ずれていたら、軽くつっこんで、自分ならこう言うと一言だけ。知らないと言われたら、身近な例を一つ。採点しない、ほめすぎない、先生にならない〕`;
  }
  async evening(h, key) { // once a day, when nothing has been done yet
    if (key === this.day || h < 17 || !this.anki.up || this.anki.busy()) return 0; this.day = key; const n = await this.anki.ask('getNumCardsReviewedToday').catch(() => null); if (n !== 0) return 0; const d = await this.anki.ask('getDeckStats', { decks: await this.anki.ask('deckNames') || [] }).catch(() => null), l = Object.values(d || {}).map((x) => x.review_count + x.learn_count); return Math.max(0, ...l);
  }
}
module.exports = { Level, Push, far };
