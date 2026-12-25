'use strict';
// Words, meanings and pitch out of a dictionary of your own, if there is one (data/dict.db). Without it the AI explains words. A look-up takes under a millisecond and never leaves the PC.
const fs = require('fs'),
  path = require('path'),
  FILE = path.join(__dirname, '../data/dict.db');
process.removeAllListeners('warning');
process.on('warning', (w) => {
  if (!/SQLite/.test(w.message)) console.warn(w.message);
});
const hira = (s) => String(s).replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96)),
  kata = (s) => String(s).replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96)),
  KANJI = /[一-龯々]/;
// 陥っちゃって → 陥る. Each rule: what stands at the end, what the dictionary form has there.
const ROW = {
    う: 'わいうえお',
    く: 'かきくけこ',
    ぐ: 'がぎぐげご',
    す: 'さしすせそ',
    つ: 'たちつてと',
    ぬ: 'なにぬねの',
    ぶ: 'ばびぶべぼ',
    む: 'まみむめも',
    る: 'らりるれろ',
  },
  TE = { って: ['う', 'つ', 'る'], いて: ['く'], いで: ['ぐ'], して: ['す'], んで: ['む', 'ぶ', 'ぬ'] };
const RULES = [];
for (const [u, r] of Object.entries(ROW))
  for (const [i, ends] of [
    [
      0,
      [
        'ない',
        'なかった',
        'なくて',
        'なきゃ',
        'なければ',
        'れる',
        'れた',
        'れて',
        'せる',
        'せた',
        'せて',
        'ず',
        'ずに',
        'ん',
        'へん',
        'へんかった',
        'んかった',
      ],
    ],
    [
      1,
      [
        'ます',
        'ました',
        'ません',
        'ませんでした',
        'たい',
        'たかった',
        'たくて',
        'たく',
        'そう',
        'ながら',
        'すぎる',
        'すぎた',
        'すぎて',
        'やすい',
        'にくい',
        'なさい',
        'つつ',
        '',
      ],
    ],
    [3, ['ば', 'る', 'た', 'て', 'ない', 'なかった', 'ます', '']],
    [4, ['う']],
  ])
    for (const e of ends) RULES.push([r[i] + e, u]);
for (const [t, us] of Object.entries(TE))
  for (const u of us) {
    const p = t.slice(0, -1),
      v = t.at(-1),
      d = v === 'で' ? 'だ' : 'た',
      D = v === 'で' ? 'じ' : 'ち';
    for (const e of [
      v,
      d,
      d + 'ら',
      d + 'り',
      v + 'る',
      v + 'た',
      v + 'て',
      v + 'いる',
      v + 'いた',
      v + 'いて',
      v + 'ます',
      v + 'しまう',
      v + 'しまった',
      D + 'ゃう',
      D + 'ゃった',
      D + 'ゃって',
      v + 'おく',
      v + 'おいて',
      v + 'ない',
      v + 'いない',
      v + 'へん',
      v + 'はる',
      v + 'くる',
      v + 'きた',
      v + 'いく',
      v + 'いった',
      v + 'みる',
      v + 'みて',
    ])
      RULES.push([p + e, u]);
  }
for (const e of [
  'ない',
  'なかった',
  'なくて',
  'なきゃ',
  'なければ',
  'られる',
  'られた',
  'られて',
  'られない',
  'させる',
  'させた',
  'ます',
  'ました',
  'ません',
  'たい',
  'たかった',
  'たくて',
  'そう',
  'ながら',
  'すぎる',
  'すぎた',
  'て',
  'た',
  'たら',
  'たり',
  'てる',
  'てた',
  'てて',
  'ている',
  'ていた',
  'てしまう',
  'てしまった',
  'ちゃう',
  'ちゃった',
  'ちゃって',
  'てない',
  'ていない',
  'てくる',
  'てきた',
  'ていく',
  'ていった',
  'れば',
  'よう',
  'ろ',
  'へん',
  'ず',
  'ずに',
  'やすい',
  'にくい',
  '',
])
  RULES.push([e, 'る']);
