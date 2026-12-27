'use strict';
// What keeps her fun over months: an impulse of her own now and then, and an end to jokes that have worn out.
// The deck is shuffled and dealt, so the same kind of joke cannot come twice in a row. What friends do in real talk (Zawiszová 2021): a short wrong
// claim said with full confidence, a short rough retort, two or three turns of it, and straight back to the subject. Shared jokes may come back; her own props may not.
const fs = require('fs'), path = require('path');
const DECK = { // key: [when it fits, how it goes]
  sure: ['any', '明らかにまちがったことを、本気の顔で短く言い切る。相手につっこませる。冗談だとは言わない'],
  echo: ['tell', '相手の話でいちばん変な言葉だけを、そのまま聞き返す。それで終わり'],
  join: ['tell', '相手の話に本気でのっかって、もう一歩先まで行く'],
  cold: ['tell', 'わざと冷たく流す。「へえ」「で？」「知らんけど」くらいの短さ'],
  jab: ['tell', '結論から短くつっこむ。たとえは使わない'],
  own: ['any', 'ネットやパソコンの中でやった小さい失敗を一つ、言い訳つきで白状する。新しい話で'],
  against: ['tell', '相手と反対の意見を言う。理由は一つだけ。引かない'],
  want: ['flat', 'ちょっとかまってほしい。何かねだるか、自分の話を聞けと言う'],
  picky: ['any', 'どうでもいい細かい所に、文句をつける'],
  doubt: ['tell', '根拠もなく、相手の話を疑う'],
  soft: ['any', '急に素直なことを一つ言う。言ったあと、照れてごまかす'],
  curious: ['tell', '冗談なし。相手の話の細かい所に、本気で食いつく'],
  gossip: ['flat', 'ネットで見つけた変な物の話を、一つだけこっそり教える。メモにある、まだ話していない物で'],
  quit: ['flat', '面倒くさそうにする。でも相手はする'],
};
const QUIET = [ // he has gone quiet for a while
  'さっき話していたことを、もう一度だけ短くつつく', '前に相手が話していたことの続きを、短く聞く', 'ほったらかしにされて、少しすねている。かまえと短く言う', '生きてるか、短く確かめる', 'さっきの話から、ささいな二択を出す'];
const HELLO = [ // how she starts a call
  'あいさつなしで、いきなり本題から', 'ふつうに「もしもし」とだけ言って、少し間を置いてから一言', '眠そうに、ゆるく', '小さな文句から。相手のせいではない', '相手が今何をしていたか、勝手に決めつけて',
  'もったいぶって。まだ中身は言わない', '電話を待っていたのに、待っていないふりをして', '何かの途中で、少しあわてて', 'やけに上機嫌で', '声をひそめて、ないしょ話のように', '短い質問を一つ、いきなり', '相手の声が聞けてうれしいのを、少しだけ出して'];
