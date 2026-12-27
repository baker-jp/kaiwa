'use strict';
// How a word sounds, for a learner's mouth: せかい, せーかい and せっかい are all close to せいかい, きかい is not.
// Used where only a few words make sense (an open Anki card), so a slip in the length of a vowel does not cost him the card.
const DICT = require('./dict.cjs');
const hira = (s) => String(s).normalize('NFKC').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const V = {}; for (const [v, l] of [['a', 'あかさたなはまやらわがざだばぱぁゃ'], ['i', 'いきしちにひみりぎじぢびぴぃ'], ['u', 'うくすつぬふむゆるぐずづぶぷぅゅ'], ['e', 'えけせてねへめれげぜでべぺぇ'], ['o', 'おこそとのほもよろをごぞどぼぽぉょ']]) for (const c of l) V[c] = v;
const LONG = { a: 'あ', i: 'い', u: 'う', e: 'えい', o: 'おう' };
// Without the length of vowels and without small っ: what is left when the rhythm is off.
function bone(kana) { let o = ''; for (const c of hira(kana).replace(/じ[ゅょ]/g, 'ず').replace(/しゅ/g, 'す').replace(/ちゅ/g, 'つ')) { if (c === 'ー' || c === 'っ' || !/[ぁ-ゖ]/.test(c)) continue; const p = V[o.at(-1)]; if (p && LONG[p].includes(c)) continue; o += c; } return o; }
const PAIR = [['が', 'か'], ['ぎ', 'き'], ['ぐ', 'く'], ['げ', 'け'], ['ご', 'こ'], ['ざ', 'さ'], ['じ', 'し'], ['ず', 'す'], ['ぜ', 'せ'], ['ぞ', 'そ'], ['だ', 'た'], ['で', 'て'], ['ど', 'と'], ['ば', 'は'], ['び', 'ひ'], ['ぶ', 'ふ'], ['べ', 'へ'], ['ぼ', 'ほ'], ['ず', 'つ'], ['ず', 'じ'], ['し', 'す'], ['ち', 'つ'], ['え', 'い'], ['ら', 'だ'], ['ん', 'む']], NEAR = new Set(PAIR.flatMap(([a, b]) => [a + b, b + a]));
function apart(a, b, more = null) { // 0 = the same; a neighbouring sound counts half
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { const x = a[i - 1], y = b[j - 1], small = (c) => (/[ぁぃぅぇぉゃゅょん]/.test(c) ? 0.6 : 1); d[i][j] = Math.min(d[i - 1][j] + small(x), d[i][j - 1] + small(y), d[i - 1][j - 1] + (x === y ? 0 : NEAR.has(x + y) ? 0.5 : more?.has(x + y) ? 0.6 : 1)); } return d[a.length][b.length];
}
function readings(text) { // 世界 → せかい, 個体 → こたい; kana stays kana
  const t = String(text).normalize('NFKC').replace(/[\s。、．，,.!！?？~〜…「」]/g, ''); if (!t || t.length > 10) return []; if (/^[ぁ-んァ-ヶー]+$/.test(t)) return [hira(t)]; let out = '', i = 0;
  while (i < t.length) { if (/[ぁ-んァ-ヶー]/.test(t[i])) { out += hira(t[i++]); continue; } let hit = 0; for (let n = Math.min(8, t.length - i); n > 0 && !hit; n--) { const w = t.slice(i, i + n), e = DICT.entry(w); if (e?.read && (e.term === w)) { out += hira(e.read); hit = n; } else if (/[一-龯]/.test(w)) { const v = DICT.entry(w + 'る'); if (v?.read && v.term === w + 'る') { out += hira(v.read).slice(0, -1); hit = n; } } } if (!hit) return []; i += hit; } return [out];
}
// Which of these words did he mean? words: [[kana, value]]. Only a clear winner counts.
function closest(text, words, limit = 0.17) {
  let best = null, next = 9; for (const r of readings(text)) { const a = bone(r); if (a.length < 2) continue; for (const [k, v] of words) { const b = bone(k), n = apart(a, b), s = n / Math.max(a.length, b.length); if (!best || s < best.s) { if (best && best.v !== v) next = best.s; best = { v, k, s, heard: r }; } else if (v !== best.v) next = Math.min(next, s); } } return best && best.s <= limit && next - best.s > 0.12 ? best : null;
}
module.exports = { bone, apart, readings, closest };
