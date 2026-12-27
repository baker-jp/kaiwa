'use strict';
// Who she is. Every line can be changed in the app; this is only where she starts.
const FIELDS = [['name', '名前', 1], ['life', 'どんな人', 3], ['heart', '性格', 3], ['way', 'こんな時は、こうする', 9], ['talk', '話し方', 3], ['lines', '話し方の見本', 8], ['likes', '好きなもの・苦手なもの', 4], ['music', '音楽の好み', 3], ['past', 'これまでのこと・秘密', 7], ['tie', '二人の関係', 2], ['call', 'あなたの呼び方', 1]];
const LONG = { way: 1500, lines: 900, past: 900 }, APART = ['name', 'call', 'way', 'lines']; // way and lines go into her instructions as they are (brain.cjs)
const { START, OLD } = require('./start.cjs');
// Lines he never changed (OLD) move along when the starting card gets better.
const hers = (c) => !c || c.heart == null || c.heart === START.heart || !!OLD.heart?.includes(c.heart);
const clean = (c) => { const own = hers(c), val = (k) => (c?.[k] == null ? (APART.includes(k) && k !== 'name' && k !== 'call' && !own ? '' : START[k]) : OLD[k]?.includes(c[k]) ? START[k] : c[k]); const o = Object.fromEntries(FIELDS.map(([k]) => [k, String(val(k)).slice(0, k === 'name' || k === 'call' ? 20 : LONG[k] || 600).trim()])); o.name ||= START.name; return o; };
// Her own little stories take turns: what she told in the last few days is left out of her head today, and comes back when he asks about it.
const parts = (k, s) => { const out = []; let b = '', deep = 0; for (const ch of s) { b += ch; if ('（「('.includes(ch)) deep++; else if ('）」)'.includes(ch)) deep = Math.max(0, deep - 1); else if (!deep && (ch === '。' || (ch === '、' && k === 'likes'))) { out.push(b); b = ''; } } return b ? [...out, b] : out; }, TURN = ['life', 'likes', 'past'], hit = (s, rest) => rest.some((w) => s.includes(w));
const tidy = (s) => s.replace(/、$/, '').replace(/[：、]。/g, '。').replace(/、(?=苦手：|好き：)/g, '。'), without = (k, s, rest) => (!rest?.length || !TURN.includes(k) ? s : tidy(parts(k, s).map((x) => (hit(x, rest) ? /^(?:好き|苦手)：/.exec(x)?.[0] || '' : x)).join('')) || '');
const about = (c, rest, said) => { const w = (rest || []).filter((x) => said.includes(x)); return w.length ? [...new Set(TURN.flatMap((k) => parts(k, c[k] || '').filter((x) => hit(x, w)).map((x) => x.replace(/[。、]$/, '').replace(/^(?:好き|苦手)：/, k === 'likes' ? '$&' : ''))))].slice(0, 2).join('。') : ''; };
const text = (c, rest) => FIELDS.filter(([k]) => c[k] && !APART.includes(k)).map(([k, t]) => [t, without(k, c[k], rest)]).filter(([, v]) => v).map(([t, v]) => `${t}：${v}`).join('\n') + '\n' + (c.call ? `相手の呼び方：「${c.call}」。毎回は呼ばない。` : '相手を呼ぶ言葉は使わない（どうしても要る時は「そっち」）。');
module.exports = { FIELDS, START, clean, text, about };