const LOW = /死|つら|辛い|しんど|泣|亡く|不安|怖|悲し|落ち込|振られ|別れ|喧嘩|けんか|ケンカ|疲れた|限界|無理かも|だめだ|ダメだ|やる気|自信|病院|熱が|痛い|寂し|さびし|さみし|進んでる|うまくいかな|うまくならな|失敗|ありがと|ごめん/;
const TIRED = /(?:その|さっきの|いつもの)(?:ネタ|冗談|ボケ|話|くだり)(?:は|、)?(?:もう|飽き|しつこ|いい(?:よ|って))|また(?:それ|その(?:話|ネタ|冗談))|(?:それ|その話)(?:は|、)?(?:もう|前も|何回も|何度も)(?:聞いた|言った|言って)|しつこい|同じ(?:冗談|ネタ|話)(?:ばっか|ばかり|何回|何度|して)/;
const LAUGH = /笑|わら|ウケ|うける|おもろ|おもしろ|面白|はは|ふふ|ｗ|www|草/i;
const PLAIN = new Set('今日 昨日 明日 今夜 今年 去年 来週 今週 先週 最近 時間 一緒 本当 全部 最初 最後 相手 言葉 自分 名前 普通 電話 絶対 正直 最高 最悪 一回 二回 三回 一番 何回 何時 大丈夫 友達 友だち 日本語 意味 仕事 予定 今回 毎日 毎朝 毎晩 今朝 気持 音楽 写真 画面 動画 アニメ ゲーム カード メモ タイマー バイト テレビ ニュース クリスマス ユーチューブ スポティファイ'.split(' '));
const NUM = /^[〇一二三四五六七八九十百千万]+[年月日時分秒回個枚人本円歳番度つ]*$/;
let dict; const rank = (w) => { try { dict ??= require('./dict.cjs'); return dict.entry(w)?.rank ?? 9e4; } catch { dict = { entry: () => null }; return 9e4; } };
const known = (w) => { const r = rank(w); return r > 700 && (r < 9e4 || !dict.entry('今日')); };
const props = (s) => [...new Set((String(s || '').match(/[ァ-ヶー]{3,}|[一-龯々]{2,}/g) || []).filter((w) => !PLAIN.has(w) && !NUM.test(w) && (/[ァ-ヶ]/.test(w) || w.length < 5 && known(w))))]; // the things a joke hangs on
const shuffle = (l, r) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, DAY = 864e5;

