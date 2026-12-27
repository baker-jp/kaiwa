'use strict';
// A local-day ledger. The Claude windows are account gauges, not per-request
// charges. Keep each last reading as well as the sum of today's increases.
const fs = require('fs'), path = require('path');
const valid = (kind, limit) => kind === 'off' || (['usd', 'h5', 'd7'].includes(kind) && Number.isFinite(limit) && limit >= .0001 && (kind === 'usd' || limit <= 100));
const units = n => Math.round(n * 1e9) / 1e9;
class Daily {
  constructor(now = Date.now) {
    this.now = now;
    this.kind = 'off';
    this.limit = 0;
    this.stage = 0;
  }
  open(dir, notify) {
    this.file = path.join(dir, 'daily-limit.json');
    this.notify = notify;
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (!valid(saved.kind, saved.limit)) throw Error('Invalid daily limit');
      this.kind = saved.kind;
      this.limit = saved.limit;
      const d = saved.day;
      if (!d?.last || ![d.usd, d.h5, d.d7].every(n => Number.isFinite(n) && n >= 0)) throw Error('Invalid usage');
      this.day = d;
    } catch (e) { if (e.code !== 'ENOENT') this.error = true; }
    this.calendar();
    this.update();
    return this;
  }
  calendar() {
    const d = new Date(this.now()), y = d.getFullYear(), m = d.getMonth(), n = d.getDate();
    const date = [y, m + 1, n].join('-');
    this.start = +new Date(y, m, n);
    this.end = +new Date(y, m, n + 1);
    if (this.day?.date === date) return;
    this.day = { date, usd: 0, h5: 0, d7: 0, last: {}, announced: 0, override: false };
    this.update();
    if (this.kind !== 'off' || this.pending || this.writing) this.changed();
    else if (this.notify) setImmediate(() => this.notify(this.status()));
  }
  get level() {
    if (this.file) {
      const t = this.now();
      if (t >= this.end || t < this.start) this.calendar();
    }
    return this.stage;
  }
  update() {
    const d = this.day, used = d[this.kind];
    this.stage = this.kind === 'off' || d.override ? 0 : used >= this.limit ? 2 : used >= units(this.limit * .8) ? 1 : 0;
  }
  configure(kind, limit) {
    if (!valid(kind, limit)) return false;
    this.calendar();
    this.kind = kind;
    this.limit = kind === 'off' ? 0 : limit;
    this.day.override = false;
    this.changed();
    return true;
  }
  override(on) {
    this.calendar();
    this.day.override = on === true && this.kind !== 'off';
    this.changed();
  }
  charge(usd) {
    if (!this.file || !Number.isFinite(usd) || usd <= 0) return;
    this.calendar();
    this.day.usd = units(this.day.usd + usd);
    this.changed();
  }
  windows(w) {
    if (!this.file) return;
    this.calendar();
    const d = this.day;
    for (const [kind, sample] of [['h5', w.five_hour], ['d7', w.seven_day]]) {
      const u = sample?.utilization;
      if (!Number.isFinite(u) || u < 0 || u > 1) continue;
      const value = units(100 * u), prev = d.last[kind];
      const raw = sample.resetsAt ?? sample.resets_at;
      const reset = Number(raw) || Date.parse(raw) || 0;
      if (prev && reset && reset < prev.reset) continue;
      if (prev && reset && reset === prev.reset && value < prev.value) continue;
      if (prev && value === prev.value && (!reset || reset === prev.reset)) continue;
      // When the provider identifies a new window, count from zero. Without
      // that signal a falling gauge is a new baseline, never a refund.
      const roll = prev?.reset && reset > prev.reset;
      if (prev) d[kind] = units(d[kind] + Math.max(0, value - (roll ? 0 : prev.value)));
      d.last[kind] = { value, reset: reset || prev?.reset || 0 };
      this.changed();
    }
  }
  notice() {
    const level = this.level;
    if (!level || level <= this.day.announced) return;
    this.day.announced = level;
    this.changed();
    return level === 1 ? 'そろそろ上限だから、軽いモードにするね。' : '今日の分、使い切ったよ。タイマーとかなら、まだ頼んでね。';
  }
  status() {
    const level = this.level, { usd, h5, d7, last, override } = this.day;
    return { kind: this.kind, limit: this.limit, level, override, usd, h5: last.h5 ? h5 : null, d7: last.d7 ? d7 : null, error: !!this.error };
  }
  changed() {
    this.update();
    // Enforce before another send, but keep disk and UI work out of the stream.
    if (!this.pending) this.pending = setImmediate(() => {
      this.pending = null;
      this.notify?.(this.status());
      this.persist();
    });
  }
  snapshot() {
    const { kind, limit, day } = this;
    return JSON.stringify({ kind, limit, day });
  }
  async persist() {
    if (this.writing) { this.again = true; return; }
    this.writing = true;
    do {
      this.again = false;
      const before = this.error;
      try {
        await fs.promises.writeFile(this.file + '.tmp', this.snapshot());
        await fs.promises.rename(this.file + '.tmp', this.file);
        this.error = false;
      } catch { this.error = true; }
      if (!!before !== !!this.error) this.notify?.(this.status());
    } while (this.again);
    this.writing = false;
  }
  // Only for process exit or a synchronous test restart.
  flush() {
    if (!this.pending && !this.writing) return;
    clearImmediate(this.pending);
    this.pending = null;
    try {
      fs.writeFileSync(this.file + '.exit', this.snapshot());
      fs.renameSync(this.file + '.exit', this.file);
      this.error = false;
    } catch { this.error = true; }
  }
}
module.exports = { Daily, daily: new Daily() };
