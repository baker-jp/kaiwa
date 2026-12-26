'use strict';
// Looks at this computer and at what is set up, and suggests what to use.
//   npm run check             only looks
//   npm run check -- --test   also sends one short made-up sentence through the AI, the voice and the speech recognition
//   npm run check -- --json   the same facts for a program to read
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { execFile } = require('child_process'),
  { has } = require('./common.cjs');
const S = require('../src/services.cjs'),
  json = process.argv.includes('--json'),
  test = process.argv.includes('--test');
const run = (cmd, args) => new Promise((r) => execFile(cmd, args, { timeout: 8000, windowsHide: true }, (e, out) => r(e ? '' : String(out).trim())));
const answers = async (url) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1200) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
};

async function cards() {
  // [{ name, gb }]
  const nv = await run('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits']);
  if (nv)
    return nv.split('\n').map((l) => {
      const [name, mb] = l.split(',');
      return { name: name.trim(), gb: Math.round(mb / 1024) };
    });
  if (process.platform === 'win32') {
    const out = await run('powershell', [
      '-NoProfile',
      '-Command',
      "Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -ErrorAction SilentlyContinue | ForEach-Object { $_.DriverDesc + '|' + $_.'HardwareInformation.qwMemorySize' }",
    ]);
    return out
      .split('\n')
      .map((l) => l.trim().split('|'))
      .filter((x) => x[0] && +x[1])
      .map(([name, b]) => ({ name, gb: Math.round(b / 2 ** 30) }));
  }
  if (process.platform === 'darwin' && os.arch() === 'arm64')
    return [{ name: os.cpus()[0].model + ' (shared memory)', gb: Math.round((os.totalmem() / 2 ** 30) * 0.7) }];
  return [];
}
function local(gb) {
  // what an ordinary graphics card can hold next to the desktop; sizes from ollama.com/library
  if (gb >= 24) return { model: 'qwen3.8:27b', note: '18 GB download. The best local choice.' };
  if (gb >= 10) return { model: 'gemma4', note: '7 GB download. Works, but she will be noticeably simpler than with an online AI.' };
  if (gb >= 8) return { model: 'gemma4:e2b', note: '5 GB download. Only for trying it out. An online AI is much better on this card.' };
  return { model: null, note: 'Use an online AI. This graphics card is too small for good local Japanese.' };
}
(async () => {
  const [gpu, aivis, voicevox, ollama, lm] = await Promise.all([
    cards(),
    answers('http://127.0.0.1:10101/version'),
    answers('http://127.0.0.1:50021/version'),
    answers('http://127.0.0.1:11434/api/tags'),
    answers('http://127.0.0.1:1234/v1/models'),
  ]);
  const best = gpu.sort((a, b) => b.gb - a.gb)[0],
    L = process.env.LOCALAPPDATA || '',
    B = require('../src/brain.cjs');
  const engine = aivis
    ? 'AivisSpeech is running'
    : voicevox
      ? 'VOICEVOX is running'
      : fs.existsSync(L + '/Programs/AivisSpeech/AivisSpeech-Engine/run.exe')
        ? 'AivisSpeech is installed'
        : fs.existsSync(L + '/Programs/VOICEVOX/vv-engine/run.exe')
          ? 'VOICEVOX is installed'
          : '';
  const facts = {
    system: `${process.platform} ${os.release()} ${os.arch()}`,
    node: process.version,
    cpu: `${os.cpus()[0]?.model.trim()}, ${os.cpus().length} threads`,
    memoryGB: Math.round(os.totalmem() / 2 ** 30),
    graphics: gpu,
    localModel: local(best?.gb || 0),
    ollama: ollama ? ollama.models.map((m) => m.name) : null,
    lmStudio: lm ? lm.data.map((m) => m.id) : null,
    claudeCode: !!B.locate(),
    voiceEngine: engine || null,
    speechModel: has('models/kanaria/encoder.onnx'),
    englishModel: has('models/english/encoder.int8.onnx'),
    character: has('avatars/mao/Mao.model3.json') && has('public/lib/live2dcubismcore.min.js'),
    pageBuilt: has('public/app.js'),
    pcControl: process.platform === 'win32' && has('src/hands.exe'),
    chosen: Object.fromEntries(
      Object.entries(S.view()).map(([g, s]) => [g, { id: s.id, model: s.model, small: s.small, url: s.url, hasKey: s.hasKey }]),
    ),
    brainMissing: S.missing(),
  };
  const row = (k, v) => json || console.log(`${k.padEnd(20)}${v}`);
  row('System', facts.system + ', Node ' + facts.node);
  row('Processor', facts.cpu);
  row('Memory', facts.memoryGB + ' GB');
  row('Graphics card', gpu.map((g) => `${g.name}, ${g.gb} GB`).join(' / ') || 'could not be read');
  row('Local AI', facts.localModel.model ? `${facts.localModel.model}. ${facts.localModel.note}` : facts.localModel.note);
  row('Ollama', ollama ? 'running, models: ' + (facts.ollama.join(', ') || 'none yet') : 'not running');
  if (lm) row('LM Studio', 'running, models: ' + facts.lmStudio.join(', '));
  row('Claude Code', facts.claudeCode ? 'found' : 'not found');
  row('Voice engine', engine || 'none, so the browser voice is used. AivisSpeech is free and sounds best: https://aivis-project.com/');
  row('Speech recognition', facts.speechModel ? 'ready' : 'no model yet: npm run setup');
  row('Character', facts.character ? 'ready' : 'not downloaded: npm run setup');
  row('Page', facts.pageBuilt ? 'ready' : 'not built: npm run setup');
  row('PC control', facts.pcControl ? 'ready' : process.platform === 'win32' ? 'not built: npm run setup' : 'Windows only');
  const b = S.of('brain'),
    WHY = {
      key: 'an API key',
      url: 'an address',
      model: 'a model name',
      signin: 'ChatGPT plan authorization in Settings',
      catalog: 'the ChatGPT model list in Settings',
      ineligible: 'an eligible ChatGPT account',
      planLimit: 'available ChatGPT plan usage',
    };
  row('AI in use', `${b.name}${b.model ? ', ' + b.model : ''}${facts.brainMissing ? ' (still needs ' + WHY[facts.brainMissing] + ')' : ''}`);
  row('Speech in use', S.of('ears').name);
  row('Voice in use', S.of('voice').name);
  let failed = false;
  if (test) {
    json || console.log('\nTests');
    const V = require('../src/voice.cjs'),
      t = (facts.tests = {});
    const step = async (k, f) => {
      const t0 = Date.now();
      try {
        t[k] = { ok: true, ...(await f()), ms: Date.now() - t0 };
      } catch (e) {
        failed = true;
        t[k] = { ok: false, error: e.message };
      }
      row(k, t[k].ok ? `works. ${t[k].say}` : 'FAILED: ' + t[k].error);
    };
    await step('AI', async () => {
      if (facts.brainMissing) throw Error('needs ' + WHY[facts.brainMissing] + '. Open Kaiwa settings.');
      const L = B.line(B.system({ card: require('../src/card.cjs').clean({}), level: 'normal', recast: 'standard' }), 'sonnet'),
        go = Date.now();
      let first = 0;
      const r = await L.send([{ type: 'text', text: 'うちの犬、モカっていうんだ。もう八歳なんだよね。' }], (x) => {
        if (!first && /[、。？！]/.test(B.parse(x, false).ja)) first = Date.now() - go;
      });
      L.stop();
      const REASON = {
        auth: 'the API key or sign-in was refused',
        limit: 'the usage limit is reached, or there is no credit',
        model: 'the service does not accept this model name',
        net: 'no answer from the service',
      };
      if (!r.ok) throw Error(REASON[r.why] || 'the service answered with an error');
      return {
        first,
        say: `First words after ${first} ms${first > 2500 ? ', which is slow for talking. Try a smaller or faster model.' : ''}: ${B.parse(r.text, true).ja}`,
      };
    });
    let wav = null;
    await step('Voice', async () => {
      if (!(await V.warm(null))) throw Error('the voice engine did not start');
      if (V.kind() === 'browser') return { say: 'The browser speaks. This can only be heard in the app.' };
      const go = Date.now();
      wav = await V.say('今日はいい天気ですね。', {});
      if (!wav?.length) throw Error('no sound came back');
      return { say: `${V.kind() === 'engine' ? 'Voice engine' : 'Online voice'}, ${Date.now() - go} ms for one sentence` };
    });
    await step('Speech', async () => {
      // the voice above is played into the ears
      const E = require('../src/ears.cjs');
      if (!E.can()) throw Error('nothing to recognise speech with. Run "npm run setup" or choose an online service.');
      if (!wav?.length) {
        await E.hear(new Float32Array(16000));
        return { say: 'It loads. Say something in the app to try it.' };
      }
      let at = 12,
        rate = 24000,
        data = null;
      while (at + 8 <= wav.length) {
        const id = wav.toString('latin1', at, at + 4),
          n = wav.readUInt32LE(at + 4);
        if (id === 'fmt ') rate = wav.readUInt32LE(at + 12);
        if (id === 'data') {
          data = wav.subarray(at + 8, Math.min(wav.length, at + 8 + n));
          break;
        }
        at += 8 + n + (n & 1);
      }
      const x = new Float32Array(Math.floor((data.length / 2) * (16000 / rate)));
      for (let i = 0; i < x.length; i++) x[i] = data.readInt16LE(Math.min(data.length / 2 - 1, Math.floor((i * rate) / 16000)) * 2) / 32768;
      const r = await E.hear(x);
      if (!r.text) throw Error('it understood nothing');
      return { say: `Heard: ${r.text}` };
    });
    V.stop?.();
  }
  if (json) console.log(JSON.stringify(facts, null, 1));
  process.exit(failed ? 1 : 0);
})();
