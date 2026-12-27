'use strict';
// What is still open between them: things he was about to do, and whether it is still natural to ask.
// Cooking is worth a question for the rest of the day, a visit for a few days, an interview for weeks. She asks once at most. After that it is only a memory.
const fs = require('fs'), path = require('path');
const HOUR = 36e5, DAY = 24 * HOUR, WINDOW = { 1: 9 * HOUR, 2: 3 * DAY, 3: 21 * DAY };
const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const since = (ms) => { const h = ms / HOUR, d = Math.round(ms / DAY); return h < 0.3 ? 'ついさっき' : h < 1.5 ? 'さっき' : h < 10 ? '何時間か前' : h < 20 ? 'けっこう前' : d <= 1 ? '昨日' : d < 7 ? `${NUM[d]}日前` : d < 11 ? '一週間前' : d < 25 ? '二、三週間前' : d < 50 ? 'ひと月くらい前' : '何か月か前'; };
const gapWord = (ms) => { const h = ms / HOUR, d = Math.round(ms / DAY); return h < 0.3 ? 'さっき切ったばかりで、またかかってきた' : h < 3 ? 'さっき話したばかり' : h < 20 ? '何時間かぶり' : d <= 1 ? '昨日ぶり' : d < 7 ? `${NUM[d]}日ぶり` : d < 11 ? '一週間ぶり' : d < 25 ? '二、三週間ぶり' : d < 50 ? 'ひと月ぶり' : '何か月かぶり'; };
class Threads {
  constructor({ dir, now = Date.now, max = 24 }) { this.file = path.join(dir, 'threads.json'); this.now = now; this.max = max; try { this.list = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.list = []; } }
  save() { require('./datafiles.cjs').write(this.file, JSON.stringify(this.list, null, 1)); }
  phase(x) { // ahead = still to come, fresh = natural to ask, left = he said he would be right back and never was, over = only a memory
    if (x.done) return 'over'; const n = this.now(), late = n - x.due; if (late < 0) return 'ahead'; if (x.asked) return 'over'; if (late <= WINDOW[x.big]) return 'fresh'; return x.back && n - x.said > 1.5 * DAY && n - x.said < 90 * DAY ? 'left' : 'over';
  }
  open() { return this.list.filter((x) => /^(?:ahead|fresh)$/.test(this.phase(x))); }
  /* what she may start a call with: one thing at most, the biggest first */
  pick() {
    const l = this.list.map((x) => ({ x, p: this.phase(x) })), n = this.now(), top = (p) => l.filter((y) => y.p === p).sort((a, b) => b.x.big - a.x.big || b.x.due - a.x.due)[0]?.x; let x;
    if ((x = top('fresh'))) return { x, line: `相手は${since(n - x.said)}「${x.t}」と言っていた。もう終わったはずで、どうだったかはまだ聞いていない。聞くなら今、一度だけ` };
    if ((x = top('left'))) return { x, line: `相手は${since(n - x.said)}「${x.t}」と言って、すぐ戻るはずだったのに、それっきりだった。どうだったかは、もうまじめに聞かない。待たされたことを、一度だけ冗談にしていい` };
    x = l.filter((y) => y.p === 'ahead' && (y.x.big > 1 ? y.x.due - n < 1.5 * DAY : y.x.due - n < 4 * HOUR) && !y.x.wished).map((y) => y.x)[0]; if (x) return { x, line: `相手はこのあと「${x.t}」がある。まだ終わっていないので、どうだったかは聞かない。触れてもいいし、触れなくてもいい`, ahead: true };
    return null;
  }
  used(x, ahead) { const y = this.list.find((z) => z.id === x?.id); if (!y) return; if (ahead) y.wished = true; else y.asked = true; this.save(); }
  /* the lines she wrote at the end of a call */
  read(text) {
    const n = this.now(); let k = 0; for (const l of String(text || '').split('\n')) {
      let m; if ((m = /^\s*済\s*[|｜]\s*([0-9０-９]+)/.exec(l))) { const x = this.told?.[+m[1].normalize('NFKC') - 1]; if (x) { x.done = true; k++; } continue; }
      if (!(m = /^\s*続き\s*[|｜]([^|｜]+)[|｜]\s*([0-9０-９.．]+)[^|｜]*[|｜]\s*([1-3１-３])[^|｜]*(?:[|｜]\s*(.*))?$/.exec(l))) continue;
      const t = m[1].replace(/[〔〕「」]/g, '').trim().slice(0, 40), h = Math.min(24 * 400, Math.max(0, parseFloat(m[2].normalize('NFKC')) || 0)), big = +m[3].normalize('NFKC'), old = this.list.find((x) => !x.done && x.t === t); if (!t) continue;
      const o = { id: old?.id || `${n}-${k}`, t, said: n, due: n + h * HOUR, big, ...(/戻|back/.test(m[4] || '') && { back: true }) }; if (old) Object.assign(old, o, { asked: false }); else this.list.push(o); k++;
    }
    this.list = this.list.filter((x) => n - x.due < 120 * DAY && !(x.done && n - x.due > 7 * DAY)).slice(-this.max); if (k) this.save(); return k;
  }
  ask() { // added to the request for the diary line
    this.told = this.open(); return `\n日記の次の行から、相手がこれからすること（まだ結果を聞いていないこと）があれば、一つ一行で書く。なければ書かない。二つまで。
続き|すること（短く。誰と何を）|今から何時間後に終わりそうか（数字だけ。来週の金曜なら168のように）|大事さ（1＝ご飯や買い物、2＝遊びや旅行や約束、3＝試験や面接や病院）|すぐ戻ると言って切ったなら「戻る」
いつもの習慣、したいだけのこと、あなたの用事、パソコンの操作は書かない。${this.told.length ? `\n前からの続き：${this.told.map((x, i) => `${i + 1}「${x.t}」`).join('、')}。この中で、もう話が済んだものは「済|番号」と書く。まだ済んでいないものは、もう一度書かない。` : ''}`;
  }
}
module.exports = { Threads, since, gapWord, DAY, HOUR };
