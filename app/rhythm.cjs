'use strict';
// When he sleeps and when he gets up, learned without any AI: from when he is there at all, and from what he says in passing. She lives by the same clock, so one in the morning is not late when it is not late for him.
// Kept as numbers only. She asks when she does not know it yet or when something is off, at most once in a few days, and never when it is not the moment.
const HALF = 30 * 60e3, H = 36e5, DAY = 864e5, N = 48, SLEEP = 15; // half hours in a day; a night is seven and a half hours
const bin = (t) => { const d = new Date(t); return d.getHours() * 2 + (d.getMinutes() >= 30 ? 1 : 0); }, away = (a, b) => { const d = Math.abs(a - b) % N; return Math.min(d, N - d); };
const KAN = '〇一二三四五六七八九', num = (s) => { s = s.normalize('NFKC'); if (/^\d+$/.test(s)) return +s; const m = /^(二)?十([一二三四五六七八九])?$/.exec(s); return m ? (m[1] ? 20 : 10) + (m[2] ? KAN.indexOf(m[2]) : 0) : KAN.indexOf(s); };
const TIME = '(午前|午後|朝の?|昼の?|夕方の?|夜の?|夜中の?|深夜の?)?(\\d{1,2}|[一二三四五六七八九十]{1,3})時(半)?', UP = '(?:に|くらいに|ぐらいに|頃に|ごろに|過ぎに|すぎに|前に|くらい|ぐらい|頃|ごろ)?(?:やっと|ようやく|もう)?(?:起き|目が覚め|目ぇ覚め)', DOWN = '(?:(?:くらい|ぐらい|頃|ごろ)?まで(?:ずっと)?起きて|(?:に|くらいに|ぐらいに|頃に|ごろに|過ぎに|すぎに|くらい|頃|ごろ)?(?:やっと|ようやく)?(?:寝|ねた|布団|ベッド))';
const NOTNOW = /明日|あした|明後日|来週|今度|たら|だったら|起きられ|起きれ|起きない|起きなきゃ|起きよう|起きたい|起きる予定|起こして|って言|らしい|友達|彼|母|父|兄|姉|弟|妹|店長/, ALWAYS = /いつも|普段|ふだん|大体|だいたい|最近は|毎日/;
class Rhythm {
  constructor({ load, save, now = Date.now }) { this.now = now; this.save = save; this.d = load('rhythm.json', { on: [], said: [], asked: 0, first: 0 }); this.waits = 0; this.n = 0; this.odd = ''; this.calc = null; }
  keep() { this.calc = null; this.save('rhythm.json', this.d); }
  /* he is there: a sentence, a call, hands on the keyboard */
  here(t = this.now()) { this.d.first ||= t; const l = this.d.on, k = Math.floor(t / HALF); if (l.at(-1) === k) return; const q = l.at(-1); l.push(k); while (l.length && l[0] < k - 14 * N) l.shift(); this.back = q ? (k - q) * HALF : 0; this.keep(); }
  told(kind, t, usual) { this.d.said = [...this.d.said.filter((x) => this.now() - x.at < 14 * DAY && !(x.k === kind && this.now() - x.at < 10 * H)), { k: kind, b: bin(t), at: this.now(), ...(usual && { u: 1 }) }].slice(-20); this.waits = 0; this.keep(); }
  // The hour he means: "at two" said at eight in the evening is two in the afternoon or in the night. The one nearer to his usual hour, and not one at which he was already here.
  when(part, h, half, wake) { h = num(h); if (!(h >= 0 && h <= 24)) return null; const p = String(part || ''), opts = h > 12 || h === 0 || h === 24 ? [h % 24] : /午前|朝|夜中|深夜/.test(p) ? [h % 12] : /午後|昼|夕/.test(p) ? [h === 11 || h === 12 ? h : h + 12] : /夜/.test(p) ? [h < 6 ? h : (h + 12) % 24] : [h % 12, h % 12 + 12]; const n = this.now(), first = this.start(), c = opts.map((o) => { const d = new Date(n); d.setHours(o, half ? 30 : 0, 0, 0); let t = +d; while (t > n) t -= DAY; return t; }).filter((t) => n - t < 20 * H), ok = c.filter((t) => (wake ? t <= first + HALF : t <= first)); const u = this.usual(), near = u.sure ? (wake ? u.wake : u.sleep) : wake ? 20 : 6; return (ok.length ? ok : c).sort((a, b) => away(bin(a), near) - away(bin(b), near))[0] ?? null; }
  start() { const l = this.d.on; let i = l.length - 1; while (i > 0 && l[i] - l[i - 1] < 9) i--; return l.length ? l[i] * HALF : this.now(); } // when he turned up after the last long break
  hear(text) { // one of his sentences; true when it was about this
    const s = String(text || '').replace(/\s/g, ''), n = this.now(); this.here(n); this.n++; const asked = this.waits > 0; if (asked) this.waits--; let m;
    if (/(?:徹夜|オール(?:した|して|で)|寝てない|寝てねえ|一睡も)/.test(s) && !NOTNOW.test(s)) { this.night = n; this.waits = 0; return true; } if (NOTNOW.test(s)) return false; const usual = ALWAYS.test(s);
    if ((m = new RegExp(TIME + UP).exec(s))) { const t = this.when(m[1], m[2], m[3], true); if (t) { this.told('wake', t, usual); return true; } }
    if ((m = new RegExp(TIME + DOWN).exec(s))) { const t = this.when(m[1], m[2], m[3], false); if (t) { this.told('bed', t, usual); return true; } }
    if (/(?:今|いま|さっき|ついさっき|たった今)(?:やっと)?(?:起き|目が覚め)|寝起き|起きたばっか|起きたとこ/.test(s)) { this.told('wake', n - 20 * 60e3); return true; }
    if (/^(?:じゃあ?、?|もう|そろそろ|俺|私|僕|、)*(?:寝る(?:ね|わ|よ|から)?|寝ます|おやすみ(?:なさい)?|寝よ(?:う)?(?:かな|っと)?)[。、！!]*(?:また(?:ね|明日)|じゃあね|バイバイ)?/.test(s)) { this.told('bed', n + 20 * 60e3); return true; }
    if (/(?:i )?(?:just )?w(?:o|a)ke up/i.test(text) && (m = /\bat (\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)?/i.exec(text))) { const t = this.when(/^p/i.test(m[2] || '') ? '午後' : m[2] ? '午前' : '', m[1], false, true); if (t) { this.told('wake', t); return true; } }
    if (asked && (m = new RegExp('^(?:えっと|うーん|んー|今日は|俺は|私は|僕は|、)*' + TIME + '(?:くらい|ぐらい|頃|ごろ|過ぎ|すぎ|前)?(?:かな|だよ|だった|です|とか|、|。|$)').exec(s))) { const t = this.when(m[1], m[2], m[3], true); if (t) { this.told('wake', t); return true; } } return false;
  }
  /* what his days look like */
  usual() { // the seven and a half hours in which he is there the least, recent days first; what he says himself counts most
    if (this.calc && this.now() - this.calc.at < 10 * 60e3) return this.calc; const n = this.now(), A = new Array(N).fill(0), days = new Set(); for (const k of this.d.on) { const t = k * HALF, w = 0.5 ** ((n - t) / (3 * DAY)); A[bin(t)] += w; days.add(new Date(t - 5 * H).toDateString()); }
    const said = this.d.said.map((x) => ({ ...x, w: (x.u ? 3 : 2) * 0.5 ** ((n - x.at) / (3 * DAY)) })), cost = []; for (let s = 0; s < N; s++) { let c = 0; for (let i = 1; i < SLEEP - 1; i++) c += A[(s + i) % N]; for (const x of said) c += x.w * Math.min(6, Math.max(0, away(x.k === 'wake' ? (s + SLEEP) % N : s, x.b) - 1)) / 2; cost.push(c); }
    const low = Math.min(...cost), good = cost.map((c) => c <= low + 0.25), wide = good.filter(Boolean).length; let best = null; for (let i = 0; i < N; i++) if (good[i] && !good[(i + N - 1) % N]) { let e = i; while (good[(e + 1) % N] && e - i < N) e++; const mid = Math.round((i + e) / 2) % N, far = away(mid, 6); if (!best || far < best.far) best = { mid, far }; } // several stretches fit: the one nearest to three in the morning
    const s = best ? best.mid : 6; return (this.calc = { at: n, sleep: s, wake: (s + SLEEP) % N, wide, sure: wide <= 7 && (days.size >= 3 || said.length > 0) });
  }
  // Where he is in his own day: up = just got up, day, late = soon to bed, night = he normally sleeps now. Empty when she does not know yet.
  part(t = this.now()) { const u = this.usual(); if (!u.sure) return ''; const b = bin(t), i = (b - u.sleep + N) % N; if (i < SLEEP) return i >= SLEEP - 2 ? 'up' : 'night'; return i < SLEEP + 3 ? 'up' : i >= N - 3 ? 'late' : 'day'; }
  clock(b) { return `${Math.floor(b / 2)}時${b % 2 ? '半' : ''}`; }
  opening() { // a few words for the start of a talk
    const u = this.usual(); if (!u.sure) return ''; const p = this.part(), us = `相手はふだん${this.clock(u.sleep)}ごろ寝て${this.clock(u.wake)}ごろ起きる。あなたの生活も同じ。だから今は二人にとって${{ up: '起きたばかりの時間', day: '普通に起きている時間。夜中でも、遅い時間扱いしない', late: 'そろそろ寝る時間', night: 'ふだんなら寝ている時間' }[p]}`; return us;
  }
  // Is there something to ask? Only now and then, in the middle of easy talk. `calm`: nothing else is going on and he is not in the middle of a story.
  ask(calm) {
    const n = this.now(), d = this.d, u = this.usual(); if (!calm || this.n < 5 || d.said.some((x) => n - x.at < 20 * H)) return ''; const p = this.part(), late = (bin(this.start()) - u.wake + N) % N, off = u.sure && this.back > 5 * H && (p === 'night' || (late >= 7 && late < 20 && this.start() > n - 2 * H)); if (n - d.asked < (off ? 3 : u.sure ? 1e3 : 1.5) * DAY) return '';
    if (u.sure && !off) return ''; d.asked = n; this.waits = 3; this.keep(); const own = this.clock(u.sure ? u.wake : 22 + Math.floor(n / DAY) % 4); return off ? (p === 'night' ? 'ふだんなら相手が寝ている時間。話の切れ目に、寝てないのか、もう起きたのか、軽く一言だけ聞いてもいい' : '今日は相手がいつもより遅い。話の切れ目に、寝坊したのかと軽くからかいながら、何時に起きたか聞いてもいい') : `話の切れ目に、ついでに「今日は${own}に起きた」と自分の話をしてから、相手は何時に起きたか軽く聞く。一回だけ。相手の話が続いているなら、聞かなくていい`;
  }
  tired() { return this.night && this.now() - this.night < 14 * H ? 1 : 0; } // he has not slept
}
module.exports = { Rhythm, bin };