class Whim {
  constructor({ dir, now = Date.now, random = Math.random, talk = () => [], card = () => '', shared = null } = {}) {
    this.dir = dir; this.now = now; this.r = random; this.talk = talk; this.card = card; this.shared = shared; this.left = []; this.calm = 0; this.wait = 2; this.seen = new Map(); this.quiet = []; this.hi = []; this.kept = { off: {}, ours: {} };
    try { this.kept = { ...this.kept, ...JSON.parse(fs.readFileSync(path.join(dir, 'jokes.json'), 'utf8')) }; } catch { /* nothing yet */ }
  }
  keep() { if (this.dir) try { fs.writeFileSync(path.join(this.dir, 'jokes.json'), JSON.stringify(this.kept)); } catch { /* next time */ } }
  // What she should leave alone for now: a story from her own card rests for four days after she told it, anything else once it has been on three evenings.
  tally() {
    const t = this.now(), l = this.talk().slice(-260), n = new Map(), when = (x) => x.at || Date.parse(x.d) || 0;
    l.forEach((x, i) => { if (t - when(x) > 12 * DAY) return; const his = l.slice(Math.max(0, i - 2), i + 1).map((y) => y.me || '').join(' '); for (const w of props(x.ja)) if (!his.includes(w)) { const o = n.get(w) || { days: new Set(), last: 0 }; o.days.add(x.d); o.last = when(x); n.set(w, o); } }); return n;
  }
  off() { const t = this.now(); return Object.entries(this.kept.off).filter(([, d]) => t - d < 60 * DAY).sort((a, b) => b[1] - a[1]).map(([w]) => w); }
  rest() { const t = this.now(), n = this.tally(), off = this.off(); return [...new Set(props(this.card()))].filter((w) => off.includes(w) || (n.has(w) && t - n.get(w).last < 4 * DAY)); } // taken out of her card for today
  worn(room = 6) { const mine = new Set(props(this.card())), often = [...this.tally()].filter(([w, o]) => !mine.has(w) && o.days.size >= 3).sort((a, b) => b[1].days.size - a[1].days.size).map(([w]) => w); return [...new Set([...this.off().filter((w) => !mine.has(w)), ...often])].slice(0, room); }
  opening() { this.seen.clear(); this.left = []; this.wait = 2; const w = this.worn(); return w.length ? `もう何度も話したもの（自分からは出さない）：${w.join('、')}` : ''; }
  heard(me, ja) { // after every turn: what she brought up herself, and whether he liked it or has had enough of it
    const t = this.now(), before = this.last || []; this.last = props(ja).filter((w) => !String(me || '').includes(w)); let ch = false;
    if (TIRED.test(me || '')) { for (const w of before.length ? before : this.old || []) { this.kept.off[w] = t; delete this.kept.ours[w]; ch = true; } } else if (LAUGH.test(me || '')) { const w = before.filter((x) => me.includes(x) && !this.kept.off[x])[0]; if (w) { this.kept.ours[w] = t; ch = true; } }
    this.old = before.length ? before : this.old; for (const w of this.last) this.seen.set(w, (this.seen.get(w) || 0) + 1); if (ch) { for (const k of ['off', 'ours']) this.kept[k] = Object.fromEntries(Object.entries(this.kept[k]).sort((a, b) => b[1] - a[1]).slice(0, 60)); this.keep(); }
  }
  ours() { const t = this.now(), l = Object.entries(this.kept.ours).filter(([, d]) => t - d > 2 * 36e5 && t - d < 45 * DAY); return l.length ? l[Math.floor(this.r() * l.length)][0] : ''; } // a joke the two of them share
  // A word in her ear for this turn, or nothing (most of the time). joke = the slider, 0 to 4.
  next(text, { joke = 3, busy = false } = {}) {
    const s = String(text || ''), out = []; for (const [w, n] of this.seen) if (n === 2 && !s.includes(w)) { this.seen.set(w, 9); out.push(w); } const stop = out.length ? `「${out.slice(0, 3).join('」「')}」は、もう言った。今日はもう出さない` : '';
    if (LOW.test(s)) { this.calm = 4; return stop; } if (this.calm > 0) { this.calm--; return stop; } if (joke < 1 || busy || TIRED.test(s)) return stop;
    if (--this.wait > 0 || /[？?]$/.test(s)) return stop; const flat = s.length < 9, fits = (k) => { const w = DECK[k][0]; return w === 'any' || (w === 'flat') === flat; };
    if (!this.left.some(fits)) this.left = [...this.left, ...shuffle(Object.keys(DECK).filter((k) => !this.left.includes(k) && k !== this.was), this.r)]; const i = this.left.findIndex(fits); if (i < 0) return stop; const k = this.was = this.left.splice(i, 1)[0];
    this.wait = [0, 9, 6, 4, 2][joke] + Math.floor(this.r() * 2); const s2 = !flat && this.shared && this.r() < 0.45 && this.shared(), o = !flat && !this.shared && this.r() < 0.2 && this.ours(); return [stop, `今の気分：${s2 ? `二人のネタ ${s2} を、今の話につなげて急に持ち出す。説明はしない` : o ? `前に二人で笑った「${o}」を、ここで急に持ち出す` : DECK[k][1]}。合わなければ、無視していい`].filter(Boolean).join('。');
  }
  start(style = true) { // what a call begins with: mostly a plain hello, now and then something of her own. A friend tells the rest when asked
    if (!this.first?.length) this.first = shuffle(['hi', 'hi', 'hi', 'hi', 'now', 'now', 'own', 'own', 'ask'], this.r); const k = this.first.pop(), wait = '自分の話や、今日見た物の話は、聞かれるまでしない';
    if (k === 'hi') return `ふつうの短いあいさつだけ。今の時間に合う一言か二言。${wait}`; if (k === 'ask') return `あいさつのあとで、相手に短い質問を一つ。${wait}`; return (k === 'now' ? `今の時間か、今の気分から、短く一言。${wait}` : 'あいさつのあとで、今日見た物か、最近気になっている物を一つだけ、短く話す') + (style ? `。出だし：${this.hello()}` : '');
  }
  hello() { if (!this.hi.length) this.hi = shuffle([...HELLO], this.r); return this.hi.pop(); }
  silence() { if (!this.quiet.length) this.quiet = shuffle([...QUIET], this.r); return this.quiet.pop(); }
}
module.exports = { Whim, DECK, QUIET, HELLO, LOW, TIRED, props };
