'use strict';
// Notices when a long turn of Claude Code on this PC is over. It only follows the log Claude Code writes anyway: no hook, no change to its settings, and nothing of the text leaves this file unless he asks what it said.
const fs = require('fs'), path = require('path'), os = require('os'), DIR = process.env.KAIWA_CODER || path.join(os.homedir(), '.claude', 'projects'), LOG = /^[^\\/]+[\\/][0-9a-f-]{36}\.jsonl$/i;
class Coder {
  constructor({ dir = DIR, end = () => {}, rest = 6000, long = 60e3 } = {}) { Object.assign(this, { dir, end, rest, long, s: new Map(), want: false }); }
  start() { if (this.w || !fs.existsSync(this.dir)) return; try { this.w = fs.watch(this.dir, { recursive: true }, (e, f) => { if (f && LOG.test(f)) this.look(path.join(this.dir, f)); }); this.w.on('error', () => this.stop()); this.w.unref?.(); } catch { this.w = null; } }
  stop() { this.w?.close(); this.w = null; for (const x of this.s.values()) clearTimeout(x.t); this.s.clear(); }
  look(f) { // only what is new since the last look; of a log that is seen for the first time, the last piece
    let n; try { n = fs.statSync(f).size; } catch { return; } let x = this.s.get(f); if (!x) this.s.set(f, x = { f, at: Math.max(0, n - 3e5), from: 0, busy: false, text: '', done: 0, half: '', first: n > 3e5 }); if (n <= x.at) { if (n < x.at) x.at = n; return; }
    const b = Buffer.alloc(Math.min(n - x.at, 4e6)); try { const h = fs.openSync(f, 'r'); fs.readSync(h, b, 0, b.length, n - b.length); fs.closeSync(h); } catch { return; } x.at = n; const l = (x.half + b.toString('utf8')).split('\n'); x.half = l.pop().slice(-2e5); if (x.first && l.length) l.shift(); x.first = false; for (const y of l) { let m; try { m = JSON.parse(y); } catch { continue; } this.line(x, m); }
  }
  line(x, m) {
    if (m.isSidechain || m.isMeta || !/^(?:user|assistant)$/.test(m.type)) return; const c = m.message?.content, when = Date.parse(m.timestamp) || Date.now(); if (m.cwd) x.cwd = path.basename(m.cwd);
    if (m.type === 'user') { if (!x.busy) { x.busy = true; x.from = when; } x.asks = false; clearTimeout(x.t); return; }
    if (!x.busy) { x.busy = true; x.from = when; } if (Array.isArray(c)) { const t = c.filter((y) => y.type === 'text').map((y) => y.text).join('\n').trim(); if (t) x.text = t; if (c.some((y) => y.type === 'tool_use' && /^(?:AskUserQuestion|ExitPlanMode)$/.test(y.name))) { x.asks = true; this.over(x, when, 'ask'); return; } }
    if (m.message?.stop_reason === 'end_turn') this.over(x, when, 'end');
  }
  over(x, when, kind) { clearTimeout(x.t); if (Date.now() - when > 60e3) { if (kind === 'end') { x.busy = false; x.done = when; } return; } /* old news */ x.t = setTimeout(() => { if (kind === 'end') { x.busy = false; x.done = when; } const ms = when - x.from, want = this.want; if (want || ms >= this.long || kind === 'ask') { this.want = false; this.end({ kind, min: Math.round(ms / 60e3), name: this.many() ? x.cwd || '' : '', want }); } }, this.rest); x.t.unref?.(); }
  many() { return [...this.s.values()].filter((x) => x.busy || Date.now() - x.done < 36e5).length > 1; }
  latest() { if (!this.s.size) { try { const l = fs.readdirSync(this.dir).flatMap((d) => { try { return fs.readdirSync(path.join(this.dir, d)).filter((f) => /^[0-9a-f-]{36}\.jsonl$/i.test(f)).map((f) => path.join(this.dir, d, f)); } catch { return []; } }).map((f) => ({ f, t: fs.statSync(f).mtimeMs })).sort((a, b) => b.t - a.t)[0]; if (l) this.look(l.f); } catch { /* no logs */ } } return [...this.s.values()].sort((a, b) => (b.busy - a.busy) || Math.max(b.done, b.from) - Math.max(a.done, a.from))[0] || null; }
  how() { const x = this.latest(); if (!x) return ['ccnone']; if (x.asks) return ['ccask', '']; if (x.busy && Date.now() - fs.statSync(x.f).mtimeMs < 15 * 60e3) { const n = Math.round((Date.now() - x.from) / 60e3); return ['ccbusy', n > 1 ? `もう${n}分くらい` : 'さっき始めたところ']; } return x.done && Date.now() - x.done < 12 * 36e5 ? ['ccdid', Date.now() - x.done < 90e3 ? 'ちょうど今' : Date.now() - x.done < 36e5 ? `${Math.round((Date.now() - x.done) / 60e3)}分前に` : 'けっこう前に'] : ['ccnone']; }
}
module.exports = { Coder };
