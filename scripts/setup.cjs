'use strict';
// Gets everything that is not part of this repository and prepares the page.
//   npm run setup                         asks before each download
//   npm run setup -- --yes                downloads everything without asking
//   npm run setup -- --yes --no-speech --no-english --no-character      leaves parts out
const fs = require('fs'),
  path = require('path'),
  { execFileSync } = require('child_process'),
  { Readable } = require('stream'),
  { pipeline } = require('stream/promises');
const { ROOT, ask, has } = require('./common.cjs');
const args = new Set(process.argv.slice(2)),
  SHERPA = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models';
const SPEECH = 'https://huggingface.co/Parakeet-Inc/kanaria/resolve/main/onnx/v1_0',
  GIRL = 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/5-r.6/Samples/Resources/Mao';

async function wanted(part, question) {
  if (args.has('--no-' + part)) return false;
  if (args.has('--yes')) return true;
  if (!process.stdin.isTTY) throw Error('Add --yes when nobody can answer questions, for example: npm run setup -- --yes');
  return !/^n/i.test(await ask(`${question} [Y/n] `));
}

async function download(url, file) {
  const target = path.join(ROOT, file);
  if (fs.existsSync(target)) return;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const answer = await fetch(url);
  if (!answer.ok) throw Error(`${url} answered with ${answer.status}`);
  const size = Number(answer.headers.get('content-length')) / 1e6;
  if (size > 1) console.log(`  ${file} (${size.toFixed(0)} MB)`);
  await pipeline(Readable.fromWeb(answer.body), fs.createWriteStream(target + '.part'));
  fs.renameSync(target + '.part', target);
}

async function character() {
  await download('https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js', 'public/lib/live2dcubismcore.min.js');
  await download(`${GIRL}/Mao.model3.json`, 'avatars/mao/Mao.model3.json');
  const model = JSON.parse(fs.readFileSync(path.join(ROOT, 'avatars/mao/Mao.model3.json'), 'utf8')).FileReferences;
  const sounds = Object.values(model.Motions || {})
    .flat()
    .map((m) => m.Sound)
    .filter(Boolean);
  const files = new Set();
  JSON.stringify(model, (k, v) => {
    if (typeof v === 'string' && /\.\w+$/.test(v) && !sounds.includes(v)) files.add(v);
    return v;
  });
  // How the page shows her: closer than the whole figure, without her floating magic lights.
  fs.writeFileSync(path.join(ROOT, 'avatars/mao/kaiwa.json'), JSON.stringify({ view: { z: 1.05 }, fixed: { ParamSphereOn: 0 } }, null, 2) + '\n');
  await Promise.all([...files].map((f) => download(`${GIRL}/${f}`, `avatars/mao/${f}`)));
}

function helpers() {
  // two small Windows programs, built here from their source: hands (open apps, volume) and reach (read and press what is on the screen, music controls)
  const W = process.env.WINDIR || 'C:/Windows',
    F = path.join(W, 'Microsoft.NET/Framework64/v4.0.30319'),
    M = path.join(W, 'System32/WinMetadata'),
    csc = path.join(F, 'csc.exe');
  if (!fs.existsSync(csc)) return console.log('  Windows has no C# compiler here, so PC control stays off.');
  const refs = {
    hands: ['/target:exe', '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll'],
    reach: [
      '/target:winexe',
      '/platform:x64',
      ...['System.Runtime.dll', 'System.Runtime.WindowsRuntime.dll', 'System.Runtime.InteropServices.WindowsRuntime.dll'].map(
        (x) => '/r:' + path.join(F, x),
      ),
      ...['Windows.Media.winmd', 'Windows.Foundation.winmd', 'Windows.Storage.winmd'].map((x) => '/r:' + path.join(M, x)),
      ...['UIAutomationClient.dll', 'UIAutomationTypes.dll', 'WindowsBase.dll'].map((x) => '/r:' + path.join(F, 'WPF', x)),
    ],
  };
  for (const [name, args] of Object.entries(refs)) {
    const exe = path.join(ROOT, `src/${name}.exe`),
      cs = path.join(ROOT, `src/${name}.cs`);
    if (fs.existsSync(exe) && fs.statSync(exe).mtimeMs > fs.statSync(cs).mtimeMs) continue;
    try {
      execFileSync(csc, ['/nologo', '/optimize', ...args, '/out:' + exe, cs], { stdio: 'pipe' });
      console.log(`  Built src/${name}.exe`);
    } catch (e) {
      console.log(`  Could not build src/${name}.exe, so part of the PC control stays off.\n` + String(e.stdout || e.message).slice(0, 600));
    }
  }
}

(async () => {
  console.log('Voice detector (Silero VAD, MIT, 1 MB)');
  await download(`${SHERPA}/silero_vad.onnx`, 'models/vad/silero_vad.onnx');

  console.log('\nJapanese speech recognition on this computer (Kanaria by Parakeet Inc., Apache 2.0, about 290 MB). Free and private.');
  if (has('models/kanaria/encoder.onnx') || (await wanted('speech', 'Download it? Say no only if you will use an online service.')))
    for (const f of ['tokens.txt', 'decoder.onnx', 'joiner.onnx', 'encoder.q8.onnx'])
      await download(`${SPEECH}/${f}`, `models/kanaria/${f === 'encoder.q8.onnx' ? 'encoder.onnx' : f}`);

  console.log('\nEnglish speech recognition, for short English sentences and videos (NVIDIA Parakeet, CC BY 4.0, about 110 MB). Optional.');
  if (!has('models/english/encoder.int8.onnx') && (await wanted('english', 'Download it?'))) {
    const pack = 'sherpa-onnx-nemo-parakeet_tdt_transducer_110m-en-36000-int8',
      at = path.join(ROOT, 'models');
    await download(`${SHERPA}/${pack}.tar.bz2`, `models/${pack}.tar.bz2`);
    execFileSync(
      process.platform === 'win32' ? path.join(process.env.WINDIR || 'C:/Windows', 'System32/tar.exe') : 'tar',
      ['-xjf', `${pack}.tar.bz2`],
      { cwd: at },
    );
    fs.mkdirSync(path.join(at, 'english'), { recursive: true });
    for (const f of ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'])
      fs.renameSync(path.join(at, pack, f), path.join(at, 'english', f));
    fs.rmSync(path.join(at, pack), { recursive: true });
    fs.rmSync(path.join(at, pack + '.tar.bz2'));
  }

  console.log(
    '\nSample character "Mao" and the Live2D Cubism Core, from Live2D Inc. They have their own terms, which you accept by downloading them:',
  );
  console.log(
    '  https://www.live2d.com/eula/live2d-free-material-license-agreement_en.html\n  https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html',
  );
  if (await wanted('character', 'Do you accept these terms and want to download them? Without them there is only text and voice.')) await character();

  console.log('\nPreparing the page');
  require('esbuild').buildSync({
    entryPoints: [path.join(ROOT, 'web/app.js')],
    bundle: true,
    format: 'iife',
    minify: true,
    outfile: path.join(ROOT, 'public/app.js'),
  });
  if (process.platform === 'win32') helpers();
  console.log('\nDone. "npm run check" looks at your computer and suggests what to use. "npm start" opens the app.');
})().catch((e) => {
  console.error('\nSetup stopped: ' + e.message + '\nIt is safe to run it again. Finished downloads are kept.');
  process.exit(1);
});
