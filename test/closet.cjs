// Your own things, clothes and wallpapers: adding, naming, orders by voice, and the page putting them on. node test/closet.cjs [picture folder]
const fs = require('fs'),
  http = require('http'),
  os = require('os'),
  path = require('path'),
  zlib = require('zlib'),
  { spawn } = require('child_process'),
  WS = require('ws'),
  { Closet } = require('../src/closet.cjs'),
  { at: B, QUIET } = require('./browser.cjs');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'kw-closet-')),
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0,
  no = 0;
const is = (n, c, x = '') => {
  c ? ok++ : no++;
  if (!c) console.log('FAIL', n, x);
};
function png(w, h, f) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(f(x, y), y * (1 + w * 4) + 1 + x * 4);
  const part = (t, d) => {
    const b = Buffer.concat([Buffer.from(t, 'latin1'), d]),
      o = Buffer.alloc(b.length + 8);
    o.writeUInt32BE(d.length, 0);
    b.copy(o, 4);
    o.writeUInt32BE(zlib.crc32(b), b.length + 4);
    return o;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    part('IHDR', head),
    part('IDAT', zlib.deflateSync(raw)),
    part('IEND', Buffer.alloc(0)),
  ]);
}
const hat = png(160, 90, (x, y) => (Math.hypot(x - 80, (y - 88) * 1.1) < 78 ? [230, 60, 110, 255] : [0, 0, 0, 0]));
/* ---- without a page ---- */
{
  const DIR = path.join(T, 'a'),
    girl = 'mia/Mia.model3.json';
  fs.mkdirSync(path.join(DIR, 'mia/tex'), { recursive: true });
  const avatars = {
      DIR,
      list: () => [{ id: girl }],
      read: () => ({ body: JSON.stringify({ FileReferences: { Textures: ['tex/texture_00.png', 'tex/texture_01.png'] } }) }),
    },
    kept = {},
    make = () =>
      new Closet({
        load: (f, d) => (kept[f] ? JSON.parse(kept[f]) : d),
        save: (f, x) => (kept[f] = JSON.stringify(x)),
        avatars,
        dir: path.join(T, 'w'),
      }),
    c = make(),
    g = () => girl,
    say = (s) => {
      const o = c.order(s, g);
      if (o) c.obey(o, girl);
      return o?.say.join(':') || null;
    };
  const a = c.add(hat, '猫耳、ねこみみ.png').id,
    b = c.add(hat, 'コーヒー.png').id;
  is('two things', c.things().length === 2 && a !== b);
  is('not a picture', c.add(Buffer.from('<svg onload=alert(1)>'.repeat(9)), 'x.png').error === 'picture');
  is(
    'stays in its folder',
    c.add(hat, '../../evil.png').ok && fs.readdirSync(path.join(T, 'w')).includes('evil.png') && !fs.existsSync(path.join(T, 'evil.png')),
  );
  is('same name twice', c.add(hat, 'コーヒー.png').id !== b);
  is('by name', say('猫耳つけて') === 'puton:猫耳');
  is('by its other name', say('ネコミミを外して') === 'takeoff:猫耳');
  is('called by her name first', c.order('ハルちゃん、猫耳つけて', g, 'ハル')?.on === a && c.order('(ハ*、猫耳つけて', g, '(ハ*')?.on === a);
  is('held', say('コーヒー出して') === 'puton:コーヒー' && say('コーヒーしまって') === 'takeoff:コーヒー');
  is('english', say('put on the コーヒー') === 'puton:コーヒー');
  is('ai is told', /コーヒー/.test(c.text(girl)));
  is('all off', say('全部外して') === 'alloff' && c.text(girl) === '');
  is('nothing on', say('全部外して') === null && say('猫耳外して') === null);
  is('clothes need the same file name', c.addOutfit(girl, 'サンタの服', 'red.png', hat).want?.length === 2);
  is('clothes', c.addOutfit(girl, 'サンタの服', 'Texture_01.png', hat).ok && c.outfits(girl)[0].files[0][0] === 1);
  is('change', say('サンタの服に着替えて') === 'wear:サンタの服' && c.outfit(girl) === 'サンタの服');
  is('and back', say('いつもの服に戻して') === 'wear:いつもの服' && c.outfit(girl) === null);
  const talk = [
    '猫耳つけてる子かわいいよね',
    '昨日コーヒー出してもらった',
    'コーヒー飲みたい',
    '電気つけて',
    '音楽かけて',
    'ゴミ出して',
    '帽子取ってきて',
    'サンタの服かわいい',
    '元気出して',
    '日本語にして',
    '明日にして',
    '猫が好き',
    'コーヒー',
    'そろそろ着替えて寝る',
    '全部食べた',
  ];
  for (const s of talk) is('only talk: ' + s, say(s) === null, say(s));
  c.fit(girl, a, { part: 'Hair', x: 5, y: '7', w: 0, r: 99, back: 1 });
  c.fit(girl, 'nothing', { x: 1 });
  is('place', JSON.stringify(c.s.fit[girl]) === JSON.stringify({ [a]: { part: 'Hair', x: 5, y: 7, w: 1, r: 7, back: true } }));
  c.put(a, true);
  const n = c.rename(a, 'うさ耳');
  is('new name keeps its place', n && c.s.on.includes(n) && c.s.fit[girl][n].x === 5 && say('うさ耳外して') === 'takeoff:うさ耳');
  is('kept for next time', make().s.fit[girl][n].part === 'Hair');
  c.remove(n);
  is('gone', !c.things().some((t) => t.id === n) && !c.s.fit[girl][n]);
}
/* ---- on the page ---- */
const HARU = path.join(__dirname, '../avatars/haru');
(async () => {
  if (!B || !fs.existsSync(HARU)) return console.log('skip the page part: no browser or no character');
  const P = 47700,
    D = path.join(T, 'd'),
    out = process.argv[2],
    AV = path.join(T, 'av');
  fs.mkdirSync(D);
  fs.cpSync(HARU, path.join(AV, 'haru'), { recursive: true, filter: (f) => !/outfits/.test(f) });
  const env = {
    ...process.env,
    KAIWA_PORT: P,
    KAIWA_DATA: D,
    KAIWA_KEEP: '1',
    KAIWA_CLAUDE: path.join(__dirname, 'fake-claude.cjs'),
    FAKE_LOG: D + '/f.log',
    KAIWA_VOICE_PORT: P + 1,
    KAIWA_CACHE: D + '/cache',
    KAIWA_ANKI: 'http://127.0.0.1:9',
    KAIWA_DRY: '1',
    KAIWA_AVATARS: AV,
    KAIWA_WARDROBE: path.join(T, 'things'),
    KAIWA_SCENES: path.join(T, 'scenes'),
  };
  const vo = http
    .createServer((x, s) =>
      s.end(
        x.url === '/version'
          ? '"1"'
          : x.url === '/speakers'
            ? '[{"name":"t","styles":[{"id":1,"name":"n"}]}]'
            : x.url.startsWith('/audio_query')
              ? '{}'
              : Buffer.alloc(44),
      ),
    )
    .listen(P + 1, '127.0.0.1');
  const sv = spawn(process.execPath, [path.join(__dirname, '../src/server.cjs')], { env, stdio: 'ignore', windowsHide: true }),
    b = spawn(
      B,
      [
        '--headless=new',
        '--remote-debugging-port=' + (P + 2),
        '--user-data-dir=' + T + '/b',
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
  let l;
  for (let i = 0; i < 80 && !l; i++) {
    await wait(250);
    try {
      await fetch(`http://127.0.0.1:${P}/`);
      l = await (await fetch(`http://127.0.0.1:${P + 2}/json/new?` + encodeURIComponent(`http://127.0.0.1:${P}/`), { method: 'PUT' })).json();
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
    } else if (x.method === 'Runtime.exceptionThrown') errs.push(x.params.exceptionDetails.exception?.description?.slice(0, 300));
    else if (x.method === 'Runtime.consoleAPICalled' && x.params.type === 'error')
      errs.push(
        x.params.args
          .map((a) => a.value || a.description)
          .join(' ')
          .slice(0, 300),
      );
  });
  const cmd = (method, params = {}) =>
      new Promise((r) => {
        m.set(++n, r);
        w.send(JSON.stringify({ id: n, method, params }));
      }),
    js = async (e) => {
      const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
      return r.result?.exceptionDetails ? 'THREW ' + r.result.exceptionDetails.exception?.description?.slice(0, 300) : r.result?.result?.value;
    },
    till = async (e, ms = 8000) => {
      for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if ((await js('return ' + e)) === true) return true;
      return false;
    },
    shot = async (name) => {
      if (!out) return;
      const s = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
      fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(s.result.data, 'base64'));
    },
    mouse = (type, x, y) => cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }),
    send = (url, buf) =>
      js(
        `const r=await fetch(${JSON.stringify(url)},{method:'POST',body:Uint8Array.from(atob('${buf.toString('base64')}'),c=>c.charCodeAt(0))});return JSON.stringify(await r.json())`,
      ),
    middle = () => js(`const p=[...kaiwa.her.items.values()][0].pic.getGlobalPosition();return JSON.stringify([p.x,p.y])`).then(JSON.parse);
  await cmd('Runtime.enable');
  await cmd('Page.enable');
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: QUIET });
  await cmd('Page.reload');
  is('she is there', await till(`!!window.kaiwa?.her?.m && !!kaiwa.her.pieces`, 25000));
  await wait(700);
  const added = JSON.parse(await send('/thing?name=' + encodeURIComponent('赤い帽子'), hat));
  is('a hat is put on at once', added.ok && (await till(`kaiwa.her.items.size===1`)), JSON.stringify(added));
  await wait(600);
  await shot('closet-1-new');
  const follow = JSON.parse(
    await js(
      `const h=kaiwa.her,c=[...h.items.values()][0],p=h.pieces.find(q=>q.id===c.fit.part),g=[];for(let i=0;i<50;i++){h.moved=performance.now();h.gaze=[i<25?-.7:.7,0];await new Promise(r=>requestAnimationFrame(r));await new Promise(r=>setTimeout(r,16));const a=c.pic.getGlobalPosition(),v=h.now(p);let x=0;for(let k=0;k<v.length;k+=2)x+=v[k];x=h.front.localTransform.apply({x:x/(v.length/2),y:0}).x;g.push([a.x,x])}const d=g.map(q=>q[0]-q[1]),s=l=>Math.max(...l)-Math.min(...l);return JSON.stringify({part:p.id,hat:s(g.map(q=>q[0])),apart:s(d)})`,
    ),
  );
  is('it moves with her', follow.hat > 4 && follow.apart < follow.hat * 0.6, JSON.stringify(follow));
  /* dragging it somewhere else */
  await js(`document.querySelector('#bSet').click()`);
  is('listed in the settings', await till(`document.querySelectorAll('.things > .on').length===1`));
  await js(`document.querySelector('.things').scrollIntoView({block:'center'})`);
  await wait(300);
  await shot('closet-2-settings');
  await js(`[...document.querySelectorAll('.things button')].find(x=>x.textContent==='直す').click()`);
  is('the bar opens', await js(`return !document.querySelector('#fit').hidden && document.querySelector('#set').hidden`));
  const [x, y] = await middle(),
    part = await js(`return [...kaiwa.her.items.values()][0].fit.part`);
  await mouse('mousePressed', x, y);
  for (let i = 1; i <= 8; i++) await mouse('mouseMoved', x + i * 6, y + i * 45);
  await wait(60);
  await mouse('mouseReleased', x + 48, y + 360);
  await wait(60);
  const [x2, y2] = await middle();
  is('dropped where it was let go', Math.hypot(x2 - x - 48, y2 - y - 360) < 25, [x2 - x, y2 - y].join());
  is('and it now belongs to that part', (await js(`return [...kaiwa.her.items.values()][0].fit.part`)) !== part);
  await js(
    `const s=document.querySelector('#fSize');s.value=.5;s.dispatchEvent(new Event('input'));const t=document.querySelector('#fTurn');t.value=20;t.dispatchEvent(new Event('input'))`,
  );
  await wait(500);
  await shot('closet-3-moving');
  const saved = () => Object.values(JSON.parse(fs.readFileSync(D + '/closet.json', 'utf8')).fit)[0] || {};
  is('its place is saved', Math.abs(Object.values(saved())[0]?.r - 0.349) < 0.3, JSON.stringify(saved()));
  await js(`document.querySelector('#fName').value='大きい帽子、ぼうし';document.querySelector('#fDone').click()`);
  is('renamed', await till(`[...document.querySelectorAll('.things span')].some(x=>x.textContent==='大きい帽子')`));
  is('still on, in its place', await till(`kaiwa.her.items.size===1 && Math.abs([...kaiwa.her.items.values()][0].fit.r)>.05`));
  /* clothes */
  const tex = JSON.parse(await js(`return JSON.stringify(kaiwa.her.wardrobe.textures)`)),
    file = decodeURIComponent(tex.at(-1).split('/').pop());
  const dress = JSON.parse(
    await send(
      `/outfit?name=${encodeURIComponent('青い服')}&file=${encodeURIComponent(file)}`,
      png(64, 64, () => [70, 110, 220, 255]),
    ),
  );
  is('clothes are worn at once', dress.ok && (await till(`kaiwa.her.m.textures.at(-1)!==kaiwa.her.plain.at(-1)`)), JSON.stringify(dress));
  await js(`document.querySelector('#set .x').click()`);
  await wait(500);
  await shot('closet-4-clothes');
  /* by voice or typing, without the AI */
  const type = (s) => js(`document.querySelector('#text').value=${JSON.stringify(s)};document.querySelector('#typing').requestSubmit()`),
    asked = () => (fs.existsSync(D + '/f.log') ? (fs.readFileSync(D + '/f.log', 'utf8').match(/いつもの服に|ぼうし/g) || []).length : 0);
  await type('いつもの服に着替えて');
  is('back to the usual clothes', await till(`kaiwa.her.m.textures.at(-1)===kaiwa.her.plain.at(-1)`));
  await type('ぼうし外して');
  is('taken off', await till(`kaiwa.her.items.size===0`));
  is('the AI was not needed', asked() === 0, asked());
  await type('ぼうしつけて');
  is('and on again', await till(`kaiwa.her.items.size===1`));
  /* wallpaper */
  const jpg = await js(
    `const c=new OffscreenCanvas(320,180),x=c.getContext('2d');x.fillStyle='#386';x.fillRect(0,0,320,180);const r=await fetch('/scene?name=%E6%A3%AE',{method:'POST',body:await c.convertToBlob({type:'image/jpeg'})});return JSON.stringify([await r.json(),(await (await fetch('/scenes')).json()).map(s=>s.name)])`,
  );
  is('wallpaper', /"ok":true/.test(jpg) && /森/.test(jpg), jpg);
  await type('背景を森にして');
  is('called by its name', await till(`document.body.style.backgroundImage.includes('/scenes/')`));
  await cmd('Page.reload');
  is(
    'all there after a restart',
    await till(`window.kaiwa?.her?.items?.size===1 && document.body.style.backgroundImage.includes('/scenes/')`, 15000),
  );
  await wait(800);
  await shot('closet-5-again');
  is('no errors on the page', !errs.length, errs.join(' | '));
  vo.close();
})()
  .catch((e) => is('ran to the end', false, e.stack))
  .finally(async () => {
    console.log(ok, 'ok,', no, 'failed');
    setTimeout(() => {
      process.exit(no ? 1 : 0);
    }, 200);
  });
