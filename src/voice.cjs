'use strict';
// Her voice: AivisSpeech or VOICEVOX on this computer, a paid service, or the browser's own voice. Usual first words are made ahead of time, so she can start at once while the rest is being made.
const { spawn, execFileSync } = require('child_process'),
  fs = require('fs'),
  path = require('path'),
  os = require('os'),
  crypto = require('crypto');
const S = require('./services.cjs'),
  ROOT = require('./root.cjs');
const L = process.env.LOCALAPPDATA || '',
  EXES = [process.env.KAIWA_VOICE_EXE, L + '/Programs/AivisSpeech/AivisSpeech-Engine/run.exe', L + '/Programs/VOICEVOX/vv-engine/run.exe'].filter(
    Boolean,
  );
const exe = () => EXES.find((f) => fs.existsSync(f)),
  PORT = +process.env.KAIWA_VOICE_PORT || 50343; // the port for an engine that Kaiwa starts by itself
let U = '',
  kind = 'browser';
const CACHE = process.env.KAIWA_CACHE || path.join(ROOT, 'cache');
const OPENERS = [
  'えー、',
  'え、',
  'えっ、',
  'へえ、',
  'うん、',
  'うんうん、',
  'ううん、',
  'そっか、',
  'そうなんだ、',
  'そうだね、',
  'そうそう、',
  'あはは、',
  'ふふ、',
  'んー、',
  'うーん、',
  'えっとね、',
  'あ、',
  'ああ、',
  'あー、',
  'まあ、',
  'でもさ、',
  'じゃあ、',
  'ねえ、',
  'ねえねえ、',
  'ちょっと、',
  'ほんと？',
  'ほんとに？',
  'なんで？',
  'なにそれ、',
  'いいね、',
  'いいなあ、',
  'わかる、',
  'わかるよ、',
  'それは、',
  'それって、',
  'もう、',
  'やった、',
  'うわ、',
  'すごい、',
  'たしかに、',
  'だよね、',
  'もしもし、',
  'ごめんごめん、',
  'まじで？',
  'うそ、',
];
const PID = process.env.KAIWA_VOICE_PORT ? path.join(os.tmpdir(), 'kaiwa-voice-' + PORT + '.pid') : path.join(ROOT, 'data', 'voice.pid');
let proc = null,
  up = false,
  starting = null,
  style = null,
  state = 'off',
  tell = () => {},
  mine = false;
