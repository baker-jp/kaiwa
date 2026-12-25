'use strict';
// GeoGuessr together. A referee looks first: only a game the user plays alone gets her guesses. Against people, or when it is not clear, she never even sees the picture.
const B = require('./brain.cjs'),
  { Meter } = require('./mind.cjs');
const JUDGE = `GeoGuessr の画面の審判。場所は当てない。書くのは一行だけ：mode|phase|round
mode は三つから一つ。
solo：一人用だと、画面からはっきり分かる（Map、Round 2/5、Score だけが出ていて、ほかの人の気配がない）
versus：ほかの人と競っている。体力バー、相手の名前やアイコン、VS、Duels、Battle Royale、Team、倍率（×1.5）、順位、参加者、待合室、Daily Challenge、Party のどれか一つでもあれば、これ
unclear：どちらとも言い切れない
phase は playing（街や道の風景を見ている）、result（正解の地図、距離、点数）、other から一つ。round は数字。分からなければ 0。`;
const GUESS = `GeoGuessr の一人用で遊ぶ友だちのために、画面の場所を推理する。ナンバープレート、標識の色と文字、道路の線、電柱、ガードレール、植生、土の色、建物、地形、太陽の向き、撮影車を手がかりにする。
書くのは一行だけ：国（日本語）|地方か町|確信度0から100|ほかの候補の国を一つ|手がかりを二つか三つ、短く`;
const PLACE =
  /(どこ|国|場所|ここ|どの辺|ヒント|手がかり|ナンバー|標識|看板|予想|当て|思う|たぶん|きっと|かな|ヨーロッパ|アジア|アフリカ|南米|北米|アメリカ|ロシア|ブラジル|勝負)/;
class Geo {
  constructor({ trace = () => {} } = {}) {
    this.trace = trace;
    this.reset();
  }
  reset() {
    this.mode = 'unclear';
    this.phase = 'other';
    this.round = 0;
    this.guess = null;
    this.told = '';
    this.lock = 0;
    this.at = 0;
    this.solo = 0;
    this.busy = false;
    this.seen = null;
  }
  is(title) {
    return /geo\s*guess/i.test(title || '');
  }
  open() {
    return this.mode === 'solo';
  } // the only state in which a picture or a place may reach her
  line(kind) {
    const k = kind + 'L',
      sys = kind === 'judge' ? JUDGE : GUESS;
    if (!this[k] || this[k].dead || this[k].meter.over(4)) {
      this[k]?.stop();
      this[k] = B.line(sys, 'sonnet');
      this[k].meter = new Meter(640, 0.05);
    }
    return this[k];
  }
  async ask(kind, img) {
    const L = this.line(kind),
      r = await L.send([
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img } },
        { type: 'text', text: '今の画面' },
      ]);
    if (!r.ok) return null;
    L.meter.real(r.total);
    return r.text
      .trim()
      .split('\n')[0]
      .split(/[|｜]/)
      .map((x) => x.trim());
  }
  verdict(v) {
    // one sign of another player closes the door for a minute; after that it takes two clean looks to open it
    const now = Date.now(),
      m = ['solo', 'versus'].includes(v?.[0]) ? v[0] : 'unclear';
    if (m === 'versus') {
      this.lock = now + 60e3;
      this.solo = 0;
      this.guess = null;
    } else if (m === 'solo') this.solo++;
    else this.solo = 0;
    this.mode = m === 'solo' && (now > this.lock || this.solo >= 2) ? 'solo' : m === 'solo' ? 'unclear' : m;
    if (this.mode !== 'solo') this.guess = null;
    this.phase = v?.[1] || 'other';
    const r = +(v?.[2] || 0);
    if (r !== this.round) {
      this.round = r;
      this.guess = null;
    }
  }
  due(sig) {
    if (this.busy) return false;
    const t = Date.now() - this.at;
    return (
      t > (this.mode === 'solo' ? 30e3 : this.mode === 'versus' ? 45e3 : 12e3) ||
      (this.phase === 'playing' && this.mode === 'solo' && !this.guess && t > 4000)
    );
  }
  async check(shot, big) {
    // big(): a sharp picture for the guess
    if (this.busy || !shot) return;
    this.busy = true;
    this.at = Date.now();
    try {
      const v = await this.ask('judge', shot);
      this.verdict(v);
      this.trace('judge ' + JSON.stringify(v) + ' → ' + this.mode);
      if (this.mode === 'solo' && this.phase === 'playing' && !this.guess) {
        const p = await big(),
          g = p && (await this.ask('guess', p));
        if (g && this.mode === 'solo') {
          const [land, area, sure, other, why] = g;
          this.guess = { land, area, sure: +sure || 0, other, why };
          this.trace('guess ' + JSON.stringify(g));
        }
      }
    } catch {
      this.mode = 'unclear';
    } finally {
      this.busy = false;
    }
  }
  note(text) {
    // what she is told; the full version only when it is new or the user talks about the place
    let n;
    if (this.mode !== 'solo')
      n =
        this.mode === 'versus'
          ? '相手は GeoGuessr で、ほかの人と対戦中。教えたらずるになるので、国、場所、手がかりの話は、聞かれても絶対にしない。「対戦中はだめ」と笑って断って、応援や雑談だけする'
          : '相手は GeoGuessr を開いているが、一人用かどうか、まだ分からない。国や場所や手がかりの話は、まだしない';
    else if (this.phase === 'result') n = 'GeoGuessr の一人用で、答え合わせの画面。画像の結果を見て、当たり外れに思いきり反応する';
    else if (!this.guess) n = 'GeoGuessr の一人用で一緒に遊んでいる。まだ考え中なので、国は言い切らない';
    else {
      const g = this.guess;
      n = `GeoGuessr の一人用で一緒に推理して遊んでいる。あなたの読み：${g.land}、${g.area}（自信${g.sure}パーセント、次の候補は${g.other}）。手がかり：${g.why}。いきなり答えは言わず、まず手がかりを一つだけ、気づいたように話す。どこだと思うか聞かれたら、はっきり予想を言って、相手の予想と勝負する。会話はふだんどおり短く`;
    }
    if (n === this.told && !PLACE.test(text || '')) return '';
    this.told = n;
    return n;
  }
  stop() {
    this.judgeL?.stop();
    this.guessL?.stop();
    this.judgeL = this.guessL = null;
  }
}
module.exports = { Geo };
