'use strict';
// Everything that is fetched after the install: her ears, her voice, the first character. Each file has its size and its fingerprint, a broken download goes on where it stopped, and nothing counts as there before it is whole.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFile } = require('child_process'), at = require('../place.cjs');
const HF = 'https://huggingface.co/', SHERPA = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/', KANARIA = HF + 'Parakeet-Inc/kanaria/resolve/main/onnx/v1_0/', REAZON = HF + 'reazon-research/reazonspeech-k2-v2/resolve/main/', MAO = 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/5-r.6/Samples/Resources/Mao/', SPEECH = () => process.env.KAIWA_SPEECH || (at.installed ? at('speech') : path.join(require('os').homedir(), 'kaiwa-speech'));
/* to: where it lies; url; size in bytes; sha: its SHA-256 (none: a small text file). pack: what to take out of an archive. */
const PARTS = {
  ears: { need: true, by: 'Kanaria (Parakeet Inc., Apache 2.0), Silero VAD (MIT)', files: () => [
    [at('models/vad/silero_vad.onnx'), SHERPA + 'asr-models/silero_vad.onnx', 643854, '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6'],
    [at('models/kanaria/tokens.txt'), KANARIA + 'tokens.txt', 45861], [at('models/kanaria/decoder.onnx'), KANARIA + 'decoder.onnx', 11796276, 'c707b1ec5a984187731492ffe7fdcf71d07c3100d00994df95407dd0814b456b'],
    [at('models/kanaria/joiner.onnx'), KANARIA + 'joiner.onnx', 10748942, 'd5adbd7cc44de800307c89b55dfc3f6aa7888b071c553e367618c563d5f9071e'], [at('models/kanaria/encoder.onnx'), KANARIA + 'encoder.q8.onnx', 264416316, '462b7554baad4a64ec9272cfe5126904c296c5be7e6ca6ada9aa4709d33af115']] },
  more: { by: 'ReazonSpeech k2 (Apache 2.0), NVIDIA Parakeet 110M (CC BY 4.0), 3D-Speaker CAM++ (Apache 2.0)', files: () => [
    [at('print/campplus.onnx'), SHERPA + 'speaker-recongition-models/3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx', 28281165, '53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b'],
    [at('models/reazon/tokens.txt'), REAZON + 'tokens.txt', 45754], [at('models/reazon/decoder.onnx'), REAZON + 'decoder-epoch-99-avg-1.int8.onnx', 2959337, '8f0bff94d38797b03b762634ed03211a8e303d06cc4603cdd0cf4199d6eb1485'],
    [at('models/reazon/joiner.onnx'), REAZON + 'joiner-epoch-99-avg-1.int8.onnx', 2696970, '49cc7ea1d3d35a40a27442db5e89996da64bf0e683a903dce76e99e57a12e4de'], [at('models/reazon/encoder.onnx'), REAZON + 'encoder-epoch-99-avg-1.int8.onnx', 154670139, '2c7bd08a8a99f9ddd0d9e458456577b1f6279214e51426f114f9eced44c54e1d'],
    [at('models/english.tar.bz2'), SHERPA + 'asr-models/sherpa-onnx-nemo-parakeet_tdt_transducer_110m-en-36000-int8.tar.bz2', 108035095, 'f628312e9fdf8686374cb01a69425c41732529d540860311f16f37cbc32cfe9b', { to: at('models/english'), last: 'tokens.txt', only: ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'] }]] },
  voice: { card: 4, by: 'Irodori-TTS v5 (Aratako, MIT), speech.cpp (MIT)', files: () => [
    [path.join(SPEECH(), 'app.zip'), 'https://github.com/nyosegawa/speech.cpp/releases/download/v0.20.1/speech-0.20.1-windows-x64-vulkan.zip', 21354414, 'a90f76ba7594bdb220557a745602df0082bc1742bcba5fee61fd108233b4ffc9', { to: path.join(SPEECH(), 'app'), last: 'speech.exe' }],
    [path.join(SPEECH(), 'models/irodori-mf.gguf'), HF + 'sakasegawa/Irodori-TTS-v5-Small-MF-GGUF/resolve/main/Irodori-TTS-1.3B-MF-v5-Q8_0.gguf', 1647491296, '4f490910588f6ca63165a397c822f7435d438830bbcbb68b36682c96b163d507']] },
  deep: { card: 6, by: 'Cohere Transcribe 2.0 (Apache 2.0), speech.cpp (MIT)', files: () => [PARTS.voice.files()[0],
    [path.join(SPEECH(), 'models/cohere.gguf'), HF + 'sakasegawa/cohere-transcribe-2.0-GGUF/resolve/main/cohere-transcribe-2.1B-v2.0-Q4_K.gguf', 1223161888, 'f211ccfaa8babe6765906848b49d4e348d40f7132cae4634ba68664f440615c2']] },
  mao: { terms: ['https://www.live2d.com/eula/live2d-free-material-license-agreement_en.html', 'https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html'], by: 'Live2D Inc.', files: () => [[at('lib/live2dcubismcore.min.js'), 'https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js', 208000], [at('avatars/mao/Mao.model3.json'), MAO + 'Mao.model3.json', 6000, null, { model: MAO }]] },
};
const size = (f) => { try { return fs.statSync(f).size; } catch { return -1; } }, mark = (f) => f + '.ok';
const there = ([to, , , , pack]) => (pack?.to ? fs.existsSync(path.join(pack.to, pack.last)) : pack?.model ? fs.existsSync(mark(to)) : size(to) > 0);
const have = (id) => PARTS[id].files().every(there), bytes = (id) => PARTS[id].files().filter((f) => !there(f)).reduce((n, f) => n + f[2], 0) + (id === 'mao' && !have(id) ? 9e6 : 0);
const tar = (args, cwd) => new Promise((ok, no) => execFile(process.platform === 'win32' ? path.join(process.env.WINDIR || 'C:/Windows', 'System32/tar.exe') : 'tar', args, { cwd, windowsHide: true }, (e) => (e ? no(Error('unpack')) : ok())));
const home = (d, f, deep = 3) => (fs.existsSync(path.join(d, f)) ? d : deep && fs.readdirSync(d, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => home(path.join(d, x.name), f, deep - 1)).find(Boolean)) || null; // the folder in an unpacked archive that holds this file
const print = (f) => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', (d) => h.update(d)).on('error', no).on('end', () => ok(h.digest('hex'))); });

const S = { on: false, l: [], got: 0, all: 0, now: null, why: null }; let stop = null, done = () => {}, turn = Promise.resolve();
async function fetchTo(url, to, sha, count, signal) { // goes on where an earlier try stopped
  const part = to + '.part'; fs.mkdirSync(path.dirname(to), { recursive: true });
  for (let n = 0; ; n++) {
    let from = Math.max(0, size(part)); count(from, true);
    try {
      const quiet = new AbortController(), r0 = AbortSignal.any([signal, quiet.signal]); let t = setTimeout(() => quiet.abort(), 30e3);
      try {
        const r = await fetch(url, { signal: r0, headers: from ? { range: `bytes=${from}-` } : {} }); if (r.status === 416) { fs.renameSync(part, part + '.bad'); throw Error('again'); } if (!r.ok) throw Object.assign(Error('http ' + r.status), { hard: r.status === 404 || r.status === 403 });
        if (from && r.status !== 206) { from = 0; count(0, true); } const out = fs.createWriteStream(part, { flags: from ? 'a' : 'w' }); let bad = null; out.on('error', (e) => { bad = e; });
        try { for await (const c of r.body) { if (bad) throw bad; clearTimeout(t); t = setTimeout(() => quiet.abort(), 30e3); if (!out.write(c)) await new Promise((k) => { const f = () => { out.off('drain', f); out.off('error', f); k(); }; out.on('drain', f); out.on('error', f); }); count(c.length); } } finally { await new Promise((k) => out.end(k)); } if (bad) throw bad;
      } finally { clearTimeout(t); }
      if (sha && await print(part) !== sha) { fs.writeFileSync(part, ''); throw Error('not the right file'); }
      return fs.renameSync(part, to);
    } catch (e) { if (signal.aborted) throw Error('stopped'); if (e.hard || e.code === 'ENOSPC' || n >= 5) throw e; await new Promise((k) => setTimeout(k, 800 * 2 ** n)); }
  }
}
/* The voices that come with the program go where he can add his own. */
function starters() { const from = path.join(__dirname, '../voices'), to = path.join(SPEECH(), 'voices'); if (!fs.existsSync(from)) return; fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) if (/\.gguf$/.test(f) && !fs.existsSync(path.join(to, f))) fs.copyFileSync(path.join(from, f), path.join(to, f)); }
async function one(id, signal, add) {
  if (id === 'voice') starters();
  for (const f of PARTS[id].files()) {
    if (there(f)) continue; const [to, url, , sha, pack] = f; let was = 0; const count = (n, whole) => { if (whole) { add(n - was); was = n; } else { add(n); was += n; } };
    if (size(to) < 1) await fetchTo(url, to, sha, count, signal);
    if (pack?.model) { // a Live2D character is one small list that names all its files
      const l = JSON.parse(fs.readFileSync(to, 'utf8')).FileReferences, sounds = new Set(Object.values(l.Motions || {}).flat().map((m) => m.Sound)), files = new Set(); JSON.stringify(l, (k, v) => { if (typeof v === 'string' && /^[\w./ -]+\.\w+$/.test(v) && !v.includes('..') && !sounds.has(v)) files.add(v); return v; }); const dir = path.dirname(to);
      fs.writeFileSync(path.join(dir, 'kaiwa.json'), JSON.stringify({ view: { z: 1 }, box: { x: 800, y: 700, w: 4280, h: 7480 }, fixed: { ParamSphereOn: 0 } })); const todo = [...files].filter((x) => size(path.join(dir, x)) < 1); await Promise.all([0, 1, 2, 3].map(async () => { for (let x; (x = todo.pop());) await fetchTo(pack.model + x, path.join(dir, x), null, count, signal); })); fs.writeFileSync(mark(to), '1');
    } else if (pack) { const tmp = pack.to + '.new'; fs.mkdirSync(tmp, { recursive: true }); await tar(['-xf', to, '-C', tmp], path.dirname(to)); const root = home(tmp, pack.last); if (!root) throw Error('unpack'); fs.mkdirSync(pack.to, { recursive: true }); const l = pack.only || fs.readdirSync(root); for (const x of [...l.filter((y) => y !== pack.last), pack.last]) fs.renameSync(path.join(root, x), path.join(pack.to, x)); /* the last one is the sign that all of it is there */ for (const x of [tmp, to]) fs.rmSync(x, { recursive: true, force: true }); }
  }
}
function get(ids) { // adds to what is running already
  const l = ids.filter((id) => Object.hasOwn(PARTS, id) && !have(id) && !S.l.includes(id)); if (!l.length) return state(); if (!S.on) { S.got = S.all = 0; S.l = []; stop = new AbortController(); } S.why = null; S.on = true; S.l.push(...l); for (const id of l) S.all += bytes(id);
  const my = stop; turn = turn.then(async () => { for (const id of l) { if (my.signal.aborted) break; S.now = id; try { const need = bytes(id), free = fs.statfsSync(fs.existsSync(at.HOME) ? at.HOME : path.dirname(at.HOME)); if (free.bavail * free.bsize < need * 1.15 + 3e8) throw Object.assign(Error('full'), { code: 'ENOSPC' }); await one(id, my.signal, (n) => { S.got += n; }); done(id); } catch (e) { if (!my.signal.aborted) { S.why = e.code === 'ENOSPC' ? 'full' : /fetch failed|abort|terminated|network|socket/i.test(e.message + e.name) ? 'net' : 'fail'; console.warn('download', id, e.message); if (S.why !== 'fail') my.abort(); /* one bad part does not hold up the others */ } } } S.l = S.l.filter((id) => !l.includes(id)); if (!S.l.length || my.signal.aborted) { S.on = false; S.now = null; S.l = []; } }); return state();
}
const state = () => ({ on: S.on, now: S.now, l: [...S.l], got: Math.max(0, S.got), all: Math.max(S.all, S.got), why: S.why, parts: Object.keys(PARTS).map((id) => ({ id, have: have(id), size: bytes(id), need: !!PARTS[id].need, card: PARTS[id].card || 0, terms: PARTS[id].terms || null, by: PARTS[id].by })) });
module.exports = { PARTS, get, state, have, stop() { stop?.abort(); return state(); }, idle: () => turn, onDone(f) { done = f; } };