const mem = new Map();
const set = (s) => {
  if (s !== state) {
    state = s;
    tell(s);
  }
};
const answers = async (u) => {
  try {
    return (await fetch(u + '/version', { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
};
const ping = () => answers(U);
// Which voice to use: an engine that is already running, one that is installed, or else the browser.
async function choose() {
  const s = S.of('voice');
  if (s.id === 'browser' || s.id === 'openai' || s.id === 'custom') return s.id === 'browser' ? 'browser' : 'api';
  for (const u of [s.url, `http://127.0.0.1:${PORT}`, 'http://127.0.0.1:10101', 'http://127.0.0.1:50021'].filter(Boolean))
    if (await answers(u)) {
      U = u;
      return 'engine';
    }
  U = `http://127.0.0.1:${PORT}`;
  return exe() || s.id === 'engine' ? 'engine' : 'browser';
}
let card = !!process.env.KAIWA_VOICE_GPU, // the engine runs on the graphics card
  bad = 0,
  last = null,
  fell = () => {};
async function boot() {
  if (up && (await ping())) return true;
  if (starting) return starting;
  return (starting = (async () => {
    set('loading');
    if (!(await ping())) {
      const EXE = exe();
      if (!EXE) {
        set('missing');
        return false;
      }
      proc = spawn(EXE, [...(card ? ['--use_gpu'] : []), '--host', '127.0.0.1', '--port', String(PORT)], {
        cwd: path.dirname(EXE),
        windowsHide: true,
        stdio: 'ignore',
      });
      mine = true;
      try {
        fs.mkdirSync(path.dirname(PID), { recursive: true });
        fs.writeFileSync(PID, String(proc.pid));
      } catch {
        /* only for tidying up */
      }
      const p = proc;
      proc.on('error', () => {
        if (proc === p) proc = null;
      });
      proc.on('exit', () => {
        if (proc !== p) return;
        proc = null;
        up = false;
        set('off');
      });
      const t = Date.now();
      while (proc && !(await ping())) {
        if (Date.now() - t > 180e3) return false;
        await new Promise((r) => setTimeout(r, 300));
      }
      if (!proc) {
        if (!card) return false;
        card = false; // no graphics card it can use: the processor does it
        fell();
        starting = null;
        return boot();
      }
    } else if (!proc && U.endsWith(':' + PORT) && process.platform === 'win32') {
      const pid = +(fs.existsSync(PID) && fs.readFileSync(PID, 'utf8'));
      if (pid && /run\.exe/i.test(execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/NH'], { encoding: 'utf8', windowsHide: true }))) {
        proc = { pid };
        mine = true;
      }
    } // left over from a run that was cut off
    up = true;
    return true;
  })().finally(() => {
    starting = null;
  }));
}
async function voices() {
  if (kind !== 'engine' || !(await boot())) return [];
  const l = await (await fetch(U + '/speakers')).json();
  return l.map((p) => ({ name: p.name.split(/[（(]/)[0], styles: p.styles.map((s) => ({ id: s.id, name: s.name })) }));
}
const NONE = Buffer.alloc(0); // no sound here: the page speaks it with the browser's voice
// AivisSpeech puts up to 0.2 s of silence before the first word. On her first phrase that is pure waiting, so all but a breath of it goes.
function trim(b) {
  try {
    let o = 12;
    while (b.toString('latin1', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4);
    const at = o + 8,
      n = Math.min(b.readUInt32LE(o + 4), b.length - at) >> 1,
      rate = b.readUInt32LE(24);
    let top = 0;
    for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(b.readInt16LE(at + i * 2)));
    if (top < 300) return b;
    let i = 0;
    while (i < n && Math.abs(b.readInt16LE(at + i * 2)) < top * 0.012) i++;
    i -= Math.round(rate * 0.025);
    if (i <= 0) return b;
    const out = Buffer.concat([b.subarray(0, at), b.subarray(at + i * 2)]),
      fade = Math.round(rate * 0.004);
    for (let k = 0; k < fade; k++) out.writeInt16LE(Math.round((out.readInt16LE(at + k * 2) * k) / fade), at + k * 2);
    out.writeUInt32LE(out.length - 8, 4);
    out.writeUInt32LE((n - i) * 2, o + 4);
    return out;
  } catch {
    return b;
  }
}
async function raw(...a) {
  try {
    const b = await make(...a);
    bad = 0;
    return b;
  } catch (e) {
    if (card && mine && kind === 'engine' && ++bad > 1) {
      fell(); // a card that gives up hands over to the processor
      gpu(false);
    }
    throw e;
  }
}
async function make(text, first, id, speed) {
  if (kind === 'browser') return NONE;
  if (kind === 'api') {
    const s = S.of('voice'),
      r = await fetch(s.url + '/audio/speech', {
        method: 'POST',
        headers: { ...S.auth(s), 'content-type': 'application/json' },
        body: JSON.stringify({ model: s.model, voice: s.voice, input: text, response_format: 'wav', speed }),
        signal: AbortSignal.timeout(20000),
      });
    if (!r.ok) throw Error('voice ' + r.status);
    const b = Buffer.from(await r.arrayBuffer());
    return first ? trim(b) : b;
  }
  const q = await (
    await fetch(`${U}/audio_query?speaker=${id}&text=${encodeURIComponent(text)}`, { method: 'POST', signal: AbortSignal.timeout(15000) })
  ).json();
  Object.assign(q, {
    speedScale: speed,
    prePhonemeLength: first ? 0.02 : 0.06,
    postPhonemeLength: 0.1,
    outputSamplingRate: 24000,
    outputStereo: false,
  });
  const w = await fetch(`${U}/synthesis?speaker=${id}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(q),
    signal: AbortSignal.timeout(20000),
  });
  if (!w.ok) throw Error('voice ' + w.status);
  const b = Buffer.from(await w.arrayBuffer());
  return first ? trim(b) : b;
}
const fileOf = (id, speed, t) =>
  path.join(
    CACHE,
    String(id),
    crypto
      .createHash('sha1')
      .update(speed + '|' + t)
      .digest('hex') + '.wav',
  );
/* Many voices come with moods (うれしい, せつなめ…). Her face picks the matching one. */
const MOOD = {
  happy: /嬉|うれし|uresi|happy|幸せ|喜び|じょうきげん|positive|あまあま/i,
  laugh: /嬉|うれし|uresi|happy|幸せ|喜び|じょうきげん|positive|あまあま/i,
  tease: /からかい|silly|あまあま/i,
  shy: /照|あまあま/i,
  sad: /悲|かなし|kanasi|せつな|sad|negative/i,
  angry: /怒|anger|angry|不機嫌|ふきげん/i,
  surprised: /驚|おどろ|odoroki|surprise/i,
};
let moods = {},
  moody = true;
const idFor = (look) => (moody && moods[look]) || style;
let chain = Promise.resolve();
function say(text, { first = false, speed = 1, look = null, live = () => true } = {}) {
  // one at a time, in order; a cancelled line is skipped
  if (kind === 'browser') return Promise.resolve(NONE);
  const id = idFor(look),
    k = id + '|' + speed + '|' + text;
  if (first && mem.has(k)) return Promise.resolve(mem.get(k));
  const job = chain.then(async () => {
    if (!live()) return null;
    return raw(text, first, id, speed);
  });
  chain = job.catch(() => {});
  return job;
}
let more = () => [];
let round = 0,
  busy = () => false; // nothing is made ahead of time while they are talking
async function warm(id, speed = 1, mood = true) {
  // engine up, her model loaded, first words ready
  last = [id, speed, mood];
  const me = ++round;
  kind = await choose();
  if (me !== round) return false;
  if (kind !== 'engine') {
    style = null;
    moods = {};
    mem.clear();
    set('ready');
    tell(state);
    return true;
  }
  if (!(await boot())) {
    if (state !== 'missing') set('off');
    return false;
  }
  const l = await voices(),
    who = l.find((x) => x.styles.some((s) => s.id === id)) || l[0];
  if (!who || me !== round) return false;
  style = who.styles.some((s) => s.id === id) ? id : who.styles[0].id;
  moody = mood;
  moods = {};
  for (const [k, re] of Object.entries(MOOD)) {
    const s = who.styles.find((x) => re.test(x.name));
    if (s) moods[k] = s.id;
  }
  set('loading');
  await raw('うん。', true, style, speed);
  await raw('今日はどんな一日だったの？', false, style, speed);
  if (me !== round) return false;
  set('ready');
  (async () => {
    // her usual first words in every mood, kept on disk for next time
    const jobs = [
      ...OPENERS.map((t) => [t, null]),
      ['', null],
      ...more(),
      ...['happy', 'laugh', 'tease', 'surprised', 'sad'].flatMap((m) => OPENERS.map((t) => [t, m])),
    ];
    for (const [t, look] of jobs) {
      if (me !== round) return;
      if (!t) {
        tell(state);
        continue;
      }
      const at = idFor(look),
        k = at + '|' + speed + '|' + t,
        f = fileOf(at, speed, t);
      if (mem.has(k)) continue;
      if (!fs.existsSync(f))
        while (busy()) {
          await new Promise((r) => setTimeout(r, 400));
          if (me !== round) return;
        }
      if (fs.existsSync(f)) {
        mem.set(k, trim(fs.readFileSync(f)));
        continue;
      }
      const b = await say(t, { speed, first: true, look }).catch(() => null);
      if (b) {
        mem.set(k, b);
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, b);
      }
    }
    tell(state);
  })();
  return true;
}
// Windows puts an unused engine to sleep; one unheard word at the start of a call wakes it before it is needed.
const poke = (speed = 1) => {
  if (state !== 'ready' || style == null || kind !== 'engine') return;
  const job = chain.then(() => raw('うん。', false, style, speed));
  chain = job.catch(() => {});
};
const ready = (t, speed = 1, look = null) => mem.has(idFor(look) + '|' + speed + '|' + t);
async function gpu(on) {
  // swap the engine over; she is silent for the time it takes to start
  if (card === !!on) return;
  card = !!on;
  bad = 0;
  if (!up || !mine) return;
  round++;
  set('loading');
  stop();
  for (let i = 0; i < 40 && (await ping()); i++) await new Promise((r) => setTimeout(r, 250));
  if (last) return warm(...last);
}
function stop() {
  if (proc && mine) {
    try {
      if (process.platform !== 'win32') proc.kill();
      else spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } catch {
      /* gone */
    }
  }
  try {
    fs.unlinkSync(PID);
  } catch {
    /* none */
  }
  proc = null;
  up = false;
}
module.exports = {
  trim,
  poke,
  gpu,
  fell: (f) => {
    fell = f;
  },
  kind: () => kind,
  OPENERS,
  boot,
  warm,
  say,
  voices,
  ready,
  stop,
  state: () => state,
  style: () => style,
  moods: () => moods,
  watch: (f) => {
    tell = f;
  },
  pauseWhile: (f) => {
    busy = f;
  },
  also: (f) => {
    more = f;
  },
  count: () => mem.size,
};
