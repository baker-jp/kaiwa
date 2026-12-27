'use strict';
const { city, local, labels } = require('./cities.cjs');
const HOUR = 3600000;
function condition(code) {
  if ([0,1].includes(code)) return 'clear';
  if ([2,3,45,48].includes(code)) return 'clouds';
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return 'rain';
  if ([71,73,75,77,85,86].includes(code)) return 'snow';
  if ([95,96,99].includes(code)) return 'thunder';
}
function valid(w) {
  return w && Object.hasOwn(labels,w.kind) && Number.isInteger(w.temp) && Math.abs(w.temp) <= 90 && Number.isFinite(w.at);
}

class HerWeather {
  constructor({ load, save, publish, now = Date.now, base = process.env.KAIWA_WEATHER }) {
    this.now = now;
    this.save = save;
    this.publish = publish;
    this.lines = new WeakMap();
    this.base = process.env.KAIWA_NOCLOUD ? '' : 'https://api.open-meteo.com';
    if (base) this.base = /^http:\/\/127\.0\.0\.1:\d+$/.test(base) ? base : '';
    const cache = load('her-weather.json', {});
    this.next = Number.isFinite(cache?.next) ? cache.next : 0;
    this.saved = new Map(Object.entries(cache?.saved || {}).filter(([k,w]) => city(k) && valid(w)));
    this.id = '';
  }
  select(id) {
    this.id = city(id)?.id || '';
    if (this.id) {
      const p = city(this.id);
      this.names = ['そっちの方','そっちのほう','そっち','そちら',p.ja,p.name.replace(/\s/g,'').toLowerCase()];
      local(this.id, new Date(this.now())); // Warm the zone formatter outside the reply path.
    }
    this.tick();
    return this.id;
  }
  current() {
    const w = this.saved.get(this.id);
    return w && w.at <= this.now() && this.now() < w.at + 3 * HOUR ? w : null;
  }
  report(force = true) {
    const w = this.current();
    const key = this.id + '/' + w?.at + '/' + this.next;
    if (force || key !== this.last) {
      this.last = key;
      this.publish({ t:'sky', id:this.id, weather:w, next:this.next });
    }
  }
  persist() {
    this.save('her-weather.json', { next:this.next, saved:Object.fromEntries(this.saved) });
  }
  tick() {
    clearTimeout(this.timer);
    const now = this.now(), place = city(this.id);
    for (const [key,w] of this.saved) if (now - w.at >= 3 * HOUR) this.saved.delete(key);
    this.report(false);
    if (!place) return;
    if (!this.busy && this.base && now >= this.next) {
      // Reserve one global request, even on failure, city changes and restarts.
      this.next = now + HOUR;
      this.busy = true;
      this.update(place).catch(() => {}).finally(() => { this.busy = false; this.tick(); });
    }
    const expires = this.current()?.at + 3 * HOUR;
    const until = Math.min(now + 60000, this.next > now ? this.next : Infinity, expires > now ? expires : Infinity);
    this.timer = setTimeout(() => this.tick(), until - now);
    this.timer.unref();
  }
  async update(place) {
    this.persist();
    const url = new URL('/v1/forecast',this.base);
    url.search = new URLSearchParams({ latitude:place.lat.toFixed(1), longitude:place.lon.toFixed(1), current:'temperature_2m,weather_code' });
    const result = await fetch(url, { redirect:'error', signal:AbortSignal.timeout(4500) });
    if (!result.ok) return;
    const { current } = await result.json();
    if (!Number.isFinite(current?.temperature_2m)) return;
    const w = { kind:condition(current.weather_code), temp:Math.round(current.temperature_2m), at:this.now() };
    if (!valid(w)) return;
    this.saved.set(place.id,w);
    this.persist();
  }
  hint(line) {
    if (!this.id) return '';
    const w = this.current(), previous = this.lines.get(line);
    if (previous?.id === this.id && previous.kind === w?.kind &&
        (!w || Math.abs(previous.temp - w.temp) < 4)) return '';
    this.lines.set(line, {id:this.id, kind:w?.kind, temp:w?.temp});
    const d = local(this.id, new Date(this.now()));
    const sky = w ? '、' + labels[w.kind] + w.temp + '度' : '、天気不明';
    const cold = w && w.temp <= 8 && !(this.coldUntil > this.now());
    if (cold) this.coldUntil = this.now() + 6 * HOUR;
    return '〔あなたは' + city(this.id).ja + ' ' + (d.getMonth()+1) + '/' + d.getDate() + ' ' + d.time + sky +
      '。聞かれなければ天気の報告なし' + (cold ? '。たまに寒いとぼやく程度' : '') + '〕';
  }
  refersHere(where) {
    return !!this.id && this.names.includes(String(where).replace(/\s/g,'').toLowerCase());
  }
  answer(text) {
    if (!this.id) return;
    if (!/時|じ|度|天気|気温/.test(text)) return;
    const s = text.toLowerCase().replace(/[。、？！!?\s]/g,'').replace(/^(?:今|いま)/,'');
    const where = this.names.find(x => s.startsWith(x)) || '';
    const q = s.slice(where.length).replace(/^(?:の|は|って|で|今|いま)+/,'');
    if (where && /^(?:何時|なんじ)(?:なの|だっけ|ですか|かな)?$/.test(q)) {
      const d = local(this.id, new Date(this.now()));
      return 'こっちは' + d.getHours() + '時' + (d.getMinutes() ? d.getMinutes() + '分' : '') + 'だよ。';
    }
    if (!where && !/^(天気|気温)/.test(s)) return;
    if (!/^(?:天気|気温|何度)(?:は|って|を)?(?:どう|教えて|何度|どんな感じ|なの|ですか|どうなってる|調べて)?$/.test(q)) return;
    const w = this.current();
    if (!w) return '今は天気、わかんないな。';
    return 'こっちは' + (q.startsWith('天気') ? labels[w.kind] : w.temp + '度') + 'だよ。';
  }
}
module.exports = { HerWeather, condition };
