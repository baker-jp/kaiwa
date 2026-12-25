'use strict';
// Watching together. The page sends a small picture of the shared screen every two seconds and the sound of the video.
// The sound becomes text here on the PC, Japanese or English. the AI gets what is new, together with the title of what is open.
const E = require('./ears.cjs'),
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
const plain = (s) => s.replace(/[^ぁ-んァ-ヶー一-龯々A-Za-z0-9]/g, '');
const alike = (a, b) => {
  a = plain(a).toLowerCase();
  b = plain(b).toLowerCase();
  if (a.length < 3 || !b) return 0;
  let n = 0;
  for (let i = 0; i < a.length - 1; i++) if (b.includes(a.slice(i, i + 2))) n++;
  return n / (a.length - 1);
};
const INTRO =
  '〔相手が画面を見せている。二人で並んで一緒に見ているところ。\n- 画像は「今の画面」。四コマの時は、左上、右上、左下、右下の順に時間が進み、右下が今。\n- 「画面の音」は動画の中の人の声。相手の言葉ではない。英語の時もあるが、あなたは英語も全部わかる。話すのはいつもどおり日本語だけ。\n- 何の画面か、何が起きているか、どういう意味かを、相手に聞かない。タイトル、音、絵から自分で推理して、分かった前提で話す。「これ何？」「どういう状況？」「何見てるの？」は禁止。\n- 見えるものをそのまま説明しない。言うなら、つっこみ、予想、感想、冗談。\n- 相手に聞かれたら、画面の中身を使って、ちゃんと答える。\n- 〔そっと見る〕だけが届いたら、相手は黙って見入っている。せりふは書かず「-|今どんな場面か、二十字のメモ」とだけ書く。〔話してもいい〕の時も、たいていは「-」。となりの友だちなら思わず声が出る場面（オチ、どんでん返し、変なもの、つっこみどころ）の時だけ、二十字くらいまでの一言を「表情|せりふ」で書く。質問はしない〕';
