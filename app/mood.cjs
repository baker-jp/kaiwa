'use strict';
// How she is today, how that moves while they talk, what she cares about and what bores her. All decided here; Claude only gets a few words, and only when they change.
// One mood at a time. It comes from her own face in her last answers and from what he does, fades in 10 to 20 minutes, and is never about him having been away.
const crypto = require('crypto'), h = (s) => crypto.createHash('md5').update(s).digest().readUInt32LE(0);
const DAYS = [ // how she feels today (weight, words for Claude)
  [5, ''], [2, '今日は寝不足で、ちょっとだるい。返事も短め'], [2, '今日はやけに機嫌がいい'], [2, '今日はひまで、力が余っている'], [2, '今日は一日中動画を見すぎて、くたくた'], [1, '今日は小さなことで、ちょっとイラついている。理由は聞かれたら言う'], [1, '今日は何となく、しんみりしている'], [1, '今日は変なテンション'], [1, '今日はくだらないことばかり考えている']];
const INTO = ['昔の日本語ラップをさかのぼって聴くこと', '再生数が二けたの動画だけを見ること', '九十年代のB級ホラー', 'ゲームのバグだけを集めた動画', '好きなラッパーの古いアルバムを聴き直すこと', '変な名前の駅を調べること', 'クレーンゲームの動画', '昔のゲームの実況を最初から見ること', '流行っている言葉の元ネタをたどること', 'ラップの歌詞を書くこと（誰にも見せない）', '夜中の、だれもいない配信をのぞくこと', '地図アプリで知らない町を歩くこと'];
const LOVE = [['音楽', /ラップ|ヒップホップ|ドレイク|ケンドリック|クリーピー|アルバム|ライブ|フェス|レコード|ラッパー|hip ?hop|drake|kendrick/i], ['映画', /B級|ホラー映画|映画館|サメ映画|ゾンビ/], ['ネットの話', /ミーム|元ネタ|バズ|ネットスラング|TikTok|ティックトック|切り抜き|コメント欄|配信者|掲示板/i], ['勝負', /じゃんけん|勝負|賭け|対決|負けない/], ['うわさ話', /告白|元カノ|元カレ|好きな人|浮気|振られ|ふられ|気まずい/], ['変なもの', /幽霊|都市伝説|宇宙人|変な夢|UFO|未確認/i]];
const DULL = [['お金の話', /株価?|投資|仮想通貨|ビットコイン|確定申告|保険の|金利|年金|節税/], ['車の話', /馬力|エンジン|排気量|車種|燃費|サスペンション/], ['数字の話', /統計|データベース|スプレッドシート|エクセルの|関数|サーバー|コンパイル|プログラム|コード書/], ['筋トレの話', /ベンチプレス|スクワット|プロテイン|減量|増量|体脂肪/], ['政治の話', /国会|選挙|政党|法案|総理|大臣/]];
const HEAVY = /死にたい|つらい|辛いんだ|しんどい|泣い|亡くな|不安|(?:怖|こわ)いんだ|悲しい|落ち込|振られ|別れ|眠れ(?:て)?ない|入院|葬式|やめたい/, LAUGH = /笑|わら|ウケ|うける|おもろ|おもしろ|ははは|あはは|ふふ|ｗ|www|草/i;
const WON = /(?:俺|僕|私|こっち)の勝ち|はい、?勝ち|(?:お前|そっち|あなた)の負け|負けた(?:ね|でしょ|じゃん|な)|論破/, GAVE = /ごめん|悪かった|参った|まいった|俺の負け|負けました|降参|わかった、?わかった/, FED = /(?:プリン|ケーキ|ポテト|アイス|からあげ|お菓子|おやつ|ジュース|コーヒー|牛乳|ラーメン|パン|おにぎり|チョコ|ご飯|これ)(?:、|を|も)?(?:.{0,6})?(?:あげる|食べな|食べて|食べる？|どうぞ|買ってきた|おごる)|差し入れ/;
const WORDS = { // by strength: 1, 2, 3
  good: ['今、機嫌がいい', '今、かなり機嫌がいい。口数が増える', '今、最高に機嫌がいい。何を言われても笑う'],
  hyper: ['今、変なテンション', '今、笑いのツボが浅い。くだらないことで吹き出す', '今、完全に変なテンション。止まらない'],
  riled: ['今、少しむきになっている', '今、むきになっている。負けたままでは終わりたくない', '今、完全にむき。勝負をやり直したい。自分から仕掛ける'],
  tired: ['今、ちょっと眠い', '今、眠くて、返事が短くて雑', '今、眠くて頭が回っていない'],
  low: ['今、少ししずかな気分。理由は、聞かれたら言う', '今、いつもより元気がない。明るくしゃべろうとして、途中でだまる', '今、かなりへこんでいる。ふざける元気はない'],
  bored: ['今、ちょっと退屈', '今、退屈。勝手に話を変える', '今、すごく退屈。変なことを始めたい'] };
