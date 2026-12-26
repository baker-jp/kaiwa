'use strict';
// The graphics card switch, without a real engine: 1) it moves over when asked, 2) a card that cannot start or gives up hands over to the processor.
const cp = require('child_process'),
  os = require('os'),
  fs = require('fs'),
  path = require('path'),
  real = cp.spawn,
  D = fs.mkdtempSync(path.join(os.tmpdir(), 'kw-card-')),
  PORT = 47550;
process.env.KAIWA_DATA = D;
process.env.KAIWA_VOICE_PORT = String(PORT);
process.env.KAIWA_CACHE = D;
process.env.KAIWA_VOICE_EXE = process.execPath;
delete process.env.KAIWA_VOICE_GPU;
process.env.KAIWA_VOICE = 'engine';
const stub = path.join(D, 'engine.cjs');
fs.writeFileSync(
  stub,
  `const card = process.argv.includes('--use_gpu'), how = process.env.CARD; if (card && how === 'nostart') process.exit(1); let n = 0;
const wav = Buffer.alloc(44 + 9600); wav.write('RIFF', 0); wav.writeUInt32LE(9636, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(9600, 40);
require('http').createServer((q, r) => { if (q.url === '/version') return r.end(card ? '"card"' : '"cpu"'); if (q.url === '/speakers') return r.end(JSON.stringify([{ name: 'x', styles: [{ id: 1, name: 'n' }] }])); if (q.url.startsWith('/audio_query')) return r.end('{}'); if (card && how === 'dies' && ++n > 3) { r.statusCode = 500; return r.end(); } r.end(wav); }).listen(${PORT}, '127.0.0.1'); setTimeout(() => process.exit(), 60e3);`,
);
cp.spawn = (f, a, o) => real(f, f === process.execPath ? [stub, ...a] : a, o);
const V = require('../src/voice.cjs');
let ok = 0,
  no = 0,
  fell = 0;
V.fell(() => fell++);
const is = (n, c) => {
    c ? ok++ : no++;
    if (!c) console.log('FAIL', n);
  },
  on = async () => {
    try {
      return await (await fetch('http://127.0.0.1:' + PORT + '/version')).json();
    } catch {
      return null;
    }
  },
  till = async (f, ms = 9000) => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      if (await f()) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  };
(async () => {
  is('starts on the processor', (await V.warm(1, 1, false)) && (await on()) === 'cpu');
  await V.gpu(true);
  is('moves to the card', (await on()) === 'card' && V.state() === 'ready');
  is('speaks there', (await V.say('ほら。'))?.length > 100);
  await V.gpu(false);
  is('and back', (await on()) === 'cpu' && V.state() === 'ready' && !fell);
  process.env.CARD = 'nostart';
  await V.gpu(true);
  is('a card that cannot start', (await on()) === 'cpu' && V.state() === 'ready' && fell === 1);
  await V.gpu(false);
  process.env.CARD = 'dies';
  fell = 0;
  await V.gpu(true);
  await till(() => V.state() === 'ready');
  for (let i = 0; i < 6; i++) await V.say('だめ' + i + '。').catch(() => null);
  is('a card that gives up', (await till(async () => (await on()) === 'cpu' && V.state() === 'ready')) && fell === 1);
  is('and speaks again', (await V.say('戻った。').catch(() => null))?.length > 100);
  V.stop();
  await new Promise((r) => setTimeout(r, 700));
  is('nothing left running', (await on()) === null);
  fs.rmSync(D, { recursive: true, force: true });
  console.log(ok, 'ok,', no, 'failed');
  process.exit(no ? 1 : 0);
})();
