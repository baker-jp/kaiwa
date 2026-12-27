'use strict'; // Writes down what she really uses: every answer from Claude comes with its exact count, and with how full his plan is. Costs nothing, stays on this PC. Numbers only, never words.
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, none = () => ({ n: 0, fresh: 0, again: 0, out: 0, usd: 0 });
class Usage {
  constructor({ load, save, now = () => Date.now() }) { this.save = save; this.now = now; this.d = load('usage.json', { days: {}, calls: [] }); this.call = null; }
  get today() { const k = day(new Date(this.now())); return this.d.days[k] ||= { talk: none(), rest: none(), min: 0, said: 0, calls: 0 }; }
  add(talk, [new_, stored, again, out], usd) { for (const x of [this.today[talk ? 'talk' : 'rest'], this.call?.[talk ? 'talk' : 'rest']]) if (x) { x.n++; x.fresh += new_ + stored; x.again += again; x.out += out; x.usd += usd; } this.later(); }
  plan(l) { if (!l) return; const c = this.call; if (c) { for (const k of ['h5', 'd7']) if (l[k] != null) { c[k] ??= [l[k], l[k], 0]; if (l[k] > c[k][1]) c[k][2] += l[k] - c[k][1]; else if (l[k] < c[k][1]) c[k][2] += l[k]; /* the five hours began anew */ c[k][1] = l[k]; } } }
  sentence() { this.today.said++; if (this.call) this.call.said++; }
  begin(phone) { this.end(); this.call = { at: this.now(), phone: !!phone, said: 0, talk: none(), rest: none() }; this.today.calls++; }
  end() { const c = this.call; if (!c) return; this.call = null; c.min = Math.round((this.now() - c.at) / 6e3) / 10; this.today.min = Math.round((this.today.min + c.min) * 10) / 10; if (c.said) { this.d.calls.push(c); this.d.calls = this.d.calls.slice(-400); } this.flush(); }
  later() { this.t ||= setTimeout(() => this.flush(), 5000); this.t.unref?.(); }
  flush() { clearTimeout(this.t); this.t = null; for (const k of Object.keys(this.d.days).sort().slice(0, -400)) delete this.d.days[k]; this.save('usage.json', this.d); }
  view() { // what the settings show
    const f = (x) => ({ min: Math.round(x.min || 0), said: x.said, usd: x.talk.usd + x.rest.usd, talk: x.talk.usd, tokens: x.talk.fresh + x.rest.fresh, again: x.talk.again + x.rest.again, out: x.talk.out + x.rest.out }), days = Object.entries(this.d.days).sort().slice(-14).reverse().map(([d, x]) => ({ d, ...f(x) })), sum = (l) => l.reduce((a, x) => { for (const k of ['min', 'said', 'usd']) a[k] += x[k]; return a; }, { min: 0, said: 0, usd: 0 }), calls = this.d.calls.slice(-12).reverse().map((c) => ({ at: c.at, phone: c.phone, ...f(c), h5: c.h5?.[2] ?? null, d7: c.d7?.[2] ?? null })), old = this.now() - 7 * 864e5, wk = this.d.calls.filter((c) => c.at > old), all = Object.values(this.d.days).map(f);
    return { days, calls, all: sum(all), week: { min: Math.round(wk.reduce((a, c) => a + c.min, 0)), h5: wk.reduce((a, c) => a + (c.h5?.[2] || 0), 0), d7: wk.reduce((a, c) => a + (c.d7?.[2] || 0), 0), usd: wk.reduce((a, c) => a + c.talk.usd + c.rest.usd, 0) } };
  }
}
module.exports = { Usage };