for (const e of [
  'く',
  'くて',
  'くない',
  'くなかった',
  'かった',
  'かったら',
  'ければ',
  'さ',
  'そう',
  'すぎる',
  'すぎて',
  'くなる',
  'くなった',
  'くなって',
  'げ',
])
  RULES.push([e, 'い']);
for (const e of [
  'した',
  'して',
  'してる',
  'してた',
  'している',
  'していた',
  'します',
  'しました',
  'しない',
  'しなかった',
  'しよう',
  'すれば',
  'される',
  'された',
  'させる',
  'しちゃう',
  'しちゃった',
  'する',
])
  RULES.push([e, ''], [e, 'する']);
RULES.sort((a, b) => b[0].length - a[0].length);
const forms = (w) => {
  const o = [w];
  for (const [e, d] of RULES)
    if (w.length > e.length && w.endsWith(e) && (e || KANJI.test(w))) {
      const x = w.slice(0, w.length - e.length) + d;
      if (x.length > 1 || KANJI.test(x)) o.push(x);
    }
  return [...new Set(o)];
};
let db = null,
  Q = {};
const open = () => {
  if (db !== null) return db;
  try {
    if (!fs.existsSync(FILE)) return (db = false);
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(FILE, { readOnly: true });
    Q = {
      term: db.prepare('select * from w where term=?'),
      read: db.prepare('select * from w where read=?'),
      has: db.prepare('select 1 from w where term=? limit 1'),
      rank: db.prepare('select min(rank) r from f where term=? and read=?'),
      rank1: db.prepare('select read, rank from f where term=? order by rank limit 1'),
      pos: db.prepare('select pos from p where term=? and read=? limit 1'),
      pos1: db.prepare('select pos from p where term=? limit 1'),
    };
  } catch {
    db = false;
  }
  return db;
};
const ORDER = 'smkeg',
  cache = new Map();
