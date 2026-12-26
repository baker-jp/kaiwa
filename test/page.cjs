// The page itself with a pretend Claude and voice: settings, small window, no errors. node test/page.cjs [out.jpg]
const fs = require('fs'),
  http = require('http'),
  os = require('os'),
  path = require('path'),
  { spawn } = require('child_process'),
  WS = require('ws');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  P = 47600,
  DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-')),
  { at: B, QUIET } = require('./browser.cjs');
const vo = http
  .createServer(async (q, s) => {
    for await (const d of q);
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/speakers') return s.end(JSON.stringify([{ name: 'テスト', styles: [{ id: 1, name: 'ノーマル' }] }]));
    if (u.pathname === '/synthesis') {
      const w = Buffer.alloc(44 + 9600);
      w.write('RIFF', 0);
      w.writeUInt32LE(36 + 9600, 4);
      w.write('WAVEfmt ', 8);
      w.writeUInt32LE(16, 16);
      w.writeUInt16LE(1, 20);
      w.writeUInt16LE(1, 22);
      w.writeUInt32LE(24000, 24);
      w.writeUInt32LE(48000, 28);
      w.writeUInt16LE(2, 32);
      w.writeUInt16LE(16, 34);
      w.write('data', 36);
      w.writeUInt32LE(9600, 40);
      return s.end(w);
    }
    s.end('{}');
  })
  .listen(P + 1, '127.0.0.1');
