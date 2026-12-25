'use strict';
// Her memory. Every turn is kept on this PC for good and searched here, in a millisecond and for free.
// the AI only gets the few lines that fit what is being said, so a talk can go on for days without getting heavier.
const fs = require('fs'),
  path = require('path');
const SEG = new Intl.Segmenter('ja', { granularity: 'word' }),
  kana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const STOP = new Set(
  'する した して してる しない ある あった いる いた なる なった こと もの とき ところ これ それ あれ どれ ここ そこ あそこ この その あの どの さん くん ちゃん ない なかっ です ます でし まし だっ けど から ので でも だから それで そして もう まだ また すごい すごく ちょっと なんか ほんと 本当 全部 自分 相手 今日 昨日 明日 今 前 後 何 誰 私 僕 俺 時 人 方 中 日 年 月 言う 言っ 思う 思っ 行く 行っ 見る 見 来る 来 話 感じ 一番 好き 名前 最近 予定 始 言 思 見 行 来 the a is to and of it you that'
    .split(' ')
    .map(kana),
);
function words(s) {
  // the words worth searching for; 食べた and 食べる both become 食
  const out = [];
  for (const { segment: w, isWordLike } of SEG.segment(String(s).toLowerCase())) {
    if (!isWordLike) continue;
    const k = kana(w);
    if (STOP.has(k) || STOP.has(w)) continue;
    const h = w.match(/[一-龯々]+/g);
    if (h) {
      if (h.length > 1) out.push(h.join(''));
      for (const x of h)
        if (!STOP.has(x)) {
          out.push(x);
          if (x.length > 2) for (let i = 0; i + 2 <= x.length; i++) out.push(x.slice(i, i + 2));
        }
    } else if (k.length > 2 || /[ァ-ヶ]/.test(w) || /^[a-z0-9]{2,}$/.test(k)) out.push(k);
  }
  return out;
}
class Index {
  // plain word search: rare words count for more
  constructor() {
    this.docs = [];
    this.at = new Map();
    this.len = 0;
  }
  add(doc) {
    const c = new Map();
    for (const w of doc.w) c.set(w, (c.get(w) || 0) + 1);
    const i = (doc.i = this.docs.push(doc) - 1);
    doc.n = doc.w.length;
    this.len += doc.n;
    for (const [w, n] of c) {
      if (!this.at.has(w)) this.at.set(w, []);
      this.at.get(w).push([i, n]);
    }
    delete doc.w;
    return doc;
  }
  idf(w) {
    const n = this.at.get(w)?.length || 0;
    return n ? Math.log(1 + (Math.max(this.docs.length, 40) - n + 0.5) / (n + 0.5)) : 0;
  }
  find(q, sel) {
    const s = new Map(),
      many = this.docs.length > 3000 ? this.docs.length * 0.06 : 1e9;
    let u = [...new Set(q)].filter((w) => this.at.has(w));
    const rare = u.filter((w) => (this.at.get(w)?.length || 0) <= many);
    if (rare.length) u = rare;
    const avg = this.len / Math.max(1, this.docs.length) || 1;
    for (const w of u) {
      const f = this.idf(w);
      if (f)
        for (const [i, n] of this.at.get(w)) {
          const d = this.docs[i];
          if (d.gone || (sel && !sel(d))) continue;
          s.set(i, (s.get(i) || 0) + (f * (n * 2.2)) / (n + 1.2 * (0.4 + (0.6 * d.n) / avg)));
        }
    }
    return [...s].map(([i, x]) => ({ doc: this.docs[i], s: x * this.docs[i].worth })).sort((a, b) => b.s - a.s);
  }
}
const ASKING = /(覚えて|おぼえて|憶えて|忘れ|前に|この前|こないだ|いつだっけ|だっけ|たっけ|言ったっけ|話したっけ|って言った|知ってる)/;
// She remembers when, but only the way people do: a while back, around last month, a long time ago. Never a date.
const DAY = 864e5,
  daysTo = (d, now) => Math.round((Date.parse(now + 'T00:00') - Date.parse(String(d).slice(0, 10) + 'T00:00')) / DAY) || 0;
