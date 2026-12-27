'use strict';
// Did it really happen? After an order she looks at the PC itself, while she is already talking, so it costs him no time.
// Things that can safely be done twice get one second try. She only speaks up when it still is not so.
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
const WAIT = { place: 450, media: 500, appvol: 400, open: 900, go: 500 };
class Proof {
  constructor({ pcs, music, hands, jobs, hers = () => '', dry = false }) { Object.assign(this, { pcs, music, hands, jobs, hers, dry }); }
  can(o) { return !!o && o.do in WAIT && !(this.dry && /^(?:open|go)$/.test(o.do)); }
  async look(o) { // true = it is so, false = it is not, null = cannot be told
    if (o.do === 'place') {
      if (!o.id) return null; await this.pcs.fresh(0); const w = this.pcs.list.find((x) => x.id === o.id); if (!w) return null; const alone = w.mons < 2;
      switch (o.to) {
        case 'monleft': return alone ? null : w.mon === 0; case 'monright': return alone ? null : w.mon === w.mons - 1; case 'monmid': return w.mons < 3 ? null : w.mon === 1; case 'monmain': return alone ? null : w.main;
        case 'left': return w.state !== 'min' && w.l < 12 && w.r < 70; case 'right': return w.state !== 'min' && w.l > 30 && w.r > 88; case 'max': return w.state === 'max'; case 'min': return w.state === 'min'; default: return null;
      }
    }
    if (o.do === 'media') { if (!/^(?:pause|resume)$/.test(o.key) || !o.on_) return null; await this.music.tick(); const x = this.music.list.find((y) => y.app === o.on_); return x ? !!x.on === (o.key === 'resume') : null; }
    if (o.do === 'appvol') { if (o.now == null || !o.exe || o.dial || 'mute' in o || this.music.ducked || this.music.rising) return null; const x = (await this.music.reach.mix()).find((y) => y.exe === o.exe); return x ? Math.abs(x.vol - o.now) <= 2 : null; }
    if (o.do === 'open' || o.do === 'go') return !!(await this.hands.window(o.what, this.hers()));
    return null;
  }
  async twice(o) { // only what does no harm when it is done again
    if (o.do === 'place') await this.jobs.k.reach.place(o.id, o.to); else if (o.do === 'media') await this.jobs.media({ ...o }); else if (o.do === 'appvol') await this.music.reach.mixset(o.exe, o.now); else return false; return true;
  }
  async prove(o) { // → { ok, again }
    if (!this.can(o)) return { ok: null }; let ok = false; for (const ms of /^(?:open|go)$/.test(o.do) ? [WAIT[o.do]] : [120, 180, 250, 350]) { await zz(ms); ok = await this.look(o); if (ok !== false) break; } // seen once is enough: if it changes after that, he did it himself
    if (/^(?:open|go)$/.test(o.do)) { for (let i = 0; i < 22 && ok === false; i++) { await zz(500); ok = await this.look(o); } return { ok, slow: true }; } // a program may take its time
    if (ok !== false) return { ok };
    if (!await this.twice(o)) return { ok: false }; await zz(WAIT[o.do] + 250); return { ok: await this.look(o), again: true };
  }
}
module.exports = { Proof };