const sv = spawn(process.execPath, [path.join(__dirname, '../src/server.cjs')], {
    env: {
      ...process.env,
      KAIWA_PORT: P,
      KAIWA_DATA: DATA,
      KAIWA_KEEP: '1',
      KAIWA_CLAUDE: path.join(__dirname, 'fake-claude.cjs'),
      FAKE_LOG: DATA + '/f.log',
      KAIWA_VOICE_PORT: P + 1,
      KAIWA_CACHE: DATA + '/cache',
      KAIWA_ANKI: 'http://127.0.0.1:9',
      KAIWA_DRY: '1',
    },
    stdio: 'ignore',
    windowsHide: true,
  }),
  b = spawn(
    B,
    [
      '--headless=new',
      '--remote-debugging-port=' + (P + 2),
      '--user-data-dir=' + DATA + '/b',
      '--no-first-run',
      '--mute-audio',
      '--window-size=1280,860',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
process.on('exit', () => {
  sv.kill();
  b.kill();
});
(async () => {
  let l;
  for (let i = 0; i < 60; i++) {
    await wait(250);
    try {
      await fetch(`http://127.0.0.1:${P}/`);
      l = await (await fetch(`http://127.0.0.1:${P + 2}/json/new?` + encodeURIComponent(`http://127.0.0.1:${P}/`), { method: 'PUT' })).json();
      break;
    } catch {
      /* not yet */
    }
  }
  const w = new WS(l.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((r) => w.on('open', r));
  let n = 0;
  const m = new Map(),
    errs = [];
  w.on('message', (d) => {
    const x = JSON.parse(d);
    if (x.id) {
      m.get(x.id)?.(x);
      m.delete(x.id);
    } else if (x.method === 'Runtime.exceptionThrown') errs.push(x.params.exceptionDetails.exception?.description?.slice(0, 200));
    else if (x.method === 'Runtime.consoleAPICalled' && x.params.type === 'error')
      errs.push(
        x.params.args
          .map((a) => a.value || a.description)
          .join(' ')
          .slice(0, 200),
      );
  });
  const cmd = (method, params = {}) =>
      new Promise((r) => {
        m.set(++n, r);
        w.send(JSON.stringify({ id: n, method, params }));
      }),
    js = async (e) => {
      const r = await cmd('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture: true });
      return r.result?.exceptionDetails ? 'THREW ' + r.result.exceptionDetails.exception?.description?.slice(0, 200) : r.result?.result?.value;
    };
  await cmd('Runtime.enable');
  await cmd('Page.enable');
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: QUIET });
  await cmd('Page.reload');
  for (let i = 0; i < 80 && !(await js(`document.querySelector('canvas')?.width > 300 && !!window.kaiwa?.her?.m`)); i++) await wait(250);
  await wait(1500);
  console.log('state:', await js(`document.querySelector('#state').textContent`));
  await js(`document.querySelector('#bSet').click()`);
  await wait(400);
  console.log(
    'rows:',
    await js(
      `[...document.querySelectorAll('#set label, #set .row, #settings label, aside label, aside h3')].map(x=>x.textContent.slice(0,24)).join(' / ').slice(0,900)`,
    ),
  );
  console.log(
    'desk setting:',
    await js(
      `(async()=>{const x=[...document.querySelectorAll('button')].find(b=>b.textContent==='見ない');if(!x)return 'missing';x.click();await new Promise(r=>setTimeout(r,500));x.scrollIntoView({block:'center'});return 'clicked'})()`,
    ),
    fs.existsSync(DATA + '/settings.json') ? fs.readFileSync(DATA + '/settings.json', 'utf8').replace(/\s+/g, ' ') : 'not saved',
  );
  console.log(
    'scenes:',
    await js(
      `(async()=>{const b=[...document.querySelectorAll('.places .grid button')],x=b.find(y=>y.title==='カフェ');if(!x)return 'missing';x.click();await new Promise(r=>setTimeout(r,1200));document.querySelector('.places').scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,900));return b.length+' places, picture '+document.body.style.backgroundImage+', times '+[...document.querySelectorAll('.times button')].map(z=>z.textContent).join('/')})()`,
    ),
  );
  if (process.argv[2]) {
    const s = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    fs.writeFileSync(process.argv[2], Buffer.from(s.result.data, 'base64'));
  }
  await js(`document.querySelector('#bSet').click()`);
  console.log(
    'asked for the sea:',
    await js(
      `(async()=>{const i=document.querySelector('#typing input');i.value='背景を夜景にして';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#bSend').click();await new Promise(r=>setTimeout(r,2500));return document.body.style.backgroundImage+' '+document.querySelector('#her').textContent})()`,
    ),
  );
  if (process.argv[4]) {
    const s = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    fs.writeFileSync(process.argv[4], Buffer.from(s.result.data, 'base64'));
  }
  console.log(
    'sliders:',
    await js(
      `(async()=>{const q=(x)=>document.querySelector(x);q('#set').hidden=false;const l=[...document.querySelectorAll('#set input[type=range]')].slice(0,3);const o=l.map(x=>x.previousSibling.textContent+' '+x.nextSibling.textContent);l[1].value=4;l[1].dispatchEvent(new Event('input'));l[1].dispatchEvent(new Event('change'));l[0].closest('label').scrollIntoView();await new Promise(r=>setTimeout(r,300));return o.join(' | ')+' → '+l[1].nextSibling.textContent})()`,
    ),
  );
  if (process.argv[6]) {
    const s = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    fs.writeFileSync(process.argv[6], Buffer.from(s.result.data, 'base64'));
  }
  console.log('saved tease:', JSON.parse(fs.readFileSync(DATA + '/settings.json', 'utf8')).tease);
  await js(`document.querySelector('#set').hidden=true`);
  console.log(
    'translate:',
    await js(
      `(async()=>{const q=(x)=>document.querySelector(x),w=(m)=>new Promise(r=>setTimeout(r,m));const o=[];q('#bTr').click();o.push('waiting '+q('#en').textContent);await w(1500);o.push('button '+!q('#en').hidden+' '+q('#en').textContent.slice(0,60));document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'t',bubbles:true}));await w(200);o.push('hidden after T '+q('#en').hidden);return o.join(' | ')})()`,
    ),
  );
  await js(`document.querySelector('#bTr').click()`);
  if (process.argv[5]) {
    const s = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    fs.writeFileSync(process.argv[5], Buffer.from(s.result.data, 'base64'));
  }
  console.log(
    'small window:',
    await js(
      `(async()=>{if(!('documentPictureInPicture' in window))return 'not supported here';document.querySelector('#bMini').click();await new Promise(r=>setTimeout(r,2500));const w=documentPictureInPicture.window;if(!w)return 'did not open';const c=w.document.querySelector('canvas');const L=[];await new Promise(r=>{const f=()=>{const t=document.createElement('canvas');t.width=60;t.height=80;const g=t.getContext('2d');g.drawImage(c,0,0,60,80);const p=g.getImageData(0,0,60,80).data;let n=0;for(let i=3;i<p.length;i+=4)if(p[i]>40)n++;L.push(n);if(n&&!window.__shot)window.__shot=c.toDataURL('image/png');L.length<60?w.requestAnimationFrame(f):r()};w.requestAnimationFrame(f);setTimeout(r,5000)});const seen=Math.max(...L),drawn=L.filter(x=>x>0).length+' of '+L.length+' frames';return 'background '+w.getComputedStyle(w.document.body).backgroundImage.slice(0,70)+', open, SHE COVERS '+Math.round(seen/48)+'% of it, drawn in '+drawn+', canvas '+(c?c.width+'x'+c.height:'none')+', text '+w.document.body.innerText.slice(0,60)})()`,
    ),
  );
  if (process.argv[3]) {
    const u = await js('window.__shot');
    if (u) fs.writeFileSync(process.argv[3], Buffer.from(String(u).split(',')[1], 'base64'));
  }
  console.log(
    'back:',
    await js(
      `(async()=>{const w=documentPictureInPicture?.window;w?.close();await new Promise(r=>setTimeout(r,1200));const c=document.querySelector('canvas');return c?'canvas home '+c.width+'x'+c.height:'canvas lost'})()`,
    ),
  );
  // A fresh server profile must open directly to plan sign-in, without an API key or an external request.
  const planPort = P + 3,
    origin = 'http://127.0.0.1:' + planPort;
  const profile = path.join(DATA, 'plan');
  fs.mkdirSync(profile);
  fs.writeFileSync(path.join(profile, 'services.json'), JSON.stringify({ brain: { id: 'openai' }, voice: { id: 'browser' } }));
  const planServer = spawn(process.execPath, [path.join(__dirname, '../src/server.cjs')], {
    env: {
      ...process.env,
      KAIWA_DATA: profile,
      OPENAI_API_KEY: '',
      KAIWA_CLAUDE: '',
      KAIWA_PORT: planPort,
      KAIWA_DRY: '1',
      KAIWA_ANKI: 'http://127.0.0.1:9',
    },
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
  });
  process.on('exit', () => planServer.kill());
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('Test server failed to start')), 10000);
    planServer.stdout.on('data', (data) => {
      if (data.toString().includes(origin)) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
  await cmd('Page.navigate', { url: origin });
  let shown = false;
  for (let i = 0; i < 70 && !shown; i++) {
    await wait(200);
    shown =
      (await js(`(() => {
      const b=document.querySelector('.plan-login');
      return !!b?.offsetWidth &&
        b.textContent==='Continue with ChatGPT' && b.form.action===location.origin+'/auth/start' && b.form.method==='post';
    })()`)) === true;
  }
  if (!shown) throw Error('ChatGPT sign-in button missing');
  const separate = await js(`(() => {
    const q = selector => document.querySelector('.brain-connection '+selector);
    const tab = id => q('button[value="'+id+'"]').click();
    const subscription = () => !!q('.plan-login') && !!q('option[value=chatgpt]') && !q('input[type=password]') && !q('option[value=openai]');
    if(!subscription()) return false;
    tab('api');
    if(!q('input[type=password]') || q('.plan-login') || q('option[value=chatgpt]') || q('select').value!=='openai') return false;
    tab('server');
    if(!q('option[value=ollama]') || q('option[value=openai]') || q('.plan-login')) return false;
    tab('subscription');
    return subscription();
  })()`);
  if (separate !== true) throw Error('Subscription, API and server controls should be separate');
  const start = await fetch(origin + '/auth/start', { method: 'POST', headers: { origin }, redirect: 'manual' });
  if (start.status !== 303) throw Error('ChatGPT sign-in redirect missing');
  const auth = new URL(start.headers.get('location'));
  if (auth.origin !== 'https://auth.openai.com' || auth.searchParams.get('redirect_uri') !== origin + '/auth/callback')
    throw Error('Invalid sign-in redirect');
  const declined = await fetch(origin + '/auth/callback?error=access_denied&state=' + auth.searchParams.get('state'));
  if (declined.status !== 400 || !(await declined.text()).includes('cancelled')) throw Error('Cancelled consent not handled');
  const selected = await js(`(async()=>{
    const ai=document.querySelector('#set select:has(option[value="chatgpt"])');
    ai.value='chatgpt';
    ai.dispatchEvent(new Event('change'));
    for(let i=0;i<40 && document.querySelector('.brain-connection .plan b');i++) await new Promise(done=>setTimeout(done,100));
    return !!document.querySelector('.plan-login')?.offsetWidth && !document.querySelector('#set input[type=password]');
  })()`);
  if (selected !== true) throw Error('Could not switch from API key to ChatGPT plan');
  console.log('ChatGPT settings, redirect and cancellation passed');
  console.log('errors:', errs.length ? errs : 'none');
  process.exit(0);
})();