const ago = (d, now) => {
  const n = daysTo(d, now);
  return n <= 0
    ? 'さっき'
    : n === 1
      ? '昨日'
      : n < 7
        ? '何日か前'
        : n < 14
          ? 'ちょっと前'
          : n < 25
            ? '二、三週間前'
            : n < 50
              ? 'ひと月くらい前'
              : n < 140
                ? '何か月か前'
                : n < 250
                  ? '半年くらい前'
                  : n < 330
                    ? 'けっこう前'
                    : n < 520
                      ? '一年くらい前'
                      : n < 800
                        ? '二年くらい前'
                        : 'ずっと前';
};
const DATED = /(来月|来週|来年|今度|もうすぐ|今月|今週|今年|明日|明後日|予定|つもり|これから|今、|最近)/,
  MINE =
    /(?:私|うち|あたし)(?:は|も|の|が|、|って|的には|なら)[^。！？]{0,30}(?:好き|嫌い|苦手|派|だった|てた|行った|買った|してる|したい|欲しい|推し|得意|できない|食べない|育っ|生まれ|実家|バイト|昔)/;
const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s),
  day = (d) => d.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/');
const like = (v, w) => {
  let n = 0;
  for (const x of w) if (v.has(x)) n++;
  return n / Math.max(w.size, v.size, 1);
};
const swapped = (a, b) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j),
    y = b.slice(i, b.length - j);
  return x.length > 0 && y.length > 0 && /[一-龯ァ-ヶ0-9]/.test(x) && /[一-龯ァ-ヶ0-9]/.test(y);
}; // 妹が二人 → 妹が三人: something changed
const NUMS = /[0-9０-９〇一二三四五六七八九十百千万]+/g,
  counted = (a, b) => a !== b && a.replace(NUMS, '#') === b.replace(NUMS, '#'); // the same sentence with another number
