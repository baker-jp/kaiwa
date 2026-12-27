// The small sounds under the buttons and the keys, after an idea of Monkeytype's. The ones below are worked out here, note by note; a folder public/sfx/keys/<number>/ with recordings adds more.
const RATE = 44100, SCALE = { pentatonic: [0, 2, 4, 7, 9], wholetone: [0, 2, 4, 6, 8, 10] }, WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
export const OWN = { cream: 'クリーミー', thock: 'コトコト', linear: 'なめらか', tactile: 'コツッ', blue: 'カチカチ', typewriter_: 'タイプライター', soft: 'やわらかい', low: '低い', crisp: 'ぱちっと', bubble: '泡', wood: '木', ...Object.fromEntries([...WAVES, ...Object.keys(SCALE)].map((x) => [x, x])) };
export const FOUND = { 1: 'click', 2: 'beep', 3: 'pop', 4: 'nk creams', 5: 'typewriter', 6: 'osu', 7: 'hitmarker', 14: 'fist fight', 15: 'rubber keys', 16: 'fart', 17: 'akko lavenders', 18: 'cherry mx black abs', 19: 'cherry mx black pbt', 20: 'cherry mx blue abs', 21: 'cherry mx blue pbt', 22: 'cherry mx brown', 23: 'kailh box white', 24: 'razer green', 25: 'tealios v2', 26: 'trust gxt' };
const key = (t, n, k, p) => { const hit = (s, a) => (s < 0 ? 0 : a * (Math.sin(6.283 * p.f * k * s) * Math.exp(-s / p.d) * p.a + Math.sin(6.283 * p.f2 * k * s) * Math.exp(-s / (p.d * .35)) * p.a2 + n * Math.exp(-s / .0016) * p.h) * Math.min(1, s / .0004)); return hit(t, 1) + hit(t - p.up, p.u); };
const MAKE = { // t in seconds, n: a new random number each time, k: this take is a little higher or lower
  /* keyboards: the key reaching the plate (a short dull knock), the case ringing under it, and its way back up */
  cream: (t, n, k) => key(t, n, k, { f: 245, d: .019, a: .62, f2: 610, a2: .2, h: .16, up: .062, u: .2 }),
  thock: (t, n, k) => key(t, n, k, { f: 158, d: .03, a: .8, f2: 395, a2: .22, h: .12, up: .07, u: .16 }),
  linear: (t, n, k) => key(t, n, k, { f: 330, d: .013, a: .45, f2: 980, a2: .16, h: .24, up: .055, u: .22 }),
  tactile: (t, n, k) => key(t, n, k, { f: 290, d: .016, a: .5, f2: 1250, a2: .24, h: .34, up: .06, u: .28 }),
  blue: (t, n, k) => key(t, n, k, { f: 420, d: .01, a: .3, f2: 3100, a2: .34, h: .5, up: .05, u: .55 }),
  typewriter_: (t, n, k) => key(t, n, k, { f: 205, d: .024, a: .45, f2: 1750, a2: .32, h: .56, up: .045, u: .3 }),
  soft: (t, n, k) => n * Math.exp(-t / .0022) * .5 + Math.sin(6.283 * (180 * k * t + 1.2 * Math.exp(-t / .006))) * Math.exp(-t / .02) * .55,
  low: (t, n, k) => n * Math.exp(-t / .003) * .28 + Math.sin(6.283 * (105 * k * t + .9 * Math.exp(-t / .008))) * Math.exp(-t / .034) * .85,
  crisp: (t, n, k) => (n * Math.exp(-t / .0011) + (t > .011 ? n * Math.exp(-(t - .011) / .0009) * .5 : 0)) * .75 + Math.sin(6.283 * 2300 * k * t) * Math.exp(-t / .003) * .2,
  bubble: (t, n, k) => Math.sin(6.283 * (420 * k * t + 5200 * t * t)) * Math.exp(-t / .018) * Math.min(1, t / .002) * .6,
  wood: (t, n, k) => (Math.sin(6.283 * 820 * k * t) * .5 + Math.sin(6.283 * 1310 * k * t) * .3) * Math.exp(-t / .011) + n * Math.exp(-t / .0012) * .25,
};
export class Clicks {
  constructor(get) { this.get = get; this.files = {}; this.takes = new Map(); this.last = -1; fetch('/clicks').then((r) => (r.ok ? r.json() : {})).then((x) => { this.files = x; this.ready(); this.onlist?.(); }).catch(() => {}); }
  list() { return [...Object.keys(this.files).filter((x) => FOUND[x]).map((x) => [x, FOUND[x]]), ...Object.entries(OWN)]; }
  id() { const w = this.get().click ?? 'off'; return w === 'off' ? null : this.files[w] || OWN[w] ? String(w) : this.files[1] ? '1' : 'soft'; } // the standard one is Monkeytype's click where its recordings are there
  ready(id = this.id()) { // loaded before the first press, or it would come late
    if (!id || this.takes.has(id)) return this.takes.get(id); const c = (this.c ||= new AudioContext({ latencyHint: 'interactive' })); let l;
    if (this.files[id]) l = Promise.all(Array.from({ length: this.files[id] }, (_, i) => fetch(`/sfx/keys/${id}/${i + 1}.wav`).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b))));
    else if (MAKE[id]) l = Promise.resolve([.94, .98, 1, 1.03, 1.07].map((k) => { const b = c.createBuffer(1, RATE * .13, RATE), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = MAKE[id](i / RATE, Math.random() * 2 - 1, k) * Math.min(1, (d.length - i) / 400); return b; }));
    else l = Promise.resolve([]); l.catch(() => this.takes.delete(id)); this.takes.set(id, l); return l;
  }
  async play(id = this.id(), quiet = 1) {
    if (!id) return; const l = await this.ready(id).catch(() => null), c = this.c, vol = Math.min(1, Math.max(0, this.get().clickvol ?? .5)) * quiet; if (!l || !vol) return; if (c.state === 'suspended') await c.resume().catch(() => {}); clearTimeout(this.rest); this.rest = setTimeout(() => c.suspend(), 6000);
    const g = c.createGain(); g.connect(c.destination);
    if (l.length) { let i; do i = Math.floor(Math.random() * l.length); while (l.length > 1 && i === this.last); this.last = i; const s = c.createBufferSource(); s.buffer = l[i]; g.gain.value = vol; s.connect(g); s.onended = () => g.disconnect(); s.start(); return; }
    const o = c.createOscillator(), t = c.currentTime, s = SCALE[id]; o.type = s ? 'triangle' : id; o.frequency.value = s ? 261.63 * 2 ** ((s[Math.floor(Math.random() * s.length)] + 12 * Math.floor(Math.random() * 2)) / 12) : 440; g.gain.setValueAtTime(vol * (/square|saw/.test(id) ? .12 : .3), t); g.gain.exponentialRampToValueAtTime(.0001, t + (s ? .28 : .09)); o.connect(g); o.onended = () => g.disconnect(); o.start(t); o.stop(t + .3);
  }
  watch(d) { // every button, switch and key in this window
    const on = 'button,summary,select,a[href],label,input:is([type=checkbox],[type=range],[type=radio])'; d.addEventListener('pointerdown', (e) => { const x = e.button === 0 && e.target.closest?.(on); if (x && !x.disabled && !x.dataset.mute) this.play(); }, true);
    d.addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^(?:Shift|Control|Alt|Meta|CapsLock|F\d+)$/.test(e.key)) return; const x = e.target, text = /^(?:TEXTAREA|INPUT)$/.test(x.tagName) && !/^(?:checkbox|range|radio|file)$/.test(x.type); /* while Japanese is typed every key is called Process */ if (text || (/^(?:Enter| )$/.test(e.key) && x.closest?.(on))) this.play(undefined, text ? .8 : 1); }, true);
  }
}
