'use strict';
// When she wants attention, and when she leaves him alone. Only from the clock and from how long keyboard and mouse have been still: no Claude, no cost, and nothing about what he types.
const EVERY = { some: [15, 26], lots: [6, 12] }, MIN = 60e3; // minutes without a word or a pat before she comes asking
class Needy {
  constructor({ now = Date.now, rnd = Math.random } = {}) { Object.assign(this, { now, rnd }); this.flow = 0; this.last = now(); this.tick = 0; this.step = 0; this.asked = 0; this.shrug = 0; this.still = 0; this.came = 0; this.plan(); }
  plan() { this.r = this.rnd(); }
  /* every few seconds: how long his hands have been still. Says 'back' once when he returns after a while */
  seen(ms) {
    if (!Number.isFinite(ms)) return ''; const t = this.now(), dt = Math.min(30e3, t - (this.tick || t)); this.tick = t; const was = this.still; this.still = ms; this.flow += ((ms < 6e3 ? 1 : 0) - this.flow) * (1 - Math.exp(-dt / 150e3));
    if (ms > 4 * MIN) { this.flow = 0; this.step = 0; } if (was > 10 * MIN && ms < 6e3) { this.last = t; this.step = 0; this.shrug = 0; if (t - this.came > 30 * MIN) { this.came = t; return 'back'; } } return '';
  }
  locked(deep) { return deep || this.flow > .6; } // busy hands for minutes on end, or a program that asks for a clear head
  /* he spoke, patted, pressed: true if it was the answer to her asking */
  touch(at = this.now()) { if (at <= this.last) return false; const glad = this.step > 0 && at - this.asked < 50e3; this.last = at; this.step = 0; this.shrug = 0; this.plan(); return glad; }
  /* what she does now: '' most of the time, then 'wave', 'ask', and 'sulk' if nobody looks */
  due({ how = 'some', deep = false, quiet = false, call = false } = {}) {
    const e = EVERY[how], t = this.now(); if (!e || quiet || this.still > 3 * MIN) { this.step = 0; return ''; } const busy = this.locked(deep);
    if (this.step === 1 && t - this.asked > 14e3) { if (busy || call) { this.rest(t); return ''; } this.step = 2; this.asked = t; return 'ask'; } // he is in the middle of something: one wave was enough
    if (this.step === 2 && t - this.asked > 45e3) { this.rest(t); return 'sulk'; } if (this.step) return '';
    if (t - this.last < (e[0] + (e[1] - e[0]) * this.r) * MIN * (busy ? 2.6 : 1) * (1 + Math.min(3, this.shrug) * .6)) return ''; this.step = 1; this.asked = t; return 'wave';
  }
  rest(t) { this.step = 0; this.last = t; this.shrug++; this.plan(); }
}
module.exports = { Needy };
