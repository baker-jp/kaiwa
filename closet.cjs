'use strict'; const fs = require('fs'), path = require('path');
// What she has on. All decided here on the PC; Claude is only told what is true, in a few words.
const SETS = { usual: ['いつもの服', /^(?:いつもの(?:服|やつ)?|普通の服|緑の服|元の服)$/], santa: ['サンタの服', /サンタ|クリスマス/], pajama: ['パジャマ', /パジャマ|寝巻き|ねまき|部屋着/], cafe: ['カフェの制服', /カフェ|エプロン|バイト|喫茶|店員/], navy: ['セーラー風の紺の服', /セーラー|紺|青い/], plaid: ['チェックの服', /チェック|秋/], sakura: ['桜色のワンピース', /桜|ピンク|春/], black: ['黒いワンピース', /黒|シック/] };
const THINGS = { catwhite: ['白い猫耳', /白(?:い)?(?:猫耳|ねこみみ|ネコミミ)/, 'hat'], catpink: ['ピンクの猫耳', /ピンク(?:の)?(?:猫耳|ねこみみ|ネコミミ)/, 'hat'], cat: ['猫耳', /猫耳|ねこみみ|ネコミミ|猫の耳/, 'hat'], bunny: ['うさぎの帽子', /うさぎ|うさ耳|ウサギ/, 'hat'], reindeer: ['トナカイの帽子', /トナカイ/, 'hat'], beret: ['緑のベレー帽', /ベレー/, 'hat'], halo: ['天使の輪', /天使/, 'hat'], santa: ['サンタの帽子', /サンタ|帽子/, 'hat'], heart: ['ハートのサングラス', /ハート|サングラス/, 'eyes'], chain: ['花のメガネ', /花(?:の)?(?:メガネ|めがね|眼鏡)/, 'eyes'], round: ['丸メガネ', /丸(?:い)?(?:メガネ|めがね|眼鏡)/, 'eyes'], glasses: ['メガネ', /メガネ|めがね|眼鏡/, 'eyes'], ribbon: ['赤いリボン', /リボン/, 'bow'], headphones: ['ヘッドホン', /ヘッド[ホフ]ォ?ン/, 'hat'] };
for (const k of Object.keys(THINGS)) if (!fs.existsSync(path.join(__dirname, 'public', 'wear', `p-${k}.webp`))) delete THINGS[k]; // only what there is artwork for
const setOf = (s) => Object.keys(SETS).find((k) => SETS[k][1].test(s)) || null, thingOf = (s) => Object.keys(THINGS).find((k) => THINGS[k][1].test(s)) || null;
function pick(d) { // without being asked: the season, the hour, and otherwise one outfit a day
  const m = d.getMonth() + 1, n = d.getDate(), h = d.getHours(); if (m === 12 && (n === 24 || n === 25) && h >= 5) return 'santa'; if (h >= 23 || h < 5) return 'pajama';
  const pool = ['usual', 'usual', 'navy', 'black', 'cafe', ...(m >= 9 || m <= 2 ? ['plaid'] : []), ...(m >= 9 && m <= 11 ? ['plaid'] : []), ...(m >= 3 && m <= 5 ? ['sakura', 'sakura'] : [])]; let x = d.getFullYear() * 372 + m * 31 + n; x = Math.imul(x ^ (x >>> 7), 2654435761) >>> 0; return pool[(x >>> 9) % pool.length];
}
class Closet {
  constructor(cfg) { this.cfg = cfg; this.now = null; this.on = []; this.hand = {}; }
  can() { return /my-model/.test(this.cfg.avatar || ''); } // only she has clothes that fit
  want({ anki = false, music = false, at = new Date() } = {}) { const set = SETS[this.cfg.wear] ? this.cfg.wear : pick(at), on = new Set(set === 'santa' && THINGS.santa ? ['santa'] : []); if (music && THINGS.headphones) on.add('headphones'); for (const [k, v] of Object.entries(this.hand)) { on.delete(k); if (v) on.add(k); } const l = [...on]; return { set, on: l.filter((k, i) => !l.slice(i + 1).some((x) => THINGS[x][2] === THINGS[k][2])) }; }
  update(o) { const w = this.want(o), new1 = this.now && w.set !== this.now, a = w.on.filter((x) => !this.on.includes(x)), b = this.on.filter((x) => !w.on.includes(x)), first = !this.now; if (!first && !new1 && !a.length && !b.length) return null; this.now = w.set; this.on = w.on; return { first, set: w.set, on: w.on, say: [new1 && `${SETS[w.set][0]}に着替えた`, a.length && `${a.map((x) => THINGS[x][0]).join('と')}をつけた`, b.length && `${b.map((x) => THINGS[x][0]).join('と')}を外した`].filter(Boolean).join('。') }; }
  put(k, v) { delete this.hand[k]; if (v) { for (const x of Object.keys(this.hand)) if (this.hand[x] && THINGS[x][2] === THINGS[k][2]) delete this.hand[x]; } if (v || this.on.includes(k)) this.hand[k] = v; }
  text() { return this.can() && this.now ? `あなたの今の服：${[SETS[this.now][0], ...this.on.map((x) => THINGS[x][0])].join('、')}` + '（相手にも見えている）' : ''; }
}
module.exports = { Closet, SETS, THINGS, setOf, thingOf, pick };