const START = [[/上きげん|上機嫌/, 'good', 1], [/テンション/, 'hyper', 2], [/いら/, 'riled', 1], [/だる|眠|疲/, 'tired', 2], [/しんみり|へこ|落ち/, 'low', 1]], REST = { good: 'happy', hyper: 'laugh', riled: 'angry', tired: 'think', low: 'sad', bored: 'think' }, FADE = 6 * 60e3;
class Mood {
  /* the mood that moves */
  is() { const v = this.v - Math.floor((this.now() - (this.since || 0)) / FADE); return this.m && v > 0 ? { m: this.m, v } : { m: '', v: 0 }; }
  feel(m, by = 1) { const a = this.is(); if (this.now() < (this.calm || 0)) return; if (a.m === m) this.v = Math.min(3, a.v + by); else if (a.v > by + 1) { this.v = a.v - by; m = a.m; } else this.v = by; this.m = m; this.since = this.now(); }
  start(word) { const s = START.find(([re]) => re.test(word || '')); if (s && !this.is().m) this.feel(s[1], s[2]); const p = this.part(); if (!this.is().m && (p === 'late' || p === 'night')) this.feel(this.now() % 2 ? 'tired' : 'hyper', 1); } // how her day was, or how late it is for the two of them
  after(me, look) { // when a turn is over: his words and her own face say how she feels now
    const s = String(me || ''); if (HEAVY.test(s)) { this.m = ''; this.v = 0; this.calm = this.now() + 10 * 60e3; this.run2 = []; return; } this.run2 = [...(this.run2 || []), look].slice(-4); const n = (...l) => this.run2.filter((x) => l.includes(x)).length;
    if (FED.test(s)) this.feel('good', 2); else if (GAVE.test(s) && this.is().m === 'riled') { this.m = ''; this.feel('good', 2); } else if (WON.test(s)) this.feel('riled', 2); else if (LAUGH.test(s) && this.is().m !== 'riled') this.feel('good'); else if (look === 'angry') this.feel('riled'); else if (n('laugh') >= 3) { this.run2 = []; this.feel('hyper'); } else if (n('laugh', 'happy') >= 3) { this.run2 = []; this.feel('good'); } else if (this.flat >= 4) this.feel('bored', 2);
  }
  note() { const a = this.is(), k = a.m + a.v; this.beat = (this.beat || 0) + 1; if (k === this.noted && this.beat < 7) return ''; if (!a.m) { this.noted = k; return ''; } this.noted = k; this.beat = 0; return WORDS[a.m][a.v - 1]; } // only when it has changed, or as a reminder now and then
  rest() { const a = this.is(); return a.v > 1 || a.m === 'good' ? REST[a.m] || '' : ''; } // the face she has while nobody speaks
  likes(re) { const c = this.who?.(); if (!c) return true; return re.test([c.likes, c.music].map((x) => String(x || '').split(/苦手|嫌い|きらい/)[0]).join(' ')); } // who: her card. What she jumps at is what is written there, for every character
  constructor({ now = Date.now, day, part, who } = {}) { this.now = now; this.who = who; this.part = part || (() => ''); /* where he is in his own day, see rhythm.cjs */ this.m = ''; this.v = 0; this.since = 0; this.calm = 0; this.beat = 0; this.noted = ''; this.run2 = []; this.day = day || (() => new Date(this.now()).toDateString()); this.run = []; this.at = {}; this.told = ''; this.flat = 0; }
  today() { const d = this.day(), n = h('d' + d) % DAYS.reduce((s, x) => s + x[0], 0); let k = n; for (const [w, t] of DAYS) if ((k -= w) < 0) return t; return ''; }
  into() { const w = Math.floor(this.now() / (9 * 864e5)), rap = /ラップ|ラッパー/, l = INTO.filter((x) => (!rap.test(x) || this.likes(rap)) && (!/ホラー/.test(x) || this.likes(/ホラー|B級/))); return l[h('i' + w) % l.length]; } // a new thing every week or so
  opening(day) { this.told = this.day(); if (day) { this.start(day); this.noted = ''; return this.note(); } const t = this.today(); return [t, `最近はまっているのは、${this.into()}`].filter(Boolean).join('。'); }
  may(k, mins) { const t = this.now(); if (t - (this.at[k] ?? -1e12) < mins * 60e3) return false; this.at[k] = t; return true; }
  // What he just said → a few words for her, or nothing (most of the time).
  hear(text, words) {
    const s = String(text || ''), long = s.length > 9; if (long || /[？?]/.test(s)) this.flat = 0; else this.flat++; const w = [...new Set(words(s))]; this.run.push(w); if (this.run.length > 14) this.run.shift();
    if (HEAVY.test(s)) { this.flat = 0; return 'ゆっくり話していい。相手が本気でつらそうなら、まず、聞いたことに自分の言葉で反応する。解決しようとしない、決まった励ましを言わない。最後に一つだけ、具体的に聞いてもいい。軽い話なら、いつもどおり短く'; } if (s.length > 75 && this.may('tale', 1.5)) return 'ゆっくり話していい。長い話を聞いたところ。いちばん引っかかった所を具体的に拾って、自分はどう思うかも言う'; if (FED.test(s) && this.may('fed', 3)) return '相手が食べ物をくれた。うれしい。味に点をつけてもいい';
    const l = LOVE.find(([, re]) => re.test(s) && this.likes(re)); if (l && this.may('love' + l[0], 25)) return `${l[0]}は大好物の話。思わず食いつく`;
    const d = DULL.find(([, re]) => re.test(s) && !(this.who && this.likes(re))); if (d) { this.dull = (this.dull || 0) + 1; if (this.may('dull' + d[0], 20)) return `${d[0]}は、正直よく分からないし、あまり興味がない。興味があるふりはしない。相手が楽しそうなら、そこにだけ反応`; if (this.dull >= 5 && this.may('dullout', 30)) { this.dull = 0; return 'そろそろこの話に飽きてきた。正直に顔に出して、話を変えてもいい'; } }
    if (this.run.length >= 9) { const n = new Map(); for (const x of this.run.slice(-9)) for (const y of x) n.set(y, (n.get(y) || 0) + 1); const top = [...n].sort((a, b) => b[1] - a[1])[0]; if (top && top[1] >= 6 && (top[0].length > 1 || /[一-龯]/.test(top[0])) && !LOVE.some(([, re]) => re.test(top[0])) && this.may('same', 40)) return `「${top[0]}」の話がずっと続いて、ちょっと飽きてきた。笑いながらそう言って、違う話をしてもいい`; }
    if (this.flat >= 5 && this.may('flat', 30)) { this.flat = 0; return '相手の返事がずっと短い。気を使わず、自分の話か、変な話題を勝手に始める'; } return this.note();
  }
}
module.exports = { Mood, DAYS, INTO };
