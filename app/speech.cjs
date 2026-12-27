'use strict';
// speech.cpp (MIT, one program for voices and ears on any graphics card) as a helper process: requests go in as lines, sound or text comes back. iro.cjs speaks with it, ears.cjs listens with it.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'); let first = () => {}; try { first = require('./first.cjs'); } catch { /* not in the public copy */ }
const HOME = process.env.KAIWA_SPEECH || (process.env.KAIWA_HOME ? path.join(process.env.KAIWA_HOME, 'speech') : path.join(os.homedir(), 'kaiwa-speech')), EXE = path.join(HOME, 'app/speech.exe'), PERCH = path.join(__dirname, 'perch.exe');
class Speech { // one model in one process
  constructor(model, args = () => []) { this.model = path.join(HOME, 'models', model); this.args = args; this.up = false; this.fails = 0; this.jobs = new Map(); this.seq = 0; this.note = () => {}; }
  can() { return fs.existsSync(EXE) && fs.existsSync(this.model); }
  on() {
    if (this.up) return Promise.resolve(true); if (this.starting) return this.starting; if (!this.can() || (this.fails > 2 && Date.now() - this.fellAt < 10 * 60e3 /* after a rest it gets another chance */)) return Promise.resolve(false);
    return this.starting = new Promise((ok) => {
      const p = this.proc = spawn(EXE, ['worker', this.model, ...this.args()], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], cwd: path.dirname(EXE) }), t = setTimeout(() => { ok(false); try { p.kill(); } catch { /* gone */ } }, 90e3); let b = ''; first(p.pid);
      p.stdin.on('error', () => {}); p.on('error', () => ok(false)); p.on('exit', () => { clearTimeout(t); if (this.proc === p) { this.proc = null; this.fails++; this.fellAt = Date.now(); this.up = false; this.note(false); } ok(false); if (this.proc === null || this.proc === p) { for (const j of this.jobs.values()) j.end({ type: 'error', gone: true }); this.jobs.clear(); } });
      p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { b += d; let i, at = 0; while ((i = b.indexOf('\n', at)) >= 0) { const l = b.slice(at, i); at = i + 1; if (this.proc !== p || !l) continue; let m; try { m = JSON.parse(l); } catch { continue; }
        if (m.type === 'ready') { clearTimeout(t); this.up = true; this.card = m.model?.device !== 'CPU'; if (process.platform === 'win32' && fs.existsSync(PERCH)) spawn(PERCH, ['first', '4', String(p.pid)], { windowsHide: true, stdio: 'ignore' }).on('error', () => {}); this.note(true); ok(true); } else if (m.type === 'fatal') { clearTimeout(t); this.why = m.error?.message; ok(false); }
        else { const j = this.jobs.get(m.id); if (!j) continue; if (m.type === 'chunk') j.piece?.(Buffer.from(m.pcm, 'base64')); else if (m.type !== 'progress') { this.jobs.delete(m.id); j.end(m); } } } b = b.slice(at); });
    }).finally(() => { this.starting = null; });
  }
  put(o) { try { this.proc?.stdin.write(JSON.stringify(o) + '\n'); } catch { /* gone */ } }
  ask(o, { sound = null, piece = null, live = null, ms = 15e3 } = {}) { // sound: 16-bit mono that goes with the question. Always answers: { type: 'end' | 'error' | 'cancelled', … }
    if (!this.up) return Promise.resolve({ type: 'error', gone: true }); const id = 'k' + (++this.seq);
    return new Promise((r) => { const eye = live && setInterval(() => { if (!live()) { clearInterval(eye); this.put({ type: 'cancel', id }); } }, 40), t = setTimeout(() => { this.put({ type: 'cancel', id }); this.jobs.delete(id); clearInterval(eye); r({ type: 'error', late: true }); }, ms);
      this.jobs.set(id, { piece, end: (m) => { clearInterval(eye); clearTimeout(t); r(m); } }); if (sound) this.put({ type: 'chunk', id, seq: 0, pcm: sound.toString('base64') }); this.put({ ...o, id }); });
  }
  off() { const p = this.proc; this.up = false; this.proc = null; for (const j of this.jobs.values()) j.end({ type: 'error', gone: true }); this.jobs.clear(); if (p) try { p.kill(); } catch { /* gone */ } }
}
module.exports = { Speech, HOME, EXE };