class Mind {
  constructor(dir, today) {
    this.dir = dir;
    this.today = today;
    const read = (f, d) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      } catch {
        return d;
      }
    };
    this.facts = read('memory.json', []).map((x) => ({ n: 0, ...x }));
    this.diary = read('diary.json', []);
    this.self = read('self.json', []);
    this.talk = [];
    this.told = new Set();
    this.index = new Index();
    this.file = path.join(dir, 'talk.jsonl');
    try {
      for (const l of fs.readFileSync(this.file, 'utf8').split('\n'))
        if (l)
          try {
            this.talk.push(JSON.parse(l));
          } catch {
            /* a cut-off line */
          }
    } catch {
      const old = read('log.json', []);
      if (old.length) {
        this.talk = old;
        try {
          fs.writeFileSync(this.file, old.map((x) => JSON.stringify(x)).join('\n') + '\n');
        } catch {
          /* next time */
        }
      }
    }
    for (const f of this.facts) this.see('fact', f);
    for (const x of this.diary) this.see('diary', x);
    for (const x of this.self) this.see('self', x);
    const late = this.talk.slice(-4000),
      old = this.talk.slice(0, -4000);
    for (const x of late) this.see('talk', x);
    const more = () => {
      for (const x of old.splice(-400)) this.see('talk', x);
      if (old.length) this.lazy = setImmediate(more);
      else this.lazy = null;
    };
    if (old.length) this.lazy = setImmediate(more); // years of talk are read in while she is already there
  }
  save(f, x) {
    const p = path.join(this.dir, f);
    fs.writeFileSync(p + '.tmp', JSON.stringify(x, null, 1));
    fs.renameSync(p + '.tmp', p);
  }
  see(kind, x) {
    const w = kind === 'talk' ? words((x.me || '') + '。' + (x.ja || '')) : words(x.t + ' ' + (x.k || ''));
    if (w.length) x.doc = this.index.add({ kind, x, w, worth: { fact: 1.5, self: 1.3, diary: 1.2, talk: x.me ? 1 : 0.6 }[kind] });
    Object.defineProperty(x, 'doc', { enumerable: false, value: x.doc, writable: true, configurable: true });
    return x;
  }
  add(row) {
    this.talk.push(row);
    this.see('talk', row);
    this.own(row.ja);
    (this.open ||= new Map()).set(
      row,
      setTimeout(() => this.keep(row), 12e3),
    );
    return row;
  }
  keep(row) {
    if (!this.open?.has(row)) return;
    clearTimeout(this.open.get(row));
    this.open.delete(row);
    try {
      fs.appendFileSync(this.file, JSON.stringify(row) + '\n');
    } catch {
      /* disk busy */
    }
  } // written once the better way to say it has arrived
  flush() {
    for (const r of [...(this.open?.keys() || [])]) this.keep(r);
  }
  own(ja) {
    // what she says about herself has to stay true, so it is kept as well
    for (const s of String(ja || '').split(/(?<=[。！？!?])/))
      if (s.length > 5 && s.length < 60 && MINE.test(s) && !/[？?]$/.test(s) && !/(そっち|君|あなた)/.test(s)) {
        const t = s.trim(),
          w = new Set(words(t));
        if (w.size < 1 || this.self.some((x) => x.t === t || like(new Set(words(x.t)), w) >= 0.75)) continue;
        const x = this.see('self', { d: this.today(), t });
        this.self.push(x);
        this.told.add('self:' + t);
        if (this.self.length > 600) {
          const o = this.self.shift();
          if (o.doc) o.doc.gone = true;
        }
        this.save('self.json', this.self);
      }
  }
  learn(t, k = '') {
    // a new fact; the same thing said again replaces the old line
    t = t.trim();
    if (!t) return null;
    const w = new Set(words(t)),
      sc = this.facts.map((f) => [f, f.t === t ? 2 : counted(f.t, t) ? 1 : like(new Set(words(f.t)), w)]).sort((a, b) => b[1] - a[1])[0],
      same = sc && sc[1] >= 0.7 ? sc[0] : null;
    const now = this.today();
    if (same && same.t === t) {
      same.n++;
      same.l = now;
      this.save('memory.json', this.facts);
      return null;
    }
    let was = same?.was;
    if (same) {
      const v = new Set(words(same.t));
      if (
        [...v].some((x) => !w.has(x)) &&
        [...w].some((x) => !v.has(x)) &&
        (/[0-9０-９一二三四五六七八九十]/.test(t) || like(v, w) < 0.95) &&
        swapped(same.t, t)
      )
        was = same.t;
      this.forget(same.t, true);
    }
    const f = this.see('fact', {
      d: same ? same.d : now,
      ...(same ? { l: now } : {}),
      t,
      k: [k, same?.k].filter(Boolean).join(' ').trim().slice(0, 160),
      n: same ? same.n + 1 : 0,
      ...(was ? { was } : {}),
    });
    this.facts.push(f);
    this.save('memory.json', this.facts);
    return f;
  }
  note(t) {
    this.diary.push(this.see('diary', { d: this.today(), t }));
    this.save('diary.json', this.diary);
  }
  forget(t, quiet) {
    for (const l of [this.facts, this.diary]) for (const x of l) if (x.t === t && x.doc) x.doc.gone = true;
    this.facts = this.facts.filter((x) => x.t !== t);
    this.diary = this.diary.filter((x) => x.t !== t);
    if (!quiet) {
      this.save('memory.json', this.facts);
      this.save('diary.json', this.diary);
    }
  }
  // What fits the words the user just said. Nothing that the AI has already seen in this conversation.
  recall(text, { room = 70, max = 2 } = {}) {
    const ask = ASKING.test(text),
      q = words(text);
    if (!q.length) return [];
    const l = this.index.find(q),
      out = [];
    let left = ask ? 200 : room;
    if (ask) max = 4;
    for (const { doc, s } of l) {
      if (out.length >= max || s < (ask ? 2.6 : 4) || (out.length && s < l[0].s * (ask ? 0.4 : 0.6))) break;
      const key = doc.kind + ':' + (doc.x.t || doc.x.me + doc.x.ja);
      if (this.told.has(key)) continue;
      if (!ask && (doc.kind === 'talk' || this.common(q, doc))) continue;
      const t = this.line(doc);
      if (t.length > left && out.length) continue;
      left -= t.length;
      this.told.add(key);
      if (doc.kind === 'fact') doc.x.n++;
      out.push(t);
    }
    return out;
  }
  when(x) {
    const now = this.today(),
      a = ago(x.d, now);
    return x.l && daysTo(x.d, x.l) > 45 ? `${a}から何度か` : a;
  }
  common(q, doc) {
    // the shared words turn up in every other sentence, so they mean nothing
    const i = doc.i;
    return !q.some((w) => {
      const p = this.index.at.get(w);
      return p && p.some((x) => x[0] === i) && p.length <= Math.max(6, this.index.docs.length * 0.012);
    });
  }
  line({ kind, x }) {
    const a = this.when(x),
      dim = kind !== 'self' && daysTo(x.l || x.d, this.today()) > 200 && !(x.n > 2) ? '、うろ覚え' : '';
    return kind === 'talk'
      ? `${a}の会話${dim} ${x.me ? `相手「${short(x.me, 46)}」` : ''}${x.ja ? `私「${short(x.ja, x.me ? 34 : 46)}」` : ''}`
      : kind === 'self'
        ? `${a}にあなたが言ったこと「${short(x.t, 40)}」`
        : `${x.t}（${a}${dim}${x.was ? `。前は「${short(x.was, 24)}」と言っていた` : ''}）`;
  }
  // What a fresh conversation starts with: who the user is, the last few talks, and the last words exactly.
  opening(tail = 8) {
    this.told.clear();
    const tell = (kind, x) => this.told.add(kind + ':' + (x.t || x.me + x.ja));
    const f = [...this.facts]
        .map((x, i) => ({ x, i, s: Math.min(6, x.n) + (i / Math.max(1, this.facts.length)) * 5 }))
        .sort((a, b) => b.s - a.s)
        .slice(0, 12)
        .sort((a, b) => a.i - b.i)
        .map((o) => o.x),
      y = this.diary.slice(-3),
      t = this.talk.slice(-tail);
    for (const x of f) tell('fact', x);
    for (const x of y) tell('diary', x);
    for (const x of t) tell('talk', x);
    const now = this.today();
    return {
      facts: f.map((x) => x.t + (DATED.test(x.t) && daysTo(x.l || x.d, now) > 5 ? `（${ago(x.l || x.d, now)}に聞いた）` : '')),
      diary: y.map((x) => `${ago(x.d, now)}、${x.t}`),
      talk: t,
    };
  }
}
/* When is it cheaper to start over? Reading old context again costs a tenth; a new start costs its own words twice. */
class Meter {
  // again = what reading old words costs, next to new ones
  constructor(start = 640, again = 0.1) {
    this.start = start;
    this.again = again;
    this.reset();
  }
  reset(open = 0) {
    this.ctx = 0;
    this.paid = 0;
    this.turns = 0;
    this.open = open;
  }
  real(total) {
    if (!this.turns) this.base = total;
    else this.paid += (this.total - this.base) * this.again;
    this.total = total;
    this.turns++;
  } // the same with the numbers the AI reports
  turn(tokens) {
    this.paid += this.ctx * this.again;
    this.ctx += tokens - (this.turns ? 0 : this.open);
    this.turns++;
  } // only what grew since the start
  over(least = 8) {
    return this.turns >= least && this.paid > (this.start + this.open) * 2 * Meter.PATIENCE;
  }
}
Meter.PATIENCE = 1.5;
const tokens = (s) => {
  const l = (s.match(/[\x20-\x7e]/g) || []).length;
  return Math.ceil((s.length - l) * 1.03 + l * 0.3);
};
module.exports = { Mind, Meter, Index, words, tokens, day, ago };
