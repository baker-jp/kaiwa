'use strict';
// Her voice: AivisSpeech on this PC. Usual first words are made ahead of time, so she can start at once while the rest is being made.
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), first = require('./first.cjs'), Own = require('./own.cjs'), Iro = require('./iro.cjs');
const EXE = process.env.KAIWA_VOICE_EXE || path.join(os.homedir(), 'anki-miner/tts/aivis-engine/run.exe'), PORT = +process.env.KAIWA_VOICE_PORT || 50243, U = 'http://127.0.0.1:' + PORT, CACHE = process.env.KAIWA_CACHE || require('./place.cjs')('cache');
const OPENERS = ['えー、', 'え、', 'えっ、', 'へえ、', 'うん、', 'うんうん、', 'ううん、', 'そっか、', 'そうなんだ、', 'そうだね、', 'そうそう、', 'あはは、', 'ふふ、', 'んー、', 'うーん、', 'えっとね、', 'あ、', 'ああ、', 'あー、', 'まあ、', 'でもさ、', 'じゃあ、', 'ねえ、', 'ねえねえ、', 'ちょっと、', 'ほんと？', 'ほんとに？', 'なんで？', 'なにそれ、', 'いいね、', 'いいなあ、', 'わかる、', 'わかるよ、', 'それは、', 'それって、', 'もう、', 'やった、', 'うわ、', 'すごい、', 'たしかに、', 'だよね、', 'もしもし、', 'ごめんごめん、', 'まじで？', 'うそ、'];
const PID = process.env.KAIWA_VOICE_PORT ? path.join(os.tmpdir(), 'kaiwa-voice-' + PORT + '.pid') : require('./place.cjs')('data', 'voice.pid'); let proc = null, up = false, starting = null, style = null, state = 'off', tell = () => {}, mine = false; const mem = new Map();
const set = (s) => { if (s !== state) { state = s; tell(s); } };
const ping = async () => { try { return (await fetch(U + '/version', { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
/* The engine reads every installed voice each time it starts (51 voices: 13 GB, 50 seconds). Once the list is known, it gets a small home of its own that holds only the voice she uses, as a link to the same file. */
const ALL = path.join(process.env.APPDATA || '', 'AivisSpeech-Engine'), HOME = process.env.KAIWA_SLIM || path.join(os.homedir(), 'kaiwa-voice'), TINY = path.join(HOME, 'AppData/Roaming/AivisSpeech-Engine'), LIST = path.join(HOME, 'voices.json');
let slim = null, full = false, quits = 0; // slim: the voice files the running engine has. full: the small home did not work, start with everything
const files = (d) => { try { return fs.readdirSync(path.join(d, 'Models')).filter((f) => f.endsWith('.aivmx')).sort(); } catch { return []; } };
const book = () => { try { const b = JSON.parse(fs.readFileSync(LIST, 'utf8')); const now = files(ALL); if (now.length < 3 || !now.every((f) => b.files.includes(f))) return null; const have = new Set(now); return { files: now, of: b.of, voices: b.voices.filter((v) => have.has(b.of[v.styles[0]?.id])) }; } catch { return null; } }; // only a voice it has never seen means reading everything once more; one that is gone does not
const fileFor = (b, id) => b.of[id] || b.of[(b.voices.find((v) => v.name.startsWith('コハク')) || b.voices.find((v) => v.name.startsWith('かりん')) || b.voices[0])?.styles[0].id];
const LOG = path.join(HOME, 'starts.log'), jot = (t) => { try { fs.mkdirSync(HOME, { recursive: true }); let o = ''; try { o = fs.readFileSync(LOG, 'utf8').split('\n').slice(-80).join('\n'); } catch { /* first */ } fs.writeFileSync(LOG, `${o}${new Date().toLocaleTimeString('sv')} ${process.pid} ${t}\n`); } catch { /* only a note */ } }; // why a start was slow
function home(id) { // → her small home with this voice in it, or null
  const b = full ? null : book(), f = b && fileFor(b, id); if (!f) { jot(full ? 'everything: the small home did not work' : b ? 'everything: no file for ' + id : 'everything: the list of voices is missing or old'); return null; } try { fs.mkdirSync(path.join(TINY, 'Models'), { recursive: true }); if (!fs.existsSync(path.join(TINY, 'BertModelCaches'))) fs.symlinkSync(path.join(ALL, 'BertModelCaches'), path.join(TINY, 'BertModelCaches'), 'junction'); for (const x of [f, 'a59cb814-0083-4369-8542-f51a29e72af7.aivmx']) if (!files(TINY).includes(x) && b.files.includes(x)) fs.linkSync(path.join(ALL, 'Models', x), path.join(TINY, 'Models', x)); return files(TINY); /* the second is the engine's own standard voice, which it would download again */ } catch (e) { jot('everything: ' + e.message); return null; }
}
async function learn(list) { // after a start with everything: which voice is in which file
  try { const of = {}; for (const m of Object.values(await (await fetch(U + '/aivm_models')).json())) for (const s of m.speakers || []) for (const x of s.speaker?.styles || []) of[x.id] = path.basename(m.file_path); if (!list.every((v) => v.styles.every((s) => of[s.id]))) return; fs.mkdirSync(HOME, { recursive: true }); let old = { files: [], of: {}, voices: [] }; try { old = JSON.parse(fs.readFileSync(LIST, 'utf8')); } catch { /* the first time */ } const ids = new Set(list.flatMap((v) => v.styles.map((s) => s.id))); fs.writeFileSync(LIST + '.tmp', JSON.stringify({ files: [...new Set([...old.files, ...files(ALL)])].sort(), of: { ...old.of, ...of }, voices: [...list, ...old.voices.filter((v) => !v.styles.some((s) => ids.has(s.id)))] })); fs.renameSync(LIST + '.tmp', LIST); } catch { /* next time */ }
}
let card = !!process.env.KAIWA_VOICE_GPU, bad = 0, last = null, fell = () => {}; // card: the engine runs on the graphics card
const isIro = (id) => /^iro:/.test(id); let iroOff = false; // a voice of the new engine is called iro:NAME; iroOff: it could not start, AivisSpeech speaks until the next choice
async function boot(id = last?.[0]) {
  if (up && await ping()) return true; if (starting) return starting;
  return starting = (async () => {
    set('loading'); if (!await ping()) {
      if (!fs.existsSync(EXE)) { set('missing'); return false; }
      slim = home(id); proc = spawn(EXE, [...(card ? ['--use_gpu'] : []), '--host', '127.0.0.1', '--port', String(PORT)], { cwd: path.dirname(EXE), windowsHide: true, stdio: 'ignore', env: slim ? { ...process.env, USERPROFILE: path.resolve(HOME), APPDATA: path.resolve(HOME, 'AppData/Roaming') } : process.env }); first(proc.pid); mine = true; try { fs.mkdirSync(path.dirname(PID), { recursive: true }); fs.writeFileSync(PID, String(proc.pid)); } catch { /* only for tidying up */ } const p = proc; proc.on('error', () => { if (proc === p) proc = null; }); proc.on('exit', () => { if (proc !== p) return; proc = null; up = false; set('off'); });
      const t = Date.now(); jot(slim ? 'small, ' + slim.length + ' voices' : 'everything'); while (proc && !await ping()) { if (Date.now() - t > 180e3) return false; await new Promise((r) => setTimeout(r, 300)); } if (!proc) jot('it quit after ' + ((Date.now() - t) / 1000).toFixed(1) + ' s'); else jot('ready after ' + ((Date.now() - t) / 1000).toFixed(1) + ' s'); if (!proc) { if (slim) { slim = null; if (++quits > 1) full = true; else await new Promise((r) => setTimeout(r, 1200)); starting = null; return boot(id); } if (!card) return false; card = false; fell(); starting = null; return boot(id); }
    } else if (!proc) { const pid = +(fs.existsSync(PID) && fs.readFileSync(PID, 'utf8')); if (pid && /run\.exe/i.test(execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/NH'], { encoding: 'utf8', windowsHide: true }))) { proc = { pid }; first(pid); mine = true; } } // left over from a run that was cut off
    up = true; return true;
  })().finally(() => { starting = null; });
}
async function voices() { const l = Iro.can() ? Iro.names().map((n) => ({ name: n, iro: true, styles: [{ id: 'iro:' + n, name: '' }] })) : []; if (isIro(style)) return [...l, ...(book()?.voices || [])]; return [...l, ...await others()]; }
let held = () => false; /* while her own voice is still being downloaded, the other engine is not started: it takes nearly two gigabytes */
async function others() { if (held() || !await boot()) return []; if (slim) { const b = book(); if (b) return b.voices; } const r = await (await fetch(U + '/speakers')).json(), l = r.map((p) => ({ name: p.name.split(/[（(]/)[0], styles: p.styles.map((s) => ({ id: s.id, name: s.name })) })); if (!slim && mine) await learn(l); return l; }
// The engine puts about 0.16 s of silence before the first word. On her first phrase that is pure waiting, so all but a breath of it goes.
function trim(b) {
  try { let o = 12; while (b.toString('latin1', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4); const at = o + 8, n = Math.min(b.readUInt32LE(o + 4), b.length - at) >> 1, rate = b.readUInt32LE(24); let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(b.readInt16LE(at + i * 2))); if (top < 300) return b;
    let i = 0; while (i < n && Math.abs(b.readInt16LE(at + i * 2)) < top * 0.012) i++; i -= Math.round(rate * 0.025); if (i <= 0) return b; const out = Buffer.concat([b.subarray(0, at), b.subarray(at + i * 2)]), fade = Math.round(rate * 0.004); for (let k = 0; k < fade; k++) out.writeInt16LE(Math.round(out.readInt16LE(at + k * 2) * k / fade), at + k * 2); out.writeUInt32LE(out.length - 8, 4); out.writeUInt32LE((n - i) * 2, o + 4); return out; } catch { return b; }
}
async function raw(...a) { try { const b = await make(...a); bad = 0; return b; } catch (e) { if (card && mine && ++bad > 1) { fell(); gpu(false); } throw e; } } // a card that gives up hands over to the processor
async function make(text, first, id, speed) {
  const q = await (await fetch(`${U}/audio_query?speaker=${id}&text=${encodeURIComponent(text)}`, { method: 'POST', signal: AbortSignal.timeout(15000) })).json();
  Object.assign(q, { speedScale: speed, prePhonemeLength: first ? 0.02 : 0.06, postPhonemeLength: 0.1, outputSamplingRate: 24000, outputStereo: false });
  const w = await fetch(`${U}/synthesis?speaker=${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q), signal: AbortSignal.timeout(20000) }); if (!w.ok) throw Error('voice ' + w.status);
  const b = Buffer.from(await w.arrayBuffer()); return first ? trim(b) : b;
}
const fileOf = (id, speed, t) => path.join(CACHE, isIro(id) ? String(id).replace(/[:~<>"/\\|?*]/g, '-') + '-' + Iro.mark(Iro.now()) : String(id), crypto.createHash('sha1').update(speed + '|' + t).digest('hex') + '.wav');
/* Many voices come with moods (うれしい, せつなめ…). Her face picks the matching one. */
const MOOD = { happy: /嬉|うれし|uresi|happy|幸せ|喜び|じょうきげん|positive|あまあま/i, laugh: /嬉|うれし|uresi|happy|幸せ|喜び|じょうきげん|positive|あまあま/i, tease: /からかい|silly|あまあま/i, shy: /照|あまあま/i, sad: /悲|かなし|kanasi|せつな|sad|negative/i, angry: /怒|anger|angry|不機嫌|ふきげん/i, surprised: /驚|おどろ|odoroki|surprise/i };
let moods = {}, moody = true; const idFor = (look) => (isIro(style) ? (moody && look && look !== 'neutral' && Iro.TAG[look] ? style + '~' + look : style) : (moody && moods[look]) || style);
let chain = Promise.resolve();
let row = [], mineOn = false; // row: the moods of this voice that the own engine can speak
const own = async (x, id = style) => { mineOn = !!x; if (!mineOn || isIro(id)) { Own.off(); return true; } return Own.on(); };
// flow: gets the sound in pieces as they are made (own engine only); then the promise gives null, because all of it has been handed over
function say(text, { first = false, speed = 1, look = null, live = () => true, flow = null, turn = null, way = null } = {}) { // one at a time, in order; a cancelled line is skipped
  const id = idFor(look), k = id + '|' + speed + '|' + text; if (isIro(id)) return iroSay(text, { first, speed, look: moody ? look : null, way, live, flow, turn, k }); if (/[\uE100-\uE1FF]/.test(text)) return say(text.replace(/[\uE100-\uE1FF]/g, ''), { first, speed, look, live, flow, turn }); if (first && mem.has(k)) return Promise.resolve(mem.get(k));
  const job = chain.then(async () => { if (!live()) return null; if (flow && mineOn && Own.up() && row.includes(id)) { try { const q = await (await fetch(`${U}/audio_query?speaker=${id}&text=${encodeURIComponent(text)}`, { method: 'POST', signal: AbortSignal.timeout(4000) })).json(), ok = await Own.say(q, text, { style: id & 31, speed, // the last five bits of the engine's number are the mood's place in the file
       head: first, live, put: flow }); if (ok !== false) return null; } catch { /* AivisSpeech does it */ } } return raw(text, first, id, speed); }); chain = job.catch(() => {}); return job;
}
function iroSay(text, { first, speed, look, way = null, live, flow, turn, k }) { // the new engine; what is ready goes out at once and the rest of the sentence goes on from it
  const have = first && !way && mem.get(k), job = chain.then(async () => {
    if (!live()) return null; if (have) { if (turn != null) Iro.heard(turn, text, have.subarray(44), look || 'neutral'); return null; }
    const all = [], ok = await Iro.say(text, { look, way, first, speed, turn, live, put: (w) => { if (flow) flow(w); else all.push(w.subarray(44)); } }); if (ok === null) return null;
    if (ok === false) { if (Iro.up() || await Iro.on(Iro.now())) return iroAgain(text, { look, way, first, speed, turn, live, flow }); fallen(); throw Error('voice'); } miss = 0; return flow ? null : Iro.wav(Buffer.concat(all));
  }); chain = job.catch(() => {}); return have ? Promise.resolve(have) : job;
}
let miss = 0; // phrases in a row that failed twice: one odd phrase is no reason to change her voice
async function iroAgain(text, o) { const all = [], ok = await Iro.say(text, { ...o, seed: 1 + miss, put: (w) => { if (o.flow) o.flow(w); else all.push(w.subarray(44)); } }); if (ok === false) { if (!Iro.up() || ++miss > 2) { miss = 0; fallen(); } throw Error('voice'); } miss = 0; return ok && !o.flow ? Iro.wav(Buffer.concat(all)) : null; }
function fallen() { if (!iroOff) { iroOff = true; warm(...(last || [])).catch(() => {}); } } // it does not come back: the old engine takes over, she is not silent for long
let more = () => []; let round = 0, busy = () => false; // nothing is made ahead of time while they are talking
async function warmIro(id, speed, mood, me) {
  const was = Iro.up(); if (!was) set('loading'); stopAivis(); if (!await Iro.on(id.slice(4))) return null; if (me !== round) return false; style = id; moody = mood; moods = { happy: 1, sad: 1 }; row = [];
  if (!was || state !== 'ready') for (const [first, t] of [[true, 'うん、そうだね。'], [false, '今日はどんな一日だったの？'], [false, 'ちょっと聞かせてよ。']]) await iroSay(t, { first, speed, turn: 'warm', live: () => me === round, k: '' }); /* a phrase that goes on from another takes other paths on the card: both are made ready here */ if (me !== round) return false; set('ready'); fill(me, speed); return true;
}
async function warm(id, speed = 1, mood = true) { // engine up, her model loaded, first words ready
  if (last?.[0] !== id) iroOff = false; last = [id, speed, mood]; const me = ++round; if (isIro(id) && !iroOff) { const r = await warmIro(id, speed, mood, me); if (r !== null || me !== round) return !!r; iroOff = true; } if (isIro(style)) { Iro.off(); style = null; } if (up && slim && mine) { const b = book(), f = b && fileFor(b, id); if (!f || !slim.includes(f)) { set('loading'); stop(); for (let i = 0; i < 40 && await ping(); i++) await new Promise((r) => setTimeout(r, 250)); if (me !== round) return false; } } if (!await boot(id)) { if (state !== 'missing') set('off'); return false; } if (mineOn && !Own.up()) Own.on().catch(() => {}); const l = await others(), who = l.find((x) => x.styles.some((s) => s.id === id)) || l.find((x) => x.name.startsWith('コハク')) || l.find((x) => x.name.startsWith('かりん')) || l[0]; if (!who || me !== round) return false;
  const at = book()?.of[who.styles[0].id]; row = (at ? Own.use(at) : /^コハク/.test(who.name)) ? who.styles.map((s) => s.id) : []; style = who.styles.some((s) => s.id === id) ? id : who.styles[0].id; moody = mood; moods = {}; for (const [k, re] of Object.entries(MOOD)) { const s = who.styles.find((x) => re.test(x.name)); if (s) moods[k] = s.id; }
  set('loading'); await raw('うん。', true, style, speed); await raw('今日はどんな一日だったの？', false, style, speed); if (me !== round) return false; set('ready');
  fill(me, speed); return true;
}
function fill(me, speed) {
  (async () => { // her usual first words in every mood, kept on disk for next time
    const jobs = [...OPENERS.map((t) => [t, null]), ['', null], ...more(), ...['happy', 'laugh', 'tease', 'surprised', 'sad'].flatMap((m) => OPENERS.map((t) => [t, m]))];
    for (const [t, look] of jobs) { if (me !== round) return; if (!t) { tell(state); continue; } const at = idFor(look), k = at + '|' + speed + '|' + t, f = fileOf(at, speed, t); if (mem.has(k)) continue; if (!fs.existsSync(f)) while (busy()) { await new Promise((r) => setTimeout(r, 400)); if (me !== round) return; } if (fs.existsSync(f)) { mem.set(k, trim(fs.readFileSync(f))); continue; } const b = await say(t, { speed, first: true, look }).catch(() => null); if (b) { mem.set(k, b); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); } } tell(state);
  })().catch(() => {});
}
// Windows puts an unused engine to sleep; one unheard word at the start of a call wakes it before it is needed.
const poke = (speed = 1) => { if (state === 'ready' && isIro(style)) { iroSay('うん。', { speed, k: '', flow: () => {} }).catch(() => {}); return; } if (state === 'ready' && style != null) { const job = chain.then(() => raw('うん。', false, style, speed)); chain = job.catch(() => {}); if (mineOn && Own.up()) say('うんうん、そうだね。', { speed, flow: () => {} }).catch(() => {}); } };
async function gpu(on) { // swap the engine over; she is silent for the time it takes to start
  if (card === !!on) return; card = !!on; bad = 0; if (!up || !mine || isIro(style)) return; round++; set('loading'); stop(); if (mineOn) Own.on(); for (let i = 0; i < 40 && await ping(); i++) await new Promise((r) => setTimeout(r, 250)); if (last) return warm(...last);
}
const ready = (t, speed = 1, look = null) => mem.has(idFor(look) + '|' + speed + '|' + t);
const quality = (n) => { if (!Iro.quality(n)) return false; if (isIro(style)) mem.clear(); return true; }; // true: what was made ahead is made anew with the next warm()
const swap = (id) => { if (!isIro(id) || !isIro(style) || state !== 'ready' || !Iro.swap(id.slice(4))) return false; style = id; return true; };
function stop() { Iro.off(); stopAivis(); }
function stopAivis() { Own.off(); if (proc && mine) { try { spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); } catch { /* gone */ } } try { fs.unlinkSync(PID); } catch { /* none */ } proc = null; up = false; }
module.exports = { hold: (f) => { held = f; }, quality, swap, names: Iro.names, iro: () => isIro(style), own, ownCard: (v) => Own.card(v), mine: () => mineOn && Own.up(), canOwn: Own.can, trim, poke, gpu, fell: (f) => { fell = f; }, OPENERS, boot, warm, say, voices, ready, stop, state: () => state, style: () => style, moods: () => moods, watch: (f) => { tell = f; }, pauseWhile: (f) => { busy = f; }, also: (f) => { more = f; }, count: () => mem.size };
