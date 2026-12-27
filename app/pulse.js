// Keeps an eye on how fluid she really is. Counts the pictures that were drawn, not the plan; when she gets slow it writes down why (only on this PC) and puts her right again.
export class Pulse {
  constructor(her, o) { this.her = her; this.o = o; this.n = 0; this.was = null; this.bad = this.good = 0; this.last = { n: 0, clock: 0, t: performance.now() }; this.cured = -1e9; this.told = -1e9; setInterval(() => this.look(), 1000); }
  look() {
    const h = this.her, now = performance.now(), n = (h.drawn || 0) - this.last.n, clock = (h.clock || 0) - this.last.clock, ms = now - this.last.t, where = h.ready ? this.o.where() : null; this.last = { n: h.drawn || 0, clock: h.clock || 0, t: now };
    if (!where || where !== this.was || ms > 5000) { this.was = where; this.bad = 0; this.skip = 3; return; } if (this.skip > 0) { this.skip--; return; } // just moved, just loaded or the PC slept
    const fps = Math.round(n / ms * 1000); this.fps = fps; if (fps >= 20) { this.bad = 0; if (++this.good > 60) this.step = 0; return; } this.good = 0; if (++this.bad < 3) return;
    const step = this.step || 0; if (this.bad === 3) this.tell(where, fps, clock, ms); if (this.bad === 3 && step < 1) { this.step = 1; this.o.first(); if (!clock) this.o.restart(where, false); } else if (this.bad >= 12 && step < 2 && now - this.cured > 120e3) { this.step = 2; this.cured = now; this.o.restart(where, true); this.bad = 0; }
  }
  async tell(where, fps, clock, ms) { if (performance.now() - this.told < 30e3) return; this.told = performance.now(); const x = await this.o.health().catch(() => null); this.o.tell({ mode: where, fps, clock, late: Math.round(ms - 1000), ...x }); }
}
