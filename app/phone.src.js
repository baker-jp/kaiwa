// Her screen on his phone. The app around it does the talking (sound, line, small window); this page only draws her and the buttons.
import { Avatar } from './avatar.src.js'; import { sceneOf } from './room.js'; import { room } from './room.mjs'; import { English, male } from './english.js';
const labels = new English(); labels.watch(document.documentElement);
const $ = (s) => document.querySelector(s), body = document.body, app = window.Phone || { send() {}, call() {}, mute() {}, speaker() {}, state: () => '{}' }, her = new Avatar($('#stage')), LOOK = new Set(['happy', 'laugh', 'tease', 'surprised', 'sad', 'angry', 'shy', 'think', 'neutral']);
let cfg = {}, scenes = [], net = 'finding', on = false, up = false, phase = 'idle', rest = '', muted = false, loud = true, since = 0, words = localStorage.words !== '0', clearT = 0, last = null;
let small = false, best = +localStorage.fps || 60, sharp = +localStorage.sharp || 2; // what this phone can do: rather an even thirty than a jumpy forty-five
function pace() { if (!her.app) return; her.cap = small ? 30 : best; const r = Math.min(devicePixelRatio, small ? 3 : sharp); if (her.app.renderer.resolution !== r) { her.app.renderer.resolution = r; her.resize(); } }
let n = 0, t0 = 0, slow = 0; function watch(t) { requestAnimationFrame(watch); if (small || document.hidden || !her.m || !on) { n = 0; t0 = t; return; } if (her.app.ticker.lastTime !== watch.l) { watch.l = her.app.ticker.lastTime; n++; } if (t - t0 < 3000) return; const f = n / (t - t0) * 1000; n = 0; t0 = t; slow = f < (best > 30 ? 46 : 24) ? slow + 1 : 0; if (slow < 2) return; slow = 0; if (best > 30) localStorage.fps = best = 30; else if (sharp > 1) localStorage.sharp = sharp = sharp > 1.5 ? 1.5 : 1; pace(); }
const NET = { finding: 'つないでいます…', on: '', asleep: 'パソコンが起きません', off: 'パソコンにつながりません', unpaired: '' };
function draw() {
  body.dataset.on = on ? 1 : 0; body.dataset.net = net; body.dataset.phase = phase; $('#pair').hidden = net !== 'unpaired'; $('#name').textContent = cfg.card?.name || ''; $('#mute').setAttribute('aria-pressed', muted); $('#loud').setAttribute('aria-pressed', loud); $('#cc').setAttribute('aria-pressed', words); $('#words').hidden = !words; $('#go').disabled = net === 'unpaired';
  const t = Math.max(0, Math.floor((Date.now() - since) / 1000)), h = Math.floor(t / 3600), p = (n) => String(n).padStart(2, '0'); $('#state').textContent = net === 'unpaired' ? '' : NET[net] || (!on ? (her.m ? '' : 'したくしています…') : !up ? '呼び出し中…' : (h ? h + ':' + p(Math.floor(t / 60) % 60) : Math.floor(t / 60)) + ':' + p(t % 60));
}
/* The public app comes without Live2D's own part. The PC has it once its owner has accepted the terms there, and gives it to the phone. */
let asks = false; async function core() { if (!window.Live2DCubismCore?.none || asks) return; asks = true; try { const t = await (await fetch('/lib/live2dcubismcore.min.js?now=1')).text(); if (t.length > 5000 && !on) location.reload(); } catch { /* next time it connects */ } asks = false; }
setInterval(() => { if (!document.hidden) draw(); }, 1000);
const back = room($('#bg'), her);
function place() { back.select(sceneOf(scenes, cfg.bg), cfg.bg, cfg.smoothLight, cfg.herCity, cfg.pcZone); }
fetch('/scenes').then((r) => r.json()).then((l) => { scenes = l; place(); }).catch(() => {});
async function who() { // the girl he has on the PC
  if (who.busy) { who.again = true; return; } who.busy = true; try { let l = await (await fetch('/avatars')).json(), a = l.find((x) => x.id === cfg.avatar); if (!a && cfg.avatar) { l = await (await fetch('/avatars?now=' + Date.now())).json(); a = l.find((x) => x.id === cfg.avatar); } a ||= l[0]; if (a && her.id !== a.id) { her.nomark = cfg.nomark !== false; her.mips = true; /* clean lines when she is small */ await her.load(a.id, a.expressions); her.set('neutral', true); } her.moves(cfg.limbs); if (last?.wear) await her.dress(last.wear.set, last.wear.on).catch(() => {}); } catch (e) { console.error(e); } finally { who.busy = false; body.classList.add('here'); } if (who.again) { who.again = false; who(); }
}
/* Subtitles: only the one who is talking, and of her only the sentence he hears right now. The PC says how long each piece of sound is, so the text can follow the sound. */
const line = (t, mine, ms = 6e3) => { $(mine ? '#you' : '#her').textContent = t; $(mine ? '#her' : '#you').textContent = ''; clearTimeout(clearT); if (t) clearT = setTimeout(() => line(''), ms); };
const sub = { id: 0, end: 0, text: '', ts: [], wait: 0, silent: 0,
  off() { for (const t of this.ts.splice(0)) clearTimeout(t); clearTimeout(this.silent); this.end = 0; this.text = ''; },
  piece(m) { if (m.react) return; if (m.id !== this.id) { this.off(); this.id = m.id; } clearTimeout(this.silent); const now = Date.now(), at = Math.max(now + 90, this.end); this.end = at + (m.ms || 0); if (m.text) this.ts.push(setTimeout(() => { this.text = /[。！？!?…]$/.test(this.text) || this.text.length > 34 ? m.text : this.text + m.text; line(this.text, false, 9e3); }, at - now)); clearTimeout(this.wait); this.wait = setTimeout(() => line(''), this.end - now + 2200); },
  words(m) { if (m.id === this.id) return; clearTimeout(this.silent); if (m.ja) this.silent = setTimeout(() => line(m.ja.slice(-70)), 2500); }, // her voice is missing: then at least the text
};
last = {}; window.from = (m) => {
  if (m.t === 'cfg') { const a = cfg.avatar; cfg = { ...cfg, ...m.cfg }; try { localStorage.cfg = JSON.stringify(cfg); } catch { /* full */ } place(); labels.set(cfg.ui === 'en', male(cfg.card)); if (a !== cfg.avatar || !her.m) who(); }
  else if (m.t === 'net') { net = m.s; if (net === 'on') core(); } else if (m.t === 'call') { on = m.on; up = m.up; since = m.since || Date.now(); muted = !!m.muted; loud = !!m.loud; if (!on) { phase = 'idle'; her.level = 0; sub.off(); line(''); } }
  else if (m.t === 'phase') { phase = her.phase = m.s; if (m.s === 'listening' && sub.end > Date.now() + 250) { sub.off(); line(''); } /* he cut in */ if (m.s !== 'speaking' && m.s !== 'thinking') setTimeout(() => { if (phase === m.s) her.set(rest || (on ? 'happy' : 'neutral')); }, 1800); }
  else if (m.t === 'her') { sub.words(m); if (LOOK.has(m.look)) her.set(m.look); } else if (m.t === 'piece') { sub.piece(m); if (m.react && LOOK.has(m.look)) her.set(m.look); }
  else if (m.t === 'you' || m.t === 'partial') { line(m.text, true); if (m.t === 'you') her.agree(); } else if (m.t === 'rest') rest = LOOK.has(m.look) ? m.look : '';
  else if (m.t === 'wear') { last.wear = m; if (her.m) her.dress(m.set, m.on).catch(() => {}); } else if (m.t === 'hold') her.hold(m.id).catch(() => {});
  else if (m.t === 'show') { const s = $('#show'); s.replaceChildren(Object.assign(document.createElement('b'), { textContent: m.title }), ...m.rows.map((r) => { const d = document.createElement('p'); d.append(...r.map((c) => Object.assign(document.createElement('span'), { textContent: c }))); return d; })); s.hidden = false; }
  else if (m.t === 'small') { body.classList.toggle('small', m.on); small = m.on; pace(); setTimeout(() => her.resize(), 60); }
  else if (m.t === 'back') { on = false; } draw();
};
window.lv = (v) => { her.level = v; };
$('#go').onclick = () => { if (on) app.call(false); else app.call(true); }; $('#mute').onclick = () => app.mute(!muted); $('#loud').onclick = () => app.speaker(!loud); $('#cc').onclick = () => { words = !words; localStorage.words = words ? '1' : '0'; draw(); }; $('#show').onclick = () => { $('#show').hidden = true; }; $('#stage').onclick = () => { if (on) body.classList.toggle('bare'); };
try { cfg = JSON.parse(localStorage.cfg || '{}'); } catch { cfg = {}; } labels.set(cfg.ui === 'en', male(cfg.card)); draw(); place(); // what she looked like last time, before the PC has answered
(async () => { try { await her.start(); pace(); requestAnimationFrame(watch); } catch (e) { console.error(e); } her.onlost = () => setTimeout(() => location.reload(), 800); const s = JSON.parse(app.state() || '{}'); for (const m of s.l || []) window.from(m); if (cfg.avatar) who(); window.ready = true; })(); window.hers = her;
