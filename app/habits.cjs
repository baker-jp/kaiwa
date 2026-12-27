'use strict';
// She gets used to him. When he corrects her, a quiet helper writes down what he had meant and in which situation; when he teaches her a phrase, she keeps it as it is.
// It is only ever a hint for Claude ("last time, he meant..."), never a fixed rule: the situation decides, and a hint that turns out wrong fades.
const fs = require('fs'), path = require('path');
const plain = (s) => String(s || '').normalize('NFKC').replace(/[^ぁ-んァ-ヶー一-龯々A-Za-z0-9]/g, '').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/^(?:えーっ?と|えっと|あの|じゃあ|ねえ|ちょっと|いや|違う|ちがう)+/, '');
const grams = (s) => { const p = plain(s), o = new Set(); for (let i = 0; i < p.length - 1; i++) o.add(p.slice(i, i + 2)); if (p.length === 1) o.add(p); return o; };
const alike = (a, b) => { const x = grams(a), y = grams(b); if (!x.size || !y.size) return 0; let n = 0; for (const g of x) if (y.has(g)) n++; return Math.max(2 * n / (x.size + y.size), y.size > 2 && n / y.size > 0.85 ? 0.8 : 0); }; // the phrase inside a longer sentence counts too
const JUDGE = `ある人が、声で動く友だちに頼みごとをした。友だちは一度まちがえて、その人が言い直した。次に同じことが起きないように、覚えておくことがあるかを決める。
出力は一行だけ。
覚えることがある時：L|その人が使った言い方（短く）|その時の場面（短く。曲名、題名、人の名前は書かない）|本当にしてほしかったこと（短く）
覚えることがない時：-
- 言い方と、してほしかったことの間に、この人のくせが見える時だけ書く。
- 頼みがいくつも続いた長い文は - 。覚える言い方は、一つの頼みの短い言葉だけ。
- 数、時間、名前、書く文、曲を言い直しただけなら - 。それは中身が変わっただけで、言い方のくせではない。
- ただの聞きまちがい、その人の気が変わっただけ、一度きりの話、友だちの失敗（やり方が悪かっただけ）なら - と書く。
- 言い直しから分かることだけを書く。想像で足さない。
例：
場面：音楽が流れている。言ったこと：「ちょっと静かにして」。友だちがしたこと：音楽を止めた。言い直し：「違う、小さくするだけ」。その後したこと：音楽の音量を下げた
L|ちょっと静かにして|音楽が流れている時|止めないで、音量だけ下げる
場面：ブラウザーが前にある。言ったこと：「アンキ開いて」。友だちがしたこと：Ankiを開いた。言い直し：「いや、やっぱりスポティファイ」。その後したこと：Spotifyを開いた
-`;
// The same thing done again with another number, text or song: only the content was wrong, so there is nothing to learn about how he talks.
const bones = (x) => String(x).normalize('NFKC').replace(/「[^」]*」/g, '「」').replace(/[0-9〇一二三四五六七八九十百]+/g, '#').replace(/^.*(をかけた)$/, '$1');
const sameWork = (was, now) => { const l = was.map(bones).filter((x) => /メモ|リスト|タイマー|予定|アラーム|起こ|書い|かけた|検索|調べ/.test(x)); return l.length > 0 && now.map(bones).some((x) => l.includes(x)); };
class Habits {
  constructor({ dir, now = Date.now, max = 80 }) { this.file = path.join(dir, 'habits.json'); this.now = now; this.max = max; this.used = null; try { this.list = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.list = []; } }
  save(soft) { const s = JSON.stringify(this.list, null, 1); if (soft) return void require('./datafiles.cjs').write(this.file, s); /* in the middle of talk a full disk is told, not thrown */ const t = this.file + '.tmp'; fs.writeFileSync(t, s); fs.renameSync(t, this.file); }
  add({ say, when = '', want, taught = false }) { // the same phrase in the same situation is one habit, and the newest word counts
    const cap = (s, n) => String(s || '').replace(/[〔〕\n|｜]/g, ' ').trim().slice(0, n); say = cap(say, 40).replace(/^「(.*)」$/, '$1'); when = cap(when, 40).replace(/^(?:なし|-|いつでも)$/, ''); want = cap(want, 80); if (plain(say).length < 2 || !want) return null;
    const old = this.list.find((x) => alike(x.say, say) > 0.75 && (taught || alike(x.when, when) > 0.5 || (!x.when && !when))); if (old) { const same = alike(old.want, want) > 0.6; Object.assign(old, { say, when: when || old.when, want, n: same ? old.n + 1 : 1, taught: taught || old.taught, at: this.now() }); this.save(true); return old; }
    const x = { say, when, want, n: 1, ...(taught && { taught: true }), at: this.now() }; this.list.push(x); if (this.list.length > this.max) { const w = this.list.filter((y) => !y.taught).sort((a, b) => a.n - b.n || a.at - b.at)[0] || this.list[0]; this.list = this.list.filter((y) => y !== w); } this.save(true); return x;
  }
  find(text, max = 2) { return this.list.map((x) => ({ x, s: alike(text, x.say) })).filter((y) => y.s >= (y.x.taught ? 0.55 : y.x.n > 1 ? 0.62 : 0.75)).sort((a, b) => b.s - a.s || b.x.n - a.x.n).slice(0, max).map((y) => y.x); }
  hint(text) { // one line for Claude, or ''
    const l = this.find(text); this.used = l.length ? { l, at: this.now() } : null; return l.length ? `この人のくせ：${l.map((x) => (x.taught ? `「${x.say}」は「${x.want}」という意味だと教わった` : `${x.n > 1 ? '前に' : '一度だけ、'}「${x.say}」と言った時${x.when ? `（${x.when}）` : ''}は、${x.want}、が正解だった`)).join('。')}。今の場面に合う時だけ使う` : '';
  }
  knows(text) { return this.list.some((x) => alike(text, x.say) >= 0.75); } // then no shortcut may answer before Claude has seen the hint
  wrong() { if (!this.used || this.now() - this.used.at > 45e3) return; for (const x of this.used.l) if (!x.taught && --x.n < 0) this.list = this.list.filter((y) => y !== x); this.used = null; this.save(true); } // the hint did not help
  drop(say) {
    const i = this.list.findIndex(x => x.say === say), at = i < 0 ? this.list.findIndex(x => alike(x.say, say) >= 0.8) : i;
    if (at < 0) return false;
    const x = this.list[at];
    this.trash?.put('habit', x.say, x, at);
    this.list.splice(at, 1); this.save(); return true;
  }
  clear() { this.list = []; this.save(); }
  /* what the helper is asked after a correction */
  ask({ scene, said, did, again, then }) { return `場面：${scene || '分からない'}。言ったこと：「${said}」。友だちがしたこと：${did || '何もしなかった'}。言い直し：「${again}」。その後したこと：${then || '何もしなかった'}`; }
  read(t) { const m = /^\s*L\s*[|｜]([^|｜\n]+)[|｜]([^|｜\n]*)[|｜]([^|｜\n]+)/m.exec(t || ''); return m ? { say: m[1].trim(), when: m[2].trim(), want: m[3].trim() } : null; }
}
const fits = (x) => plain(x.say).length > 1 && plain(x.say).length <= 18; // a habit is a short phrase, never a whole sentence
module.exports = { fits, Habits, JUDGE, alike, sameWork };
