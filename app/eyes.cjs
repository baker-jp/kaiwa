'use strict';
// Words in a window that tells nothing about itself (games, remote desktops, old programs), read from its picture on this PC. ~200 ms, no cloud.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), EXE = path.join(__dirname, 'eyes.exe');
/* letters the reader mixes up count as the same */
const SAME = [['ニ', '二'], ['ロ', '口'], ['カ', '力'], ['エ', '工'], ['ー', '一'], ['ハ', '八'], ['夕', 'タ'], ['O', '0'], ['o', '0'], ['l', '1'], ['I', '1'], ['i', '1'], ['ヘ', 'へ'], ['リ', 'り'], ['ベ', 'べ'], ['ペ', 'ぺ'], ['ゃ', 'や'], ['ゅ', 'ゆ'], ['ょ', 'よ'], ['っ', 'つ'], ['ャ', 'ヤ'], ['ュ', 'ユ'], ['ョ', 'ヨ'], ['ッ', 'ツ']], MAP = new Map(SAME.map(([a, b]) => [a, b]));
const flat = (s) => [...String(s).normalize('NFKC')].map((c) => MAP.get(c) || c).join('').toLowerCase().replace(/[\s・.,、。:：;；_\-—~「」『』()（）[\]!！?？"'|/\\]/g, '');
const far = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
/* the line that carries these words; one wrong letter in four is forgiven, two equally good places are not a match */
function near(what, rows) {
  const w = flat(what); if (w.length < 1) return null; const l = rows.map((r) => { const f = flat(r.s); let d = 9; if (f === w) d = 0; else if (w.length > 1 && f.includes(w)) d = 0.05 + 0.25 * (1 - w.length / f.length); else if (w.length > 2) { const n = w.length; for (const k of [n - 1, n, n + 1]) for (let i = 0; i <= Math.max(0, f.length - k); i++) d = Math.min(d, far(w, f.slice(i, i + k)) / n + 0.02); } return { r, d }; }).filter((x) => x.d <= 0.36).sort((a, b) => a.d - b.d);
  return l[0] ? { ...l[0].r, twins: l.filter((x) => x.d <= l[0].d + 0.02).length } : null;
}
class Eyes {
  constructor() { this.wait = []; this.p = null; }
  get can() { return fs.existsSync(EXE); }
  ask(l, ms = 5000) { if (process.env.KAIWA_EYES) return Promise.resolve(require(process.env.KAIWA_EYES)(l)); if (!this.can) return Promise.resolve(null); if (!this.p) { const p = this.p = spawn(EXE, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); let b = ''; p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const x = b.slice(0, i); b = b.slice(i + 1); this.wait.shift()?.(x[0] === '!' || x === '?' ? null : x); } }); const gone = () => { if (this.p === p) { this.p = null; for (const f of this.wait.splice(0)) f(null); } }; p.on('error', gone); p.on('close', gone); p.stdin.on('error', () => {}); } clearTimeout(this.t); this.t = setTimeout(() => this.stop(), 120e3); this.t.unref?.(); return new Promise((r) => { const t = setTimeout(() => r(null), ms); this.wait.push((x) => { clearTimeout(t); r(x); }); this.p.stdin.write(l + '\n'); }); }
  async read(id) { const s = await this.ask('read\t' + id); return String(s || '').split('\u0002').filter(Boolean).map((x) => { const [l, t, r, b, ...n] = x.split('|'); return { l: +l, t: +t, r: +r, b: +b, s: n.join('|') }; }); }
  /* presses words in the picture: a click to the window alone; when nothing moves, once with the real mouse */
  async press(reach, id, row, before, yes = '') { const r = await reach.clickat(id, row, yes); if (r !== 'ok') return r; await new Promise((f) => setTimeout(f, 450)); const key = (l) => l.map((x) => flat(x.s)).join('|'), now = await this.read(id); if (key(now) !== key(before)) return 'ok'; return reach.clickat(id, row, 'hand' + yes); }
  stop() { try { this.p?.stdin.end(); } catch { /* closed */ } this.p = null; }
}
module.exports = { Eyes, near, flat };
