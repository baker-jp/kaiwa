'use strict';
// How she is today, what she cares about and what bores her. All decided here; the AI only gets a few words, and only when they matter.
const crypto = require('crypto'),
  h = (s) => crypto.createHash('md5').update(s).digest().readUInt32LE(0);
const DAYS = [
  // how she feels today (weight, words for the AI)
  [5, ''],
  [2, '今日は寝不足で、ちょっとだるい。返事も短め'],
  [2, '今日はやけに機嫌がいい'],
  [2, '今日はバイトがひまで、力が余っている'],
  [2, '今日は客が多くて、くたくた'],
  [1, '今日は小さなことで、ちょっとイラついている。理由は聞かれたら言う'],
  [1, '今日は何となく、しんみりしている'],
  [1, '今日は変なテンション'],
];
const INTO = [
  '新しいカレーのレシピを試すこと',
  '知らない駅で降りて散歩すること',
  '古い日本映画を見ること',
  '一番おいしいおにぎりを決めること',
  'ベランダで野菜を育てること',
  '短編小説を一日一つ読むこと',
  '写真を撮りながら歩くこと',
  '変な名前の駅を調べること',
];
const LOVE = [
  ['音楽', /ラップ|ヒップホップ|アルバム|ライブ|フェス|レコード|ラッパー|hip ?hop/i],
  ['映画', /B級|ホラー映画|映画館|サメ映画|ゾンビ/],
  ['食べ物', /チーズケーキ|プリン|ポテト|ラーメン|卵サンド|コーヒー牛乳/],
  ['勝負', /じゃんけん|勝負|賭け|対決|負けない/],
  ['うわさ話', /告白|元カノ|元カレ|好きな人|浮気|振られ|ふられ|気まずい/],
  ['変なもの', /幽霊|都市伝説|宇宙人|変な夢|UFO|未確認/i],
];
const DULL = [
  ['お金の話', /株価?|投資|仮想通貨|ビットコイン|確定申告|保険の|金利|年金|節税/],
  ['車の話', /馬力|エンジン|排気量|車種|燃費|サスペンション/],
  ['数字の話', /統計|データベース|スプレッドシート|エクセルの|関数|サーバー|コンパイル|プログラム|コード書/],
  ['筋トレの話', /ベンチプレス|スクワット|プロテイン|減量|増量|体脂肪/],
  ['政治の話', /国会|選挙|政党|法案|総理|大臣/],
];
class Mood {
  constructor({ now = Date.now, day } = {}) {
    this.now = now;
    this.day = day || (() => new Date(this.now()).toDateString());
    this.run = [];
    this.at = {};
    this.told = '';
    this.flat = 0;
  }
  today() {
    const d = this.day(),
      n = h('d' + d) % DAYS.reduce((s, x) => s + x[0], 0);
    let k = n;
    for (const [w, t] of DAYS) if ((k -= w) < 0) return t;
    return '';
  }
  into() {
    const w = Math.floor(this.now() / (9 * 864e5));
    return INTO[h('i' + w) % INTO.length];
  } // a new thing every week or so
  opening() {
    const t = this.today();
    this.told = this.day();
    return [t, `最近はまっているのは、${this.into()}`].filter(Boolean).join('。');
  }
  may(k, mins) {
    const t = this.now();
    if (t - (this.at[k] ?? -1e12) < mins * 60e3) return false;
    this.at[k] = t;
    return true;
  }
  // What the user just said → a few words for her, or nothing (most of the time).
  hear(text, words) {
    const s = String(text || ''),
      long = s.length > 9;
    if (long || /[？?]/.test(s)) this.flat = 0;
    else this.flat++;
    const w = [...new Set(words(s))];
    this.run.push(w);
    if (this.run.length > 14) this.run.shift();
    const sad = /死にたい|つらい|辛いんだ|しんどい|泣い|亡くな|不安|怖い|悲しい|落ち込|振られ|別れ/.test(s);
    if (sad) {
      this.flat = 0;
      return '';
    }
    const l = LOVE.find(([, re]) => re.test(s));
    if (l && this.may('love' + l[0], 25)) return `${l[0]}は大好物の話。思わず食いつく`;
    const d = DULL.find(([, re]) => re.test(s));
    if (d) {
      this.dull = (this.dull || 0) + 1;
      if (this.may('dull' + d[0], 20))
        return `${d[0]}は、正直よく分からないし、あまり興味がない。興味があるふりはしない。相手が楽しそうなら、そこにだけ反応`;
      if (this.dull >= 5 && this.may('dullout', 30)) {
        this.dull = 0;
        return 'そろそろこの話に飽きてきた。正直に顔に出して、話を変えてもいい';
      }
    }
    if (this.run.length >= 9) {
      const n = new Map();
      for (const x of this.run.slice(-9)) for (const y of x) n.set(y, (n.get(y) || 0) + 1);
      const top = [...n].sort((a, b) => b[1] - a[1])[0];
      if (top && top[1] >= 6 && (top[0].length > 1 || /[一-龯]/.test(top[0])) && !LOVE.some(([, re]) => re.test(top[0])) && this.may('same', 40))
        return `「${top[0]}」の話がずっと続いて、ちょっと飽きてきた。笑いながらそう言って、違う話をしてもいい`;
    }
    if (this.flat >= 5 && this.may('flat', 30)) {
      this.flat = 0;
      return '相手の返事がずっと短い。気を使わず、自分の話か、変な話題を勝手に始める';
    }
    return '';
  }
}
module.exports = { Mood, DAYS, INTO };
