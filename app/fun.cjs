'use strict';
// Watching videos next to him. What a video is about is read from its title, channel and captions on this PC, so her faces, her short words and her own wishes cost nothing. Claude only says something now and then (server.cjs).
const T = require('./tunes.cjs');
const KIND = [ // name, what gives it away, how much she likes it (-2 … 3), the face
  ['cat', /猫|ねこ|ネコ|にゃん|\b(?:cats?|kittens?|kitty)\b/i, 3, 'happy'], ['animal', /犬|いぬ|わんこ|動物|ハムスター|うさぎ|ペンギン|カピバラ|\b(?:dogs?|pupp(?:y|ies)|animals?|hamsters?|capybaras?|penguins?|bunny|otters?)\b/i, 2, 'happy'],
  ['horror', /ホラー|怖い|こわい|心霊|怪談|呪|都市伝説|\b(?:horror|scary|creepy|haunted|ghosts?|backrooms|disturbing|analog horror)\b/i, 2, 'surprised'], ['drama', /炎上|暴露|修羅場|謝罪動画|\b(?:drama|exposed|beef|apology|cancell?ed)\b/i, 2, 'tease'], ['funny', /爆笑|お笑い|コント|漫才|ミーム|おもしろ|面白い|ハプニング|ドッキリ|\b(?:funny|fails?|memes?|shitpost|ytp|prank|comedy|stand ?up|try not to laugh)\b/i, 3, 'happy'],
  ['food', /ラーメン|料理|レシピ|グルメ|食べ|大食い|スイーツ|ケーキ|焼肉|寿司|カレー|\b(?:food|cook(?:ing)?|recipes?|mukbang|eating|ramen|pizza|burgers?|cheesecake|chef)\b/i, 3, 'happy'], ['money', /投資|株価|仮想通貨|副業|稼ぐ|年収|節約術|\b(?:crypto|bitcoin|stocks?|passive income|dropshipping|side hustle|get rich)\b/i, -2, 'tease'],
  ['news', /ニュース|政治|選挙|国会|首相|\b(?:news|politics|political|election|senate|president)\b/i, -1, 'neutral'], ['study', /講義|授業|勉強|文法|入門|解説|\b(?:lectures?|tutorial|course|grammar|jlpt|explained|how to|learn|study|lesson)\b/i, 0, 'think'], ['gym', /筋トレ|ダイエット|腹筋|\b(?:workout|gym|bodybuilding|fitness|leg day)\b/i, 0, 'tease'],
  ['game', /マイクラ|マインクラフト|ゲーム実況|実況プレイ|ポケモン|ゼルダ|マリオ|スプラ|\b(?:minecraft|gameplay|speedruns?|let'?s play|valorant|fortnite|roblox|pokemon|zelda|elden ring|league of legends|geoguessr|gta)\b/i, 1, 'happy'], ['sports', /サッカー|野球|大谷|バスケ|相撲|ワールドカップ|\b(?:soccer|football|nba|nfl|baseball|highlights|ufc|formula 1|f1)\b/i, 1, 'happy'],
  ['asmr', /asmr|咀嚼音/i, 0, 'think'], ['vtuber', /vtuber|ブイチューバー|ホロライブ|にじさんじ|\bhololive\b/i, 1, 'happy'], ['anime', /アニメ|声優|\b(?:anime|amv|manga)\b/i, 1, 'happy'], ['trip', /旅行|一人旅|散歩|夜行バス|観光|\b(?:travel|vlog|walking tour|tokyo|osaka|kyoto|japan)\b/i, 2, 'happy'],
  ['tech', /レビュー|開封|自作pc|グラボ|\b(?:unboxing|review|gpu|iphone|smartphone|laptops?|setup tour)\b/i, 0, 'think'],
];
const flat = (s) => String(s || '').normalize('NFKC').toLowerCase();
function likes(card = {}) { // the words in his own card: 「好き：…。苦手：…」
  const [a, b = ''] = String(card.likes || '').split(/苦手|嫌い|きらい/), cut = (s) => [...new Set(flat(s).replace(/（[^）]*）|\([^)]*\)/g, '').split(/[、。・,：:\s]|の|と|を|は|が/).filter((w) => /[ァ-ヶー]{3,}|[一-龯]{2,}|[a-z]{4,}/.test(w) && w.length < 12))]; return { yes: cut(a), no: cut(b) };
}
function about(v, card) { // { kind, love, look } of a video: { title, by, about, secs }
  const t = `${v.title || ''} ${v.by || ''}`, hit = KIND.find(([, re]) => re.test(t)) || KIND.find(([, re]) => re.test(v.about || '')), L = likes(card), f = flat(t); let kind = hit?.[0] || '', love = hit?.[2] ?? 0, look = hit?.[3] || 'neutral'; const a = T.artist(v.by || '') || T.artist(String(v.title || '').split(/ [-–—] |「|『/)[0]); if (a) { kind = 'music'; love = T.likes(a.name) ? 3 : 1; look = 'happy'; }
  if (L.yes.some((w) => f.includes(w))) love = Math.max(love, 0) + 2; if (L.no.some((w) => f.includes(w)) && kind !== 'horror') love -= 2; return { kind, love, look };
}
/* What the captions give away: laughter, a shock, a win. Only words that hardly mean anything else. */
const MOMENT = [['laugh', /(?:ハハ|はは|わはは|あはは|ｗｗ|笑$|爆笑)|\b(?:haha\w*|lmao|hilarious)\b/i], ['shock', /(?:うわ[ーあ]|ぎゃ[ーあ]|きゃ[ーあ]|えぇ[ーっ]|やばい?やばい?|嘘だろ|まじか)|\b(?:oh my god|oh my gosh|holy (?:shit|crap|cow)|what the (?:hell|heck|fuck)|no way|jesus christ)\b/i], ['win', /(?:やった[ーぁあ！!]|勝った|優勝|よっしゃ|ゴール)|\b(?:let'?s go+|we did it|yes yes|woo+|goal)\b/i], ['sad', /(?:泣いて|涙が|さようなら|亡くな)|\b(?:i'?m crying|passed away|goodbye forever)\b/i]];
const moment = (t) => MOMENT.find(([, re]) => re.test(t))?.[0] || null;
const FEEL = { laugh: ['happy', 'laugh'], shock: ['surprised', 'start'], win: ['happy', 'cheer'], sad: ['sad', ''] };
class Fun {
  constructor(k) { this.k = k; this.at = {}; this.seen = new Map(); this.wished = new Set(); this.left = new Map(); this.on = 0; this.next = 0; this.state = ''; }
  gap() { return { lots: 40e3, some: 110e3 }[this.k.cfg.chime] || 0; }
  say(id, cool = 0, x) { const g = this.gap(), n = Date.now(); if (!g || n - (this.spoke || 0) < Math.max(g, cool)) return false; this.spoke = n; this.k.pet.react(id, 0, x); return true; }
  async tick() {
    const { k } = this, p = k.pet, n = k.tube.now_, t = Date.now(); if (!p.out || k.quiet()) { this.on = 0; if (this.state) this.film(''); return; }
    const short = !!k.tube.shorts || n?.site === 'shorts' || n?.site === 'tiktok', plays = !!n?.win && !(!n.id && !short && /YouTube/.test(n.page || '')) /* only a preview in a list */ && (n.v ? n.v.on : !!k.tube.shorts); { const s = `out plays=${plays} short=${short} win=${n?.win || ''} v=${n?.v ? +!!n.v.on : '-'} inside=${p.inside || ''} state=${this.state}`; if (s !== this.tr) { this.tr = s; this.k.trace?.('fun ' + s); } } this.on = plays ? this.on || t : 0; if (!plays && this.off_ == null) this.off_ = t; if (plays) this.off_ = null;
    if (plays && !p.inside && k.cfg.petvid !== false && t - this.on > (short ? 2500 : 6000) && t - (this.left.get(String(n.win)) || 0) > 20 * 60e3 && !this.going) { this.going = true; try { const f = await k.front(); if (f && String(f.id) === String(n.win) && !f.full) { if (await p.into({ id: n.win, soft: true })) { this.miss = 0; this.say('vcome', 0); } else { this.miss = (this.miss || 0) + 1; this.left.set(String(n.win), Date.now() - 20 * 60e3 + (this.miss % 4 ? 5e3 : 180e3)); } /* busy just now: again in a moment, and after four times in three minutes */ } } finally { this.going = false; } return; }
    const here = p.inside && n && String(p.inside) === String(n.win); this.film(here && (plays || t - (this.off_ || t) < 9000) ? (short ? 'feed' : 'youtube') : ''); if (here && plays) this.look(n, short, t); await this.wish(n, short, here, plays, t);
  }
  film(kind) { if (kind === this.state) return; this.state = kind; this.k.pet.tx({ do: 'watch', on: !!kind, kind }); }
  look(n, short, t) {
    const c = this.k.tube.cap(), id = n.id || n.title; if (this.id !== id) { this.id = id; this.met = t; this.told = false; this.capAt = 0; } const a = about({ title: c?.title || n.title, by: c?.by || n.by, about: c?.about }, this.k.cfg.card);
    if (!this.told && t - this.met > (short ? 2600 : 4500)) { this.told = true; const again = this.seen.has(id); this.seen.set(id, t); if (this.seen.size > 300) this.seen.delete(this.seen.keys().next().value); this.now = a; if (a.love >= 3) this.k.pet.tx({ do: 'feel', look: 'happy', move: 'love' }); else if (a.kind) this.k.pet.tx({ do: 'feel', look: a.look, move: a.love < 0 ? 'bored' : '' }); const mins = Math.round((n.v?.end || 0) / 60); if (again && !short && Math.random() < .5) this.say('vagain'); else if (!short && mins >= 45 && Math.random() < .5) this.say('vlong', 0, mins + '分'); else if (a.kind && Math.random() < (short ? .45 : .75)) this.say('v' + a.kind); }
    const s = this.k.tube.said(4, 0); if (s && s.a !== this.capAt) { this.capAt = s.a; const m = moment(s.text); if (m && t - (this.at.m || 0) > 7000) { this.at.m = t; this.k.pet.tx({ do: 'feel', look: FEEL[m][0], move: FEEL[m][1] }); if (Math.random() < .3) this.say('m' + m, 60e3); } }
  }
  /* her own taste: off, asks now and then, or just does it */
  async wish(n, short, here, plays, t) {
    const how = this.k.cfg.petwish; if (!how || how === 'off' || this.asking || this.k.busy()) return; const bossy = how === 'bossy'; if (!this.next) this.next = t + (bossy ? 20e3 : 90e3); if (t < this.next) return;
    if (short) { if (!here || !bossy) return; const pos = this.k.tube.pos(), end = n.v?.end || 0; if (this.now?.love < 0 && t - this.met > 5000) { this.next = t + 25e3; this.say('vnext') || this.k.pet.tx({ do: 'feel', look: 'tease', move: '' }); await this.k.tube.move('next', true); } else if (end && t - this.met > (end + 2) * 1000 && pos > 0) { this.next = t + 30e3; this.say('vnext'); await this.k.tube.move('next', true); } return; }
    if (plays && n.v?.end > 60 && this.k.tube.pos() < n.v.end * .92 && !(bossy && this.now?.love < 0 && t - this.met > 60e3)) return; this.next = t + (bossy ? 60e3 : 180e3) * (1 + Math.random()); await this.want(bossy);
  }
  best(l) { const s = l.filter((v) => v.name && !this.wished.has(v.id) && !this.seen.has(v.id)).map((v) => ({ v, ...about({ title: v.name, by: v.by }, this.k.cfg.card) })).filter((x) => x.love >= 2).map((x) => ({ ...x, s: x.love + Math.random() * 1.5 })).sort((a, b) => b.s - a.s); return s[0] || null; }
  /* どれが見たい？: one of the videos on the page, pointed at and named */
  async now1() {
    const { k } = this; let w = await k.front(); if (!w || !/youtube/i.test(w.title)) { const id = await k.pet.k.film().catch(() => null), y = id ? null : await k.pet.k.win('YouTube').catch(() => null); w = id ? { id } : y; } if (!w) return null; const l = (await k.reach.videos(w.id).catch(() => []) || []).filter((v) => v.name); if (!l.length) return null; const near = l.slice(0, 8).filter((v) => !this.wished.has(v.id)), v = this.best(l)?.v || near[Math.floor(Math.random() * near.length)] || l[0]; this.wished.add(v.id);
    if (k.pet.out) k.pet.point({ l: v.l, t: v.t, r: v.r, b: v.b }); k.ask(() => { k.open(w, v).catch(() => {}); }, () => {}, 25e3); return { say: ['wishnow', v.name.length > 26 ? v.name.slice(0, 26) : v.name] };
  }
  async want(bossy) {
    const { k } = this, w = await k.front(); if (!w || w.full || !/youtube/i.test(w.title)) return false; const l = await k.reach.videos(w.id).catch(() => []), x = this.best(l || []); if (!x || k.busy()) return false; this.asking = true; this.wished.add(x.v.id); const p = k.pet; try {
      if (!p.inside && !(await p.into({ id: w.id, soft: true }))) return false; const v = x.v; p.point({ l: v.l, t: v.t, r: v.r, b: v.b }); const id = { cat: 'wcat', food: 'wfood', horror: 'whorror', funny: 'wfunny', music: 'wmusic' }[x.kind] || 'wany'; await new Promise((r) => setTimeout(r, 900)); if (!p.out || k.busy()) return false; p.react(id, 0);
      const yes = await new Promise((ok) => { const end = setTimeout(() => ok(null), bossy ? 6500 : 20e3), f = (y) => { clearTimeout(end); ok(y); }; k.ask(() => f(true), () => f(false), bossy ? 6500 : 20e3); p.yes = () => f(true); }); p.yes = null; if (yes === false) { p.react('wno', -1); p.tx({ do: 'feel', look: 'sad', move: 'bored', now: true }); this.next = Date.now() + (bossy ? 3 : 10) * 60e3; return false; } if (yes == null && !bossy) return false; const f = await k.front(); if (!f || f.id !== w.id) return false; p.react(yes ? 'wyes' : 'wself', -1); p.tx({ do: 'feel', look: 'happy', move: 'cheer', now: true }); await new Promise((r) => setTimeout(r, 700)); const r = await k.open(w, v); return !!r?.quiet;
    } finally { this.asking = false; }
  }
}
module.exports = { Fun, about, moment, likes };
