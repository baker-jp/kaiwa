'use strict';
// The optional small sound before an answer (setting すぐの相づち). Only sounds that fit anything you could have said, only after a whole sentence, never twice in a row.
const SAY = { ask: ['んー、', 'うーん、'], tell: ['うん、', 'うんうん、'] },
  LOOK = { ask: 'think', tell: null },
  WAIT = 420; // ms after the last word: long enough to know that it really was the last
const plain = (s) => s.replace(/[^ぁ-んァ-ヶー一-龯々A-Za-z0-9]/g, '');
const HELLO =
  /(おはよう|こんにちは|こんばんは|もしもし|ただいま|おやすみ|じゃあね|またね|バイバイ|ありがとう|ごめん|よろしく|初めまして|はじめまして|メリークリスマス|あけまして)/;
// Here a small sound would be odd: an invitation, a disagreement, or something she is told to do.
const NOT =
  /(行こう|しよう|食べよう|見よう|遊ぼう|やろう|飲もう|会おう|行かない|しない|違う|ちがう|そうじゃな|じゃなくて|好き|嫌い|きらい|ください|ちょうだい|して|聞いて|教えて|待って)(よ|か|ね|ぜ|や|な)?$/;
function kind(text) {
  const all = plain(text),
    q = /[？?][」\s]*$/.test(text.trim());
  if (all.length < 8 || (HELLO.test(all) && all.length < 16)) return null;
  const t = plain(
    text
      .replace(/[、。\s]+$/, '')
      .split(/[。？！?!]/)
      .filter(Boolean)
      .pop() || text,
  );
  if (NOT.test(t)) return null;
  return q ||
    /(ですか|ますか|でしょうか|っけ|と思う|かな)$/.test(t) ||
    (/(なに|何|いつ|どこ|誰|どう|なんで|どっち|どれ|どんな|いくつ|いくら)/.test(t) &&
      /(の|か|ある|する|る|た|だ)$/.test(t) &&
      !/(けど|から|ので|分から|わから|かも)/.test(t))
    ? 'ask'
    : 'tell';
}
const HEAVY = /(死|亡くな|つらい|辛い|悲し|痛い|病気|入院|別れ|最悪|泣)/;
let last = '',
  at = 0,
  rest = 0;
function choose(text, has, { rnd = Math.random, now = Date.now } = {}) {
  // null = say nothing, let the AI's own words come first
  const k = kind(text);
  if (!k) return null;
  if (rest-- > 0 || now() - at < 9000) return null;
  const l = SAY[k].filter((t) => has(t, LOOK[k]) && !(HEAVY.test(text) && t === 'うんうん、')),
    pool = l.filter((x) => x !== last);
  if (!l.length) return null;
  const say = (pool.length ? pool : l)[Math.floor(rnd() * (pool.length || l.length))];
  last = say;
  at = now();
  rest = 1 + Math.floor(rnd() * 2);
  return { say, look: LOOK[k], kind: k };
}
module.exports = { choose, kind, plain, WAIT, PAIRS: Object.entries(SAY).flatMap(([k, l]) => l.map((t) => [t, LOOK[k]])) };