const GLANCE = (hush, mins) => (hush ? '〔そっと見る〕' : `〔話してもいい${mins > 1 ? `（${mins}分ぶり）` : ''}〕`); // every half a minute or so
const BROWSER = / - (?:Helium|Google Chrome|Chromium|Microsoft\W*Edge|Brave|Mozilla Firefox|Opera|Vivaldi)$/;
class Watch {
  constructor({ hers, line, titles = async () => [], her = () => '' }) {
    // hers(): what she said lately, so her own voice in the computer's sound is not taken for the video
    this.on = this.sound = this.told = false;
    this.lines = [];
    this.jobs = new Set();
    this.shot = this.sent = null;
    this.last = 0;
    this.hers = hers;
    this.line = line;
    this.titles = titles;
    this.her = her;
    this.title = this.toldTitle = this.memo = '';
    this.tongue = '';
    this.surface = {};
    this.tv = new E.Listener({
      max: 9,
      start: () => {
        this.from = Date.now() - 300;
      },
      pause: (u) => {
        const from = this.from,
          to = Date.now(),
          j = this.read(u)
            .then((r) => {
              if (!this.on || !r || plain(r.text).length < 2 || alike(r.text, this.hers()) > 0.6) return;
              this.lines.push({ t: r.text, from, to, sent: false });
              if (this.lines.length > 80) this.lines.shift();
              this.last = Date.now();
              this.line(r.text);
            })
            .catch(() => {})
            .finally(() => this.jobs.delete(j));
        this.jobs.add(j);
      },
    });
  }
  async read(u) {
    // Japanese or English, whichever model is sure of what it hears
    const good = (r, x) => r && r.text && r.sure > x;
    let a = null,
      e = null;
    if (this.tongue === 'en') {
      e = await E.english(u);
      if (good(e, -0.2)) return e;
      a = await E.local(u);
      if (u.length < 16000 * 1.6 && e?.text && e.sure > -0.6 && a.sure < -0.12) return e;
    } else {
      a = await E.local(u);
      if (good(a, -0.22) || !E.hasEn()) return a.sure > -0.9 ? a : null;
      e = await E.english(u);
    }
    if (process.env.KAIWA_TRACE) console.log('heard', (u.length / 16000).toFixed(1) + 's', JSON.stringify([a?.sure, a?.text, e?.sure, e?.text]));
    if (good(e, -0.32) && e.sure > a.sure + 0.08) {
      this.tongue = 'en';
      return e;
    }
    if (good(a, -0.45)) {
      if (a.sure > -0.2) this.tongue = 'ja';
      return a;
    }
    return null;
  }
  begin(sound, surface = {}) {
    this.end();
    this.on = true;
    this.sound = sound;
    this.surface = surface;
    this.look();
    this.timer = setInterval(() => this.look(), 5000);
    this.timer.unref?.();
  }
  end() {
    clearInterval(this.timer);
    this.on = this.sound = this.told = false;
    this.lines = [];
    this.shot = this.sent = null;
    this.title = this.toldTitle = this.memo = this.tongue = '';
    this.tv.reset();
  }
  again() {
    this.told = false;
    this.sent = null;
    this.toldTitle = '';
  } // a new line to the AI has not seen anything yet
  async look() {
    // the title of the shared window or tab says more than any picture
    const l = (await this.titles().catch(() => [])).filter((x) => !x.small && x.title !== this.her());
    if (!this.on) return;
    const id = +(String(this.surface.label || '').match(/^window:(\d+)/)?.[1] || 0),
      w = id ? l.find((x) => x.id === id) : this.surface.kind === 'browser' ? l.find((x) => BROWSER.test(x.title)) : l[0];
    const t = (w?.title || '')
      .replace(BROWSER, '')
      .replace(/^\(\d+\)\s*/, '')
      .slice(0, 110);
    if (t) this.title = t;
  }
  feed(x) {
    if (this.on) {
      if (process.env.KAIWA_TRACE) {
        this.nf = (this.nf || 0) + 1;
        let m = 0;
        for (const v of x) m = Math.max(m, Math.abs(v));
        this.mx = Math.max(this.mx || 0, m);
        if (this.nf % 150 === 0) console.log('fed', this.nf, 'loudest', this.mx.toFixed(3), 'talking', this.tv.talking);
      }
      this.tv.feed(x);
    }
  }
  frame(m) {
    if (this.on && typeof m.data === 'string' && m.data.length < 2.5e6) {
      this.shot = { data: m.data, sig: m.sig || [], reel: !!m.reel, still: !!m.still, at: Date.now() };
      const f = this.want;
      if (f && m.asked) {
        this.want = null;
        f();
      }
    }
  }
  fresh(ask, ms = 700) {
    return new Promise((r) => {
      const t = setTimeout(() => {
        this.want = null;
        r();
      }, ms);
      this.want = () => {
        clearTimeout(t);
        r();
      };
      ask();
    });
  } // a picture of this very moment
  moved() {
    const a = this.shot?.sig,
      b = this.sent?.sig;
    if (!a) return 0;
    if (!b || b.length !== a.length) return 99;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s / a.length;
  }
  news() {
    return this.moved() > 5 || this.title !== this.toldTitle || this.lines.some((l) => !l.sent);
  }
  take(skip) {
    // what is new since the last time
    if (this.hide?.()) skip = true;
    const img = !skip && this.shot && this.moved() > 3 ? this.shot : null,
      l = this.lines.filter((x) => !x.sent);
    let t = '',
      room = 420;
    for (const x of [...l].reverse()) {
      const n = /[ぁ-ん一-龯]/.test(x.t) ? x.t.length : x.t.length * 0.3;
      if ((room -= n) < 0) break;
      t = `「${x.t}」` + t;
    }
    for (const x of l) x.sent = true;
    const intro = !this.told;
    this.told = true;
    const old = this.sent,
      ot = this.toldTitle,
      title = this.title !== ot && this.title;
    this.toldTitle = this.title;
    if (img) this.sent = img;
    const memo = intro && this.memo;
    return {
      image: img && { type: 'image/jpeg', data: img.data },
      text: [
        intro && INTRO,
        (img || t || title || memo) &&
          `〔${[title && `開いているもの：${title}`, memo && `ここまで：${memo}`, img && (img.reel ? '画像は、少し前から今までの四コマ' : '今の画面の画像つき'), t && '画面の音：' + t].filter(Boolean).join('。')}〕`,
      ]
        .filter(Boolean)
        .join('\n'),
      undo: () => {
        this.sent = old;
        this.toldTitle = ot;
        if (intro) this.told = false;
        for (const x of l) x.sent = false;
      },
    };
  }
  cut() {
    if (this.on && this.tv.talking) this.tv.cut();
  } // read the line so far while the user talks, so nobody waits for it later
  async heard(text, from, to) {
    // the microphone picked up the video itself, at the same moment
    if (!this.on || !this.sound || !plain(text)) return false;
    await Promise.race([Promise.all(this.jobs), wait(600)]);
    const near = this.lines.filter((x) => x.to > from - 400 && x.from < to + 400),
      l = near.map((x) => x.t).join('');
    return (
      (!!l && (alike(text, l) > 0.55 || plain(l).toLowerCase().includes(plain(text).toLowerCase()))) ||
      near.some((x) => x.to - x.from > 1100 && Math.abs(x.from - from - 300) < 450 && Math.abs(x.to - to) < 550)
    ); // the same words, or speech that starts and stops together with the video
  }
}
module.exports = { Watch, alike, GLANCE };