function rank(w, r) {
  if (!open()) return 1e6;
  const x = r ? (Q.rank.get(w, hira(r))?.r ?? Q.rank.get(w, r)?.r) : Q.rank1.get(w)?.rank;
  return x ?? 1e6;
}
function entry(term) {
  // everything known about one dictionary form
  if (!open()) return null;
  if (cache.has(term)) return cache.get(term);
  let l = Q.term.all(term);
  if (!l.length && !KANJI.test(term)) l = Q.read.all(hira(term)).concat(Q.read.all(kata(term)));
  let o = null;
  if (l.length) {
    const by = new Map();
    for (const x of l) {
      const k = x.term + '\t' + hira(x.read);
      (by.get(k) || by.set(k, []).get(k)).push(x);
    }
    const [k, v] = [...by]
        .map(([k, v]) => {
          const [t, r] = k.split('\t');
          return [k, v, (t === term ? 0 : 3e4) + Math.min(rank(t, r), 2e5) - v.length * 400];
        })
        .sort((a, b) => a[2] - b[2])[0],
      [t, read] = k.split('\t');
    v.sort((a, b) => ORDER.indexOf(a.src) - ORDER.indexOf(b.src) || b.rank - a.rank);
    const real = (d) => !/^(?:派生|書き方|注意|活用|語源|読み分け|表現|使い方|可能)/.test(d) && d.length > 1,
      ja = v
        .filter((x) => 'smk'.includes(x.src))
        .map((x) => ({
          src: x.src,
          l: x.def
            .split('\u0001')
            .map((d) =>
              d
                .replace(/^［[^］]*］|^〔[^〕]*〕/g, '')
                .replace(/活用▶.*$/, '')
                .trim(),
            )
            .filter(real),
        }))
        .filter((x) => x.l.length),
      en = v.find((x) => x.src === 'e' && x.rank >= 0),
      g = v.find((x) => x.src === 'g'),
      ex = v
        .flatMap((x) => (x.src === 'e' ? [] : x.ex.split('\u0001')))
        .concat(en ? en.ex.split('\u0001') : [])
        .filter(Boolean)
        .map((s) =>
          s
            .replace(/^「|」$/g, '')
            .replace(/\([ぁ-ん]+\)/g, '')
            .replace(/〜/g, t),
        )
        .filter((s) => s.length < 40);
    o = {
      term: t,
      read: kata(term) === term && !KANJI.test(t) ? t : read,
      ja: ja[0]?.l || [],
      all: ja,
      en: en ? en.def.split('\u0001').map((s) => s.split('; ').slice(0, 3).join(', ')) : [],
      grammar: g ? g.def : '',
      ex,
      rank: rank(t, read),
      pos: Q.pos.get(t, read)?.pos ?? Q.pos1.get(t)?.pos ?? null,
    };
  }
  if (cache.size > 3000) cache.clear();
  cache.set(term, o);
  return o;
}
function look(word) {
  // the word as the user said or saw it → its entry
  const w = String(word)
    .normalize('NFKC')
    .replace(/^[「『"'\s]+|[」』"'\s。、？！]+$/g, '');
  if (!w || w.length > 24) return null;
  const l = forms(w)
    .map(entry)
    .filter((e) => e && (e.ja.length || e.en.length || e.grammar));
  if (!l.length) return null;
  return l[0].term === w || l[0].read === hira(w) ? l[0] : l.sort((a, b) => a.rank - b.rank)[0];
}
// Cuts a sentence into words, the longest one the dictionary knows first.
function split(text) {
  const s = String(text),
    out = [];
  if (!open()) return out;
  let i = 0;
  while (i < s.length) {
    if (!/[ぁ-んァ-ヶー一-龯々A-Za-z0-9]/.test(s[i])) {
      i++;
      continue;
    }
    let hit = null;
    const top = Math.min(s.length - i, 12);
    for (let n = top; n > 0 && !hit; n--) {
      const w = s.slice(i, i + n);
      if (/[、。！？\s]/.test(w)) continue;
      if (n === 1 && !KANJI.test(w)) break;
      for (const f of n > 1 ? forms(w) : [w])
        if ((KANJI.test(f) || (f.length > 2 && f !== 'する')) && Q.has.get(f)) {
          hit = { w, f, at: i, n };
          break;
        }
    }
    if (hit && KANJI.test(s[i])) {
      out.push(hit);
      i += hit.n;
    } else if (hit && hit.n > 2 && /[ァ-ヶ]/.test(s[i])) {
      const run = s.slice(i).match(/^[ァ-ヶー]+/)[0];
      out.push({ w: run, f: Q.has.get(run) ? run : hit.f, at: i, n: run.length });
      i += run.length;
    } else if (hit && hit.n > 3) {
      out.push(hit);
      i += hit.n;
    } else i++;
  }
  return out;
}
const PLAIN =
  /^(?:する|いる|ある|なる|言う|思う|行く|来る|見る|人|時|事|物|方|前|後|今|日|中|上|下|何|私|僕|俺|自分|本当|ちょっと|みたい|だから|でも|それ|これ|そう|もう|から|ので|けど)$/;
const VERB = { い: 'う', き: 'く', ぎ: 'ぐ', し: 'す', ち: 'つ', に: 'ぬ', び: 'ぶ', み: 'む', り: 'る' };
function worth(e) {
  // how much a word is worth learning: rare counts, but 眠り is no harder than 眠る, and a word missing from the list is only a guess
  let k =
    e.rank >= 1e6
      ? (/[はもにとで]$/.test(e.term) && KANJI.test(e.term)) || /^[ァ-ヶー]+$/.test(e.term)
        ? 0
        : e.ja.length
          ? 9000
          : 0
      : Math.min(e.rank, 6e4);
  const t = e.term,
    v = VERB[t.at(-1)];
  if (v && KANJI.test(t.at(-2) || ''))
    for (const x of [t.slice(0, -1) + v, t.slice(0, -1) + 'る']) {
      const y = entry(x);
      if (y && y.rank < k) k = y.rank;
    }
  return /[うくぐすつぬぶむる]$/.test(t) && KANJI.test(t) ? k * 1.7 : k;
}
function hard(text, known = () => false) {
  // the words worth learning in a sentence, rarest first
  const seen = new Set(),
    o = [];
  for (const x of split(text)) {
    if (seen.has(x.f) || PLAIN.test(x.f) || (x.f.length < 2 && !KANJI.test(x.f))) continue;
    seen.add(x.f);
    const e = entry(x.f);
    if (!e || (!e.ja.length && !e.en.length) || known(e.term)) continue;
    const k = worth(e);
    if (k < 1300) continue;
    o.push({ ...x, e, k });
  }
  return o.sort((a, b) => b.k - a.k);
}
const reading = (text) => {
  let o = '',
    i = 0;
  const s = String(text);
  for (const x of split(s)) {
    o += s.slice(i, x.at);
    const e = entry(x.f);
    let r = x.w;
    if (e && KANJI.test(x.w)) {
      let k = 0;
      while (k < x.w.length && k < x.f.length && x.w[k] === x.f[k]) k++;
      const tail = x.f.slice(k),
        back = tail && e.read.endsWith(hira(tail)) ? e.read.slice(0, e.read.length - tail.length) : e.read;
      r = back + (x.w === x.f ? tail : x.w.slice(k));
    }
    o += r;
    i = x.at + x.n;
  }
  return hira(o + s.slice(i));
};
// What she says out loud: one meaning, two when they differ, and an example.
const strip = (d) =>
  d
    .replace(/[（(〔［][^）)〕］]*[）)〕］]/g, '')
    .replace(/｟[^｠]*｠/g, '')
    .replace(/^(?:一|二|三)?(?:名詞?|副詞?|動詞?|形容?詞?|連体|助動?|接続?詞?|感)\s+/, '')
    .replace(/[①-⑳❶-❿⑴-⒇]/g, '')
    .replace(/＝/g, '、')
    .replace(/\s*対 .*$/, '')
    .replace(/^[ァ-ヶー]+ /, '')
    .replace(/^…/, '')
    .replace(/([^で])である。?$/, '$1')
    .trim();
function say(e, more = false) {
  const l = (more ? e.all.at(-1)?.l || e.ja : e.ja).map(strip).filter((d) => d.length > 1);
  if (!l.length) return e.en.length ? { say: `「${e.term}」は、英語だと「${e.en[0]}」。`, en: true } : null;
  const cut = (s, n) =>
    s.length <= n
      ? s
      : s
          .slice(0, n)
          .replace(/[^。、]*$/, '')
          .replace(/[、。]$/, '') || s.slice(0, n);
  const a = cut(l[0], 60),
    b = l[1] && a.length + l[1].length < 58 ? l[1] : '',
    x = e.ex
      .map(strip)
      .find((s) => s.length > 3 && s.length < 24 && (s.includes(e.term.slice(0, Math.max(1, e.term.length - 1))) || s.includes(e.read.slice(0, -1))));
  return {
    say: `「${e.term}」は、${a.replace(/。$/, '')}${b ? `。それか、${b.replace(/。$/, '')}` : ''}${/(?:こと|さま|ようす|もの|人|所|時|気持ち|気分)$/.test(b || a) ? '' : 'ってこと'}。${x ? `「${x}」とか。` : ''}`,
    voice: null,
  };
}
module.exports = { look, entry, split, hard, reading, say, rank, forms, hira, kata, has: (w) => !!open() && !!Q.has.get(w), on: () => !!open() };
