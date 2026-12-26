import { Avatar } from './avatar.js';
const $ = (s) => document.querySelector(s),
  body = document.body,
  el = (t, p = {}, ...k) => {
    const e = Object.assign(document.createElement(t), p);
    e.append(...k);
    return e;
  };
const back = { now: null, img: null };
let fields = [],
  start = {},
  diary = [],
  cfg = {},
  st = {},
  mem = [],
  logs = [],
  voiceList = null,
  avatars = [],
  on = false,
  mic = null,
  muted = false,
  att = [],
  ws,
  phase = 'idle';
const her = new Avatar($('#stage'));
window.kaiwa = { her, times: [] };
let models = [],
  brainSection;
const send = (o) => ws?.readyState === 1 && ws.send(JSON.stringify(o));
let tt;
const toast = (s) => {
  $('#toast').textContent = s;
  $('#toast').hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => {
    $('#toast').hidden = true;
  }, 4500);
};
const LOOK = {
  neutral: 'ふつう',
  happy: 'うれしい',
  laugh: '笑う',
  tease: 'からかう',
  surprised: 'びっくり',
  sad: 'かなしい',
  angry: '怒る',
  shy: '照れる',
  think: '考える',
};

/* ---- her voice: pieces are joined without a gap ---- */
let rx = 0;
const rn = new Set(); // her instant reaction, before the real answer
let ac,
  an,
  gain,
  clock = 0,
  now = null,
  nodes = new Set(),
  queue = Promise.resolve(),
  buf;
/* which speaker and microphone; kept on this PC, empty = whatever Windows uses */
const dev = {
  get out() {
    return localStorage.getItem('out') || '';
  },
  get in() {
    return localStorage.getItem('in') || '';
  },
};
const speaker = async () => {
  try {
    await ac?.setSinkId?.(dev.out);
  } catch {
    if (dev.out) toast('選んだスピーカーが見つからないので、いつもの方から音を出します。');
    try {
      await ac.setSinkId('');
    } catch {
      /* old browser */
    }
  }
};
function devices(kind, key, change) {
  const s = el(
    'select',
    {
      onchange: (e) => {
        localStorage.setItem(key, e.target.value);
        change();
      },
    },
    el('option', { value: '', textContent: 'Windowsと同じ' }),
  );
  navigator.mediaDevices
    ?.enumerateDevices()
    .then((l) => {
      for (const d of l)
        if (d.kind === kind && d.deviceId && !/^(?:default|communications)$/.test(d.deviceId) && d.label)
          s.append(
            el('option', { value: d.deviceId, textContent: d.label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/, ''), selected: d.deviceId === dev[key] }),
          );
    })
    .catch(() => {});
  return s;
}
let vol = null;
function audio() {
  if (!ac) {
    ac = new AudioContext({ latencyHint: 'interactive' });
    an = ac.createAnalyser();
    an.fftSize = 1024;
    an.smoothingTimeConstant = 0.2;
    buf = new Float32Array(1024);
    gain = ac.createGain();
    speaker();
    vol = ac.createGain();
    vol.gain.value = cfg.loud ?? 1;
    gain.connect(an).connect(vol).connect(ac.destination);
    (function tick() {
      an.getFloatTimeDomainData(buf);
      let s = 0;
      for (const x of buf) s += x * x;
      her.level = talking.size
        ? 0.3 + 0.3 * Math.sin(performance.now() / 62) * Math.sin(performance.now() / 190)
        : nodes.size || rn.size
          ? Math.min(1, Math.max(0, Math.sqrt(s / 1024) * 7 - 0.06))
          : 0;
      (mini.w || window).requestAnimationFrame(tick);
    })();
  }
  ac.resume();
}
function ding() {
  audio();
  for (const [f, t] of [
    [880, 0],
    [1318, 0.16],
  ]) {
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0, ac.currentTime + t);
    g.gain.linearRampToValueAtTime(0.16, ac.currentTime + t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + t + 0.7);
    o.connect(g).connect(ac.destination);
    o.start(ac.currentTime + t);
    o.stop(ac.currentTime + t + 0.75);
  }
}
function hush() {
  for (const n of nodes) {
    n.onended = null;
    try {
      n.stop();
      n.fin?.();
    } catch {
      /* done */
    }
  }
  nodes.clear();
  clock = 0;
  now = null;
}
function piece(h, wav) {
  if (!wav) return speak(h);
  queue = queue
    .then(async () => {
      audio();
      const b = await ac.decodeAudioData(wav);
      if (h.react) {
        const n = ac.createBufferSource();
        n.buffer = b;
        n.connect(gain);
        const t0 = h.sample ? Math.max(ac.currentTime, rx) : ac.currentTime;
        n.start(t0);
        rx = t0 + b.duration;
        rn.add(n);
        n.onended = () => rn.delete(n);
        if (h.look) her.set(h.look);
        else her.agree();
        $('#her').textContent = h.text;
        mini.say(h.text);
        window.kaiwa.times.push({ react: Date.now() });
        return;
      }
      if (dead.has(h.id)) return;
      if (now?.id !== h.id) {
        hush();
        now = { id: h.id, last: false };
      }
      const n = ac.createBufferSource();
      n.buffer = b;
      n.connect(gain);
      const at = Math.max(ac.currentTime + 0.008, clock, clock ? 0 : rx - 0.05);
      if (!clock) window.kaiwa.times.push({ id: h.id, played: Date.now() });
      clock = Math.round((at + b.duration) * ac.sampleRate) / ac.sampleRate;
      n.start(at);
      nodes.add(n);
      setTimeout(
        () => {
          if (nodes.has(n)) h.text && send({ t: 'heard', id: h.id, text: h.text });
        },
        Math.max(0, (at - ac.currentTime) * 1000 + 120),
      );
      n.onended = () => {
        nodes.delete(n);
        end();
      };
    })
    .catch(() => {});
}
/* the browser's own voice, for people without a voice engine */
const jaVoices = () =>
  (window.speechSynthesis?.getVoices() || [])
    .filter((v) => /^ja/i.test(v.lang))
    .sort((a, b) => /natural|online|google/i.test(b.name) - /natural|online|google/i.test(a.name));
function speak(h) {
  // sentence by sentence, in the same queue as real sound
  queue = queue
    .then(
      () =>
        new Promise((next) => {
          if (dead.has(h.id)) return next();
          if (h.react) $('#her').textContent = h.text;
          else if (now?.id !== h.id) {
            hush();
            now = { id: h.id, last: false };
          }
          const list = jaVoices(),
            n = {
              stop() {
                speechSynthesis.cancel();
              },
            },
            set = h.react ? rn : nodes;
          let t,
            over = false;
          const fin = () => {
            if (over) return;
            over = true;
            clearTimeout(t);
            set.delete(n);
            talking.delete(n);
            if (!h.react && !dead.has(h.id)) end();
            next();
          };
          n.fin = fin;
          set.add(n);
          if (!h.react) {
            window.kaiwa.times.push({ id: h.id, played: Date.now() });
            send({ t: 'heard', id: h.id, text: h.text });
          }
          if (!list.length) {
            t = setTimeout(fin, 700 + h.text.length * 120);
            return;
          } // no Japanese voice: she can only be read
          const u = new SpeechSynthesisUtterance(h.text);
          u.lang = 'ja-JP';
          u.voice = list.find((v) => v.name === cfg.browserVoice) || list[0];
          u.rate = h.speed || 1;
          u.onstart = () => talking.add(n);
          u.onend = u.onerror = fin;
          n.u = u;
          t = setTimeout(fin, 4000 + h.text.length * 400);
          speechSynthesis.speak(u);
        }),
    )
    .catch(() => {});
}
const talking = new Set(); // no sound to measure here, so her mouth moves by the clock
const browserVoices = (put) => {
  const s = el('select', {
      onchange: (e) => {
        put({ browserVoice: e.target.value });
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance('ねえ、今日はどんな一日だった？');
        u.lang = 'ja-JP';
        u.voice = jaVoices().find((v) => v.name === e.target.value);
        speechSynthesis.speak(u);
      },
    }),
    l = jaVoices();
  for (const v of l) s.append(el('option', { value: v.name, textContent: v.name, selected: v.name === cfg.browserVoice }));
  if (!l.length) s.append(el('option', { textContent: '日本語の声がありません (no Japanese voice installed)' }));
  return s;
};
const dead = new Set();
const end = () => {
  if (now?.last && !nodes.size) {
    send({ t: 'over', id: now.id });
    now = null;
    clock = 0;
  }
};

/* ---- her line in English, only when the user wants it ---- */
const tail = (m) => {
  queue = queue.then(() => {
    if (dead.has(m.id)) return;
    if (now?.id === m.id) {
      now.last = true;
      end();
    } else setTimeout(() => send({ t: 'over', id: m.id }), 1500 + $('#her').textContent.length * 90);
  });
};
const tr = {
  got: new Map(),
  ask: null,
  line() {
    return $('#her').textContent.trim();
  },
  want(ja, me) {
    if (!ja) return;
    this.ask = ja;
    this.fetch(ja, me);
    this.draw();
  },
  fetch(ja, me) {
    if (this.got.get(ja) !== undefined) return;
    this.got.set(ja, null);
    send({ t: 'tr', ja, me });
  },
  toggle() {
    const ja = this.line();
    if (this.ask === ja) {
      this.ask = null;
      this.draw();
    } else this.want(ja, $('#you').textContent);
  },
  came(m) {
    if (m.fail) {
      this.got.set(m.ja, undefined);
      if (this.ask === m.ja) this.ask = null;
      toast('訳せませんでした。');
    } else this.got.set(m.ja, m);
    this.draw();
    if (!$('#log').hidden) record();
  },
  fill(p, o) {
    p.replaceChildren(o ? o.en : '…', ...(o?.words || []).map((x) => el('small', { textContent: x })));
    return p;
  },
  draw() {
    const ja = this.line(),
      show = !!ja && this.ask === ja;
    $('#bTr').hidden = !ja;
    $('#bTr').classList.toggle('on', show);
    $('#en').hidden = !show;
    if (show) this.fill($('#en'), this.got.get(ja));
    mini.en(show ? this.got.get(ja)?.en || '…' : '');
  },
  open: new Set(),
  row(x) {
    if (this.open.has(x.ja)) this.open = new Set([...this.open].filter((y) => y !== x.ja));
    else {
      this.open.add(x.ja);
      this.fetch(x.ja, x.me);
    }
    record();
  },
};
new MutationObserver(() => tr.draw()).observe($('#her'), { childList: true, characterData: true, subtree: true });
$('#bTr').onclick = () => tr.toggle();

/* ---- a small window that stays on top, for Anki and other work ---- */
const mini = {
  w: null,
  en(t) {
    const p = this.w?.document.querySelector('p');
    if (p) p.dataset.en = t;
  },
  dress() {
    if (!this.w) return;
    const c = getComputedStyle(body),
      s = this.w.document.body.style;
    s.background = back.now
      ? `url(${location.origin}${back.now}) center/cover`
      : `linear-gradient(${c.getPropertyValue('--bg2')},${c.getPropertyValue('--bg')})`;
  },
  say(t) {
    if (this.w) this.w.document.querySelector('p').textContent = t;
  },
  async toggle() {
    if (this.w) return this.w.close();
    if (!window.documentPictureInPicture) {
      toast('このブラウザでは、小さい窓を出せません。');
      return;
    }
    audio();
    const w = (this.w = await documentPictureInPicture.requestWindow({ width: 300, height: 380 })),
      d = w.document,
      home = $('#stage');
    const st = d.createElement('style'),
      cs = getComputedStyle(body);
    st.textContent = `*{box-sizing:border-box;margin:0}html,body{height:100%;overflow:hidden}body{background:linear-gradient(${cs.getPropertyValue('--bg2')},${cs.getPropertyValue('--bg')});color:${cs.getPropertyValue('--ink')};font:600 15px/1.5 "Noto Sans JP","Yu Gothic UI",sans-serif}#stage,#stage canvas{position:absolute;inset:0;width:100%;height:100%}p{position:absolute;inset:auto 0 0;padding:26px 12px 10px;text-align:center;text-wrap:balance;background:linear-gradient(transparent,${cs.getPropertyValue('--bg')} 45%);pointer-events:none}p:empty{display:none}p{pointer-events:auto!important;cursor:pointer}p[data-en]:not([data-en=""])::after{content:attr(data-en);display:block;margin-top:4px;font-size:13px;font-weight:500;opacity:.85}`;
    d.head.append(st);
    d.title = cfg.card?.name || '';
    d.body.append(home, d.createElement('p'));
    d.querySelector('p').onclick = () => tr.toggle();
    d.querySelector('p').title = '押すと英語';
    d.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 't') tr.toggle();
    });
    this.dress();
    this.say($('#her').textContent);
    her.live(w);
    $('#bMini').classList.add('on');
    w.addEventListener('resize', () => her.resize());
    w.addEventListener('pagehide', () => {
      this.w = null;
      body.prepend(home);
      her.live(null);
      $('#bMini').classList.remove('on');
    });
  },
};

/* ---- the microphone ---- */
const WORK = `registerProcessor('mic',class extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(512);this.n=0}process(i){const x=i[0][0];if(x)for(const v of x){this.b[this.n++]=Math.max(-1,Math.min(1,v))*32767;if(this.n===512){this.port.postMessage(this.b.slice().buffer);this.n=0}}return true}})`;
/* A webcam across the desk hears the room, not him. Without a choice in the settings, a headset or a real microphone wins over it. */
const micRank = (l) =>
  /headset|headphone|ヘッドセット|ヘッドホン|PRO X|airpods|buds|hands-?free/i.test(l)
    ? 3
    : /webcam|camera|カメラ|C9\d\d|stereo mix|ステレオ ミキサー|virtual|cable|monitor/i.test(l)
      ? 0
      : /usb|yeti|snowball|rode|shure|podcast|マイク配列/i.test(l)
        ? 2
        : 1;
async function bestMic() {
  const l = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === 'audioinput' && d.deviceId && d.label && !/^(?:default|communications)$/.test(d.deviceId),
  );
  if (dev.in && l.some((d) => d.deviceId === dev.in)) return dev.in;
  return l.sort((a, b) => micRank(b.label) - micRank(a.label))[0]?.deviceId || '';
}
const micSet = (id) => ({
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, ...(id && { deviceId: { ideal: id } }) },
});
let micName = '';
async function micOpen() {
  let id = await bestMic(),
    s = await navigator.mediaDevices.getUserMedia(micSet(id));
  if (!id && (id = await bestMic()) && s.getAudioTracks()[0].getSettings().deviceId !== id) {
    s.getTracks().forEach((t) => t.stop());
    s = await navigator.mediaDevices.getUserMedia(micSet(id));
  }
  const n = s.getAudioTracks()[0].label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/, '');
  if (n && n !== micName) {
    micName = n;
    toast('マイク：' + n);
  }
  return s;
}
async function openMic() {
  const s = await micOpen(),
    c = new AudioContext({ sampleRate: 16000 }),
    u = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' }));
  await c.audioWorklet.addModule(u);
  URL.revokeObjectURL(u);
  const w = new AudioWorkletNode(c, 'mic', { numberOfOutputs: 0 });
  c.createMediaStreamSource(s).connect(w);
  w.port.onmessage = (e) => {
    if (on && !muted && ws?.readyState === 1) ws.send(e.data);
    else if (on && muted && ws?.readyState === 1) ws.send(new ArrayBuffer(1024));
  };
  mic = { s, c };
}
function closeMic() {
  mic?.s.getTracks().forEach((t) => t.stop());
  mic?.c.close();
  mic = null;
}
async function call(v) {
  if (v === on) return;
  audio();
  if (v) {
    try {
      await openMic();
    } catch (e) {
      toast(e.name === 'NotFoundError' ? 'マイクが見つかりません。' : 'マイクを使えるようにしてください。');
      return;
    }
  } else closeMic();
  on = v;
  muted = false;
  $('#bMic').classList.remove('off');
  send({ t: 'call', on });
  if (!on) {
    hush();
    show('idle');
  }
  draw();
}

/* ---- watching something together ---- */
let seen = null;
const WIDE = 768;
async function share(v) {
  if (!v) {
    if (!seen) return;
    const x = seen;
    seen = null;
    clearInterval(x.t);
    x.s.getTracks().forEach((t) => t.stop());
    x.c?.close();
    x.play?.disconnect();
    $('#seen').hidden = true;
    $('#seen video').srcObject = null;
    send({ t: 'watch', on: false });
    draw();
    return;
  }
  audio();
  let s;
  try {
    s = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 5 } },
      audio: { suppressLocalAudioPlayback: true, restrictOwnAudio: true, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      systemAudio: 'include',
      surfaceSwitching: 'include',
      selfBrowserSurface: 'exclude',
    });
  } catch (e) {
    if (e.name !== 'NotAllowedError') toast('画面を見せられませんでした。');
    return;
  }
  const vt = s.getVideoTracks()[0],
    at = s.getAudioTracks()[0],
    x = (seen = { s, cap: new ImageCapture(vt), dark: 0, busy: false, calm: 0, sig: null, reel: [] });
  vt.onended = () => share(false);
  if (at) {
    const one = new MediaStream([at]);
    x.c = new AudioContext({ sampleRate: 16000 });
    const u = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' }));
    await x.c.audioWorklet.addModule(u);
    URL.revokeObjectURL(u);
    const w = new AudioWorkletNode(x.c, 'mic', { numberOfOutputs: 0 });
    x.c.createMediaStreamSource(one).connect(w);
    w.port.onmessage = (e) => {
      if (seen !== x || ws?.readyState !== 1) return;
      const b = new Uint8Array(1026);
      b.set(new Uint8Array(e.data), 2);
      ws.send(b);
    };
    if (at.getSettings().suppressLocalAudioPlayback && vt.getSettings().displaySurface === 'browser') {
      x.play = ac.createGain();
      ac.createMediaStreamSource(one).connect(x.play).connect(ac.destination);
    }
  } else toast('音は入っていません。タブを選んで「音声も共有」を入れると、せりふも聞こえます。');
  if (seen !== x) return;
  $('#seen video').srcObject = new MediaStream([vt]);
  $('#tv').textContent = '';
  $('#seen').hidden = false;
  send({ t: 'watch', on: true, sound: !!at, kind: vt.getSettings().displaySurface || '', label: vt.label });
  glance();
  x.t = setInterval(glance, 2000);
  draw();
  if (!on) call(true);
}
async function glance(o = {}) {
  // a small picture of the video, a large one of a page that stands still, or four moments on one picture
  const x = seen,
    asked = !!(o.reel || o.big);
  if (!x) return;
  for (let i = 0; x.busy && i < 20; i++) {
    if (!asked) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  x.busy = true;
  try {
    const im = await x.cap.grabFrame(),
      draw = (w, h) => {
        const c = new OffscreenCanvas(w, h),
          g = c.getContext('2d', { willReadFrequently: w < 100 }),
          k = Math.min(w / im.width, h / im.height);
        g.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k);
        return c;
      };
    const p = (() => {
        const c = new OffscreenCanvas(32, 18),
          g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(im, 0, 0, 32, 18);
        return g.getImageData(0, 0, 32, 18).data;
      })(),
      sig = [];
    for (let i = 0; i < p.length; i += 4) sig.push(Math.round((p[i] * 3 + p[i + 1] * 6 + p[i + 2]) / 10));
    if (Math.max(...sig) < 6) {
      if (++x.dark === 8) toast('画面が真っ黒です。守られている動画は、見せられません。');
    } else x.dark = 0;
    const diff = x.sig ? sig.reduce((s, v, i) => s + Math.abs(v - x.sig[i]), 0) / sig.length : 99;
    if (!asked) {
      x.calm = diff < 1 ? x.calm + 1 : 0;
      x.sig = sig;
      if (diff > 2.5) {
        x.reel.push({ at: Date.now(), c: draw(320, 180) });
        x.reel = x.reel.filter((r) => Date.now() - r.at < 50e3).slice(-16);
      }
    }
    const still = x.calm >= 3,
      old = x.reel.filter((r) => Date.now() - r.at > 1500),
      reel = o.reel && !still && old.length >= 3;
    let c;
    if (reel) {
      c = new OffscreenCanvas(640, 360);
      const g = c.getContext('2d');
      [0, 0.5, 1]
        .map((f) => old[Math.round(f * (old.length - 1))].c)
        .concat(draw(320, 180))
        .forEach((b, n) => g.drawImage(b, (n % 2) * 320, (n >> 1) * 180));
    } else {
      const k = Math.min(1, (o.big || still ? 1280 : WIDE) / Math.max(im.width, im.height));
      c = draw(Math.round(im.width * k), Math.round(im.height * k));
    }
    im.close();
    const data = await b64(await c.convertToBlob({ type: 'image/jpeg', quality: still || o.big ? 0.72 : 0.6 }));
    if (seen === x) send({ t: 'frame', data, sig, reel, still, asked });
  } catch {
    /* no picture right now */
  } finally {
    x.busy = false;
  }
}
window.kaiwa.film = () => seen?.play;
const dip = () => seen?.play?.gain.setTargetAtTime(phase === 'speaking' || phase === 'thinking' ? 0.3 : 1, ac.currentTime, 0.12); // the video gets quieter while she talks

/* ---- the screen ---- */
const show = (s) => {
  phase = s;
  dip();
  her.phase = s;
  body.dataset.phase = s;
  if (s !== 'speaking' && s !== 'thinking')
    setTimeout(() => {
      if (phase === s) her.set(on ? 'happy' : 'neutral');
    }, 1800);
  draw();
};
let scenes = [];
const getScenes = () =>
  fetch('/scenes')
    .then((r) => r.json())
    .then((l) => {
      scenes = l;
      if (cfg.card) draw();
    })
    .catch(() => {});
getScenes();
const partOfDay = () => {
  const d = new Date(),
    h = d.getHours() + d.getMinutes() / 60,
    w = d.getMonth() > 9 || d.getMonth() < 2;
  return h >= (w ? 6 : 5) && h < (w ? 16 : 17) ? 'day' : h >= 12 && h < (w ? 18 : 19) ? 'eve' : 'night';
};
const sceneOf = (b) => (typeof b === 'string' ? scenes.find((x) => x.id === b || x.v.some((v) => v.f === b)) : null); // 'cafe' follows the clock, 'cafe_3' stays as it is
function bgUrl() {
  if (!cfg.bg) return '';
  if (typeof cfg.bg !== 'string') return '/background.jpg?' + cfg.bg;
  const s = sceneOf(cfg.bg);
  if (!s) return '';
  const v = s.v.find((x) => x.f === cfg.bg) || s.v.find((x) => x.t === partOfDay()) || s.v[0];
  return '/scenes/' + v.f + '.jpg';
}
setInterval(() => {
  if (cfg.card && back.now !== bgUrl()) draw();
}, 30e3);
const lightNow = () => {
  const s = sceneOf(cfg.bg);
  her.light(s ? (s.v.find((x) => x.f === cfg.bg) || s.v.find((x) => x.t === partOfDay()) || s.v[0]).t : '');
};
function draw() {
  lightNow();
  $('#name').textContent = cfg.card?.name || '';
  document.title = cfg.card?.name || '電話';
  body.dataset.theme = cfg.theme || 'dark';
  document.documentElement.dataset.theme = body.dataset.theme;
  const bg = bgUrl();
  if (back.now !== bg) {
    back.now = bg;
    const show = () => {
      if (back.now !== bg) return;
      body.style.backgroundImage = bg ? `url(${bg})` : '';
      body.classList.toggle('pic', !!bg);
      mini.dress();
    };
    back.img = null;
    if (bg) {
      back.img = new Image();
      back.img.onload = show;
      back.img.src = bg;
    } else show();
  }
  const v = st.voice;
  $('#state').textContent = !st.brain
    ? st.missing
      ? '設定で AI を選んでください（Settings）'
      : 'Claude Code が見つかりません'
    : st.ears === false
      ? '音声認識の準備がまだです（文字では話せます）'
      : v === 'loading'
        ? '声を準備中（一分ほど）'
        : v === 'missing'
          ? '声のエンジンがありません'
          : {
              idle: '待っている',
              listening: muted ? 'マイクは切ってある' : seen ? '一緒に見ている' : '聞いている',
              thinking: '考えている',
              speaking: '話している',
            }[phase];
  const b = $('#bCall');
  b.classList.toggle('on', on);
  b.disabled = !on && (v === 'loading' || !st.brain);
  b.querySelector('span').textContent = on ? '切る' : '電話する';
  $('#bMic').hidden = !on;
  $('#bShow').classList.toggle('on', !!seen);
  $('#bShow').title = seen ? '画面を見せるのをやめる' : '画面を見せる';
}
const WHY = {
  signin: '設定で ChatGPT にサインインして、プランの利用を許可してください。(Sign in to ChatGPT in the settings and allow plan usage)',
  permission: 'サインインしましたが、プランの利用がまだ許可されていません。(Signed in, but plan usage is not allowed yet)',
  catalog: 'ChatGPT のモデルを読み込めません。設定で更新してください。(Could not load the ChatGPT models. Refresh them in the settings)',
  planLimit: 'ChatGPT プランの上限に達しました。(ChatGPT plan limit reached. See Manage usage in the settings)',
  ineligible: 'このアカウントでは ChatGPT プランを使えません。(This account or workspace cannot share its ChatGPT plan)',
  unavailable: 'ChatGPT につながりません。あとでもう一度試してください。(ChatGPT did not answer. Try again later)',
  refresh: 'ChatGPT のサインインを更新できません。あとでもう一度試してください。(Could not renew the ChatGPT sign-in. Try again later)',
  storage:
    '保存した ChatGPT のサインインを開けません。(Could not open the saved ChatGPT sign-in. It only opens for the computer account that saved it)',
  connected: 'ChatGPT プランにつながりました。(ChatGPT plan connected)',
  signedOut: 'ChatGPT からサインアウトしました。(Signed out of ChatGPT)',
  localOnly:
    'このパソコンではサインアウトしました。ChatGPT の設定でも Kaiwa を外してください。(Signed out on this computer. Also disconnect Kaiwa in the ChatGPT settings)',
  loaded: 'ChatGPT のモデルを更新しました。(ChatGPT models refreshed)',
  limit: 'AI の使える量を使い切りました。少し待ってください。(AI usage limit reached)',
  auth: 'API キーかサインインを確かめてください。(Check your API key or sign-in)',
  key: '設定で API キーを入れてください。(Add an API key in the settings)',
  url: '設定で AI のアドレスを入れてください。(Add the AI address in the settings)',
  model: 'このモデルは使えません。設定で別のモデルを選んでください。(Choose another model in the settings)',
  ears: '音声認識のサービスにつながりません。(The speech recognition service did not answer)',
  net: 'ネットにつながりません。',
  none: 'Claude Code が見つかりません。',
  fail: 'うまく返事ができませんでした。もう一度話してください。',
};
function got(m) {
  if (m.t === 'cfg') {
    const a = cfg.avatar;
    cfg = m.cfg;
    cfg.tr ||= 'ask';
    if (vol) vol.gain.setTargetAtTime(cfg.loud ?? 1, ac.currentTime, 0.05);
    if (m.fields) {
      fields = m.fields;
      start = m.start;
    }
    draw();
    if (typeof cfg.bg === 'string' && !sceneOf(cfg.bg)) getScenes(); // a wallpaper added since the page was opened
    if (cfg.avatar !== a || !her.m) pickAvatar();
  } else if (m.t === 'status') {
    const first = !st.services,
      moved = st.services && JSON.stringify(st.services) !== JSON.stringify(m.services);
    if (first || st.services.brain.id !== m.services.brain.id) {
      const brain = m.services.brain;
      brainSection = first && brain.id === 'openai' && !brain.hasKey ? 'subscription' : sectionFor(brain.id);
    }
    st = m;
    draw();
    if (first && !st.brain) {
      settings.tab = 'app';
      $('#set').hidden = false;
      settings();
    } else if (moved && !$('#set').hidden) {
      send({ t: 'models' });
      settings();
    }
    if (!$('#set').hidden && $('#lim')) {
      $('#lim').textContent = limits();
      $('#spent').textContent = spent();
    }
  } else if (m.t === 'phase') show(m.s);
  else if (m.t === 'memory') {
    mem = m.list;
    diary = m.diary || [];
    if (!$('#set').hidden) settings();
  } else if (m.t === 'log') logs = m.list;
  else if (m.t === 'dress') {
    closet = m;
    her.dress(m).catch((e) => console.error(e));
    if (!$('#set').hidden && !$('#set').contains(document.activeElement?.closest('input,textarea,select'))) settings();
  } else if (m.t === 'voices') {
    voiceList = m;
    if (!$('#set').hidden) settings();
  } else if (m.t === 'partial') {
    $('#you').textContent = m.text;
    $('#re').hidden = true;
  } else if (m.t === 'you') {
    $('#you').textContent = m.text;
    $('#re').hidden = true;
    her.agree();
  } else if (m.t === 'speak') piece(m, null);
  else if (m.t === 'models') {
    models = m.list;
    if (!$('#set').hidden) settings();
  } else if (m.t === 'her') {
    $('#her').textContent = m.ja;
    mini.say(m.ja);
    her.set(m.look);
    const l = logs.at(-1);
    if (l?.id === m.id) l.ja = m.ja;
    else logs.push({ id: m.id, me: $('#you').textContent, ja: m.ja });
    if (logs.length > 200) logs.shift();
    if (!$('#log').hidden) record();
  } else if (m.t === 'tr') tr.came(m);
  else if (m.t === 'showtr') tr.want(tr.line(), $('#you').textContent);
  else if (m.t === 're') {
    $('#re').textContent = m.re;
    $('#re').hidden = false;
    const l = logs.findLast((x) => x.id === m.id);
    if (l) l.re = m.re;
    if (!$('#log').hidden) record();
  } else if (m.t === 'stop') {
    dead.add(m.id);
    if (!now || now.id === m.id) hush();
    gain && gain.gain.setTargetAtTime(1, ac.currentTime, 0.02);
    if (m.why === 'more') {
      const l = logs.at(-1);
      if (l?.id === m.id) logs.pop();
      $('#her').textContent = '';
    }
  } else if (m.t === 'last') {
    const l = logs.at(-1);
    if (cfg.tr === 'always' && !dead.has(m.id) && l?.id === m.id) tr.want($('#her').textContent.trim(), l.me);
    tail(m);
  } else if (m.t === 'look') glance(m);
  else if (m.t === 'ding') ding();
  else if (m.t === 'card') {
    const n = {
      1: 'もう一回',
      2: '難しい',
      3: '正解',
      4: '簡単',
      flip: '答え',
      undo: '戻した',
      audio: '音声',
      skip: '保留',
      late: 'もう次のカードだったので、押していません',
      no: 'アンキが押せませんでした',
    }[m.what];
    if (n) toast(n);
  } else if (m.t === 'did') toast(m.text);
  else if (m.t === 'decks') {
    deckList = m.list;
    if (!$('#set').hidden) settings();
  } else if (m.t === 'saw') {
    toast('見た画面：' + m.title);
    $('#toast').append(el('img', { src: 'data:image/jpeg;base64,' + m.data, alt: '' }));
  } else if (m.t === 'tv') $('#tv').textContent = m.text;
  else if (m.t === 'duck') gain?.gain.setTargetAtTime(m.on ? 0.25 : 1, ac.currentTime, 0.03);
  else if (m.t === 'time') window.kaiwa.times.push(m);
  else if (m.t === 'plan') {
    if (m.welcome) welcomePlan();
    else toast(WHY[m.note] || WHY.unavailable);
  } else if (m.t === 'error') toast(WHY[m.why] || WHY.fail);
}
function connect() {
  ws = new WebSocket(`ws://${location.host}`);
  ws.binaryType = 'arraybuffer';
  ws.onmessage = (e) => {
    if (typeof e.data === 'string') return got(JSON.parse(e.data));
    const n = new DataView(e.data).getUint32(0, true);
    piece(JSON.parse(new TextDecoder().decode(new Uint8Array(e.data, 4, n))), e.data.slice(4 + n));
  };
  ws.onclose = (e) => {
    if (on) {
      closeMic();
      on = false;
      hush();
    }
    show('idle');
    if (seen) share(false);
    if (e.code === 4000) {
      toast('別の画面で開いています。');
      return;
    }
    setTimeout(connect, 1500);
  };
}
async function pickAvatar() {
  avatars = await (await fetch('/avatars')).json();
  const a = avatars.find((x) => x.id === cfg.avatar) || avatars[0];
  if (!a || her.id === a.id) return;
  try {
    await her.load(a.id);
    if (!$('#set').hidden && !$('#set').contains(document.activeElement)) settings(); // now her name is known
  } catch (e) {
    console.error(e);
    toast('この子は表示できませんでした。');
  }
}
function record() {
  const l = $('#log .list');
  l.replaceChildren(
    ...logs.map((x) =>
      el(
        'div',
        { className: 'turn' },
        ...[
          x.me && el('p', { className: 'me', textContent: x.me }),
          x.re && el('p', { className: 'rr', textContent: x.re }),
          el('p', { className: 'jj', title: '押すと英語', textContent: x.ja, onclick: () => tr.row(x) }),
          tr.open.has(x.ja) && tr.fill(el('p', { className: 'ee' }), tr.got.get(x.ja)),
        ].filter(Boolean),
      ),
    ),
  );
  l.scrollTop = l.scrollHeight;
}
const limits = () =>
    st.service && !/^Claude Code/.test(st.service)
      ? st.service
      : `Claude（${st.model === 'haiku' ? 'Haiku' : 'Sonnet'}）：五時間 ${st.limits?.h5 ?? '–'}%、週 ${st.limits?.d7 ?? '–'}%　／　Groq：${!st.groq?.on ? 'なし' : st.groq.left == null ? '今日はまだ使っていない' : `残り ${st.groq.left}/${st.groq.limit}`}`,
  man = (n) => (n < 1e4 ? String(n) : (n / 1e4).toFixed(1) + '万'),
  spent = () => {
    const s = st.spent;
    return s?.n
      ? `開いてから${s.mins}分：${s.n}回のやりとり、新しく読んだ ${man(s.fresh)}・読み直し ${man(s.again)}・書いた ${man(s.out)} トークン${s.usd ? `（API の値段なら約 $${s.usd.toFixed(3)}）` : ''}`
      : '';
  };
function places(put) {
  // the scenes, small; the chosen one can follow the clock or stay on one time of day
  const now = sceneOf(cfg.bg),
    pick = (b) => {
      put({ bg: b });
      draw();
      settings();
    },
    box = el('div', { className: 'places' }),
    groups = [...new Set(scenes.map((x) => x.group))];
  if (now && now.v.length > 1)
    box.append(
      el(
        'div',
        { className: 'times' },
        el('button', { type: 'button', className: cfg.bg === now.id ? 'on' : '', textContent: '時間に合わせる', onclick: () => pick(now.id) }),
        ...now.v.map((v) => el('button', { type: 'button', className: cfg.bg === v.f ? 'on' : '', textContent: v.l, onclick: () => pick(v.f) })),
      ),
    );
  const full = (x) => ['day', 'eve', 'night'].every((t) => x.v.some((v) => v.t === t));
  box.append(el('small', { className: 'key' }, el('i', { textContent: '昼 夕 夜' }), ' の印がある場所は、今の時間に合わせて変わる。'));
  const grid = el('div', { className: 'grid' });
  grid.onscroll = () => {
    places.y = grid.scrollTop;
  };
  for (const g of groups) {
    grid.append(el('small', { textContent: g }));
    for (const x of scenes.filter((y) => y.group === g))
      grid.append(
        el(
          'button',
          { type: 'button', className: now === x ? 'on' : '', title: x.name, onclick: () => pick(x.id) },
          el('img', { src: '/scenes/t/' + x.v[0].f + '.jpg', loading: 'lazy', alt: '' }),
          ...(full(x) ? [el('i', { textContent: '昼 夕 夜' })] : []),
          el('span', { textContent: x.name }),
        ),
      );
  }
  box.append(grid);
  setTimeout(() => {
    grid.scrollTop = places.y || 0;
  });
  return box;
}
const managePlan = () =>
  el('a', {
    href: 'https://chatgpt.com/settings/usage',
    target: '_blank',
    rel: 'noopener noreferrer',
    textContent: '利用状況 / Manage usage',
    className: 'plan-link',
  });
function welcomePlan() {
  const modal = el(
    'dialog',
    { className: 'plan-welcome', onclose: () => modal.remove() },
    el('h3', { textContent: 'ChatGPT プランを使っています / You’re using your ChatGPT plan' }),
    el('p', {
      textContent:
        '会話、添削、翻訳、記憶にプランの利用枠を使います。 / Conversations, corrections, translations and memory use your plan allowance or credits. You can set limits in the ChatGPT settings.',
    }),
    managePlan(),
    el('button', { textContent: 'OK', onclick: () => modal.close() }),
  );
  body.append(modal);
  modal.showModal();
}
function loginForm() {
  return el(
    'form',
    { method: 'post', action: '/auth/start', target: '_blank', rel: 'noopener' },
    el('button', { type: 'submit', className: 'plan-login', textContent: 'Continue with ChatGPT' }),
  );
}
function planControls(plan, f) {
  const sendAction = (action, options = {}) => send({ t: 'plan', action, account: plan.active, ...options });
  const box = el('div', { className: 'f plan' });
  if (plan.error) return [el('small', { textContent: WHY.storage })];
  const account = plan.accounts.find((a) => a.id === plan.active);
  if (plan.signedIn) box.append(el('b', { textContent: account.label }));
  if (plan.enabled) {
    box.append(el('strong', { textContent: 'ChatGPT プランを使用中 / Using your ChatGPT plan' }), managePlan());
    if (plan.blocked || !plan.models.length) box.append(el('small', { role: 'alert', textContent: WHY[plan.blocked || 'catalog'] }));
    for (const [key, name] of [
      ['model', '会話 / Conversation'],
      ['small', '添削と記憶 / Corrections and memory'],
    ]) {
      if (!plan.models.length) break;
      const picker = el('select', { onchange: (e) => sendAction('choose', { key, slug: e.target.value }) });
      for (const m of plan.models) picker.append(el('option', { value: m.slug, textContent: m.name, selected: m.slug === plan[key] }));
      box.append(f(name, picker));
    }
    box.append(
      el('button', {
        type: 'button',
        textContent: plan.blocked ? 'もう一度試す / Retry' : 'モデルを更新 / Refresh models',
        onclick: () => sendAction('reload'),
      }),
    );
  } else {
    box.append(
      el('small', {
        textContent: plan.signedIn
          ? WHY.permission
          : 'ブラウザーでプランの利用を許可します。API キーはいりません。 / Approve plan usage in your browser. No API key needed.',
      }),
    );
  }
  const login = loginForm();
  if (plan.accounts.length) {
    const picker = el(
      'select',
      { ariaLabel: 'ChatGPT account' },
      ...plan.accounts.map((a) => el('option', { textContent: a.label, value: a.id, selected: a.id === plan.active })),
      el('option', { textContent: '別のアカウント / Another account', value: '' }),
    );
    login.onsubmit = () => {
      login.action = '/auth/start' + (picker.value ? '?account=' + encodeURIComponent(picker.value) : '');
    };
    login.prepend(picker);
  }
  if (plan.enabled) box.append(el('details', {}, el('summary', { textContent: 'アカウントを変える / Switch account or sign in again' }), login));
  else box.append(login);
  if (plan.signedIn) box.append(el('button', { type: 'button', textContent: 'サインアウト / Sign out', onclick: () => sendAction('signout') }));
  return [box];
}
// Browsing another connection method must never change the provider or its billing.
const brainSections = [
  ['subscription', 'Subscription', 'サブスク'],
  ['api', 'API key', 'API キー'],
  ['server', 'Server', 'サーバー'],
];
function sectionFor(id) {
  if (id === 'chatgpt' || id === 'claude') return 'subscription';
  if (id === 'ollama' || id === 'custom') return 'server';
  return 'api';
}
function connectionMethods() {
  return el(
    'div',
    { className: 'seg connection-methods', role: 'group', ariaLabel: 'AI connection method' },
    ...brainSections.map(([id, en, ja]) =>
      el(
        'button',
        {
          type: 'button',
          value: id,
          ariaPressed: String(brainSection === id),
          className: brainSection === id ? 'on' : '',
          onclick: () => {
            brainSection = id;
            settings();
            $('.connection-methods .on')?.focus({ preventScroll: true });
          },
        },
        en,
        el('span', { textContent: ja }),
      ),
    ),
  );
}
// Which AI, speech recognition and voice are used. In both languages, because this is the first thing a new user sees.
function services(f) {
  const s = st.services;
  if (!s) return [];
  const row = (g, title, note, ...more) => {
    const x = s[g],
      put = (v) => send({ t: 'service', group: g, v }),
      box = (k, label, o = {}) =>
        f(
          label,
          el('input', {
            type: k === 'key' ? 'password' : 'text',
            autocomplete: 'off',
            value: k === 'key' ? '' : x[k] || '',
            onchange: (e) => put({ [k]: e.target.value }),
            ...o,
          }),
        ),
      pick = el('select', { onchange: (e) => put({ id: e.target.value }) });
    const brain = g === 'brain';
    const offerPlan = brain && brainSection === 'subscription' && x.id === 'openai' && !x.hasKey;
    const selected = offerPlan ? 'chatgpt' : x.id;
    const available = brain ? x.list.filter(([id]) => sectionFor(id) === brainSection) : x.list;
    const active = available.some(([id]) => id === selected);
    if (!active) pick.append(el('option', { value: '', disabled: true, selected: true, textContent: '接続先を選択 / Choose a provider' }));
    for (const [id, name] of available) pick.append(el('option', { value: id, textContent: name, selected: id === selected }));
    const out = [f(title, pick, note)];
    if (!active) {
      if (st.brain) out.push(el('small', { textContent: '使用中 / Currently using ' + x.name }));
      return out;
    }
    if (x.id === 'chatgpt') return [...out, ...planControls(x.plan, f)];
    if (offerPlan)
      return [
        ...out,
        el(
          'div',
          { className: 'f plan' },
          el('b', { textContent: 'ChatGPT プラン / Use your ChatGPT plan' }),
          el('small', {
            textContent: 'ブラウザーでプランの利用を許可します。API キーはいりません。 / Approve plan usage in your browser. No API key needed.',
          }),
          loginForm(),
        ),
      ];
    if (x.ownUrl) out.push(box('url', 'アドレス / Address', { placeholder: 'http://127.0.0.1:1234/v1' }));
    if (!x.fixed && (!x.keyless || x.id === 'custom'))
      out.push(box('key', 'API キー / API key', { placeholder: x.hasKey ? '保存してあります / Saved' : 'ここに貼る / Paste it here' }));
    if (!x.fixed) {
      const m = box('model', g === 'brain' ? '話すモデル / Model that talks' : 'モデル / Model');
      m.querySelector('input').setAttribute('list', g + 'List');
      out.push(m);
      if (g === 'brain') {
        const n = box('small', '手伝うモデル / Small model for corrections and memory');
        n.querySelector('input').setAttribute('list', 'brainList');
        out.push(n, el('datalist', { id: 'brainList' }, ...models.map((v) => el('option', { value: v }))));
      }
      if (g === 'voice') out.push(box('voice', '声の名前 / Voice name'));
    }
    return [...out, ...more.filter(Boolean)];
  };
  const only = el('button', {
    type: 'button',
    className: 'plain',
    textContent: s.ears.only
      ? '今：いつもこのサービスで聞き取る / Now: always online'
      : '今：迷った時だけこのサービスに聞く / Now: online only when unsure',
    onclick: () => send({ t: 'service', group: 'ears', v: { only: !s.ears.only } }),
  });
  return [
    el('h3', { textContent: 'つなぐもの / Connections' }),
    el(
      'section',
      { className: 'brain-connection', ariaLabel: 'AI' },
      connectionMethods(),
      ...row(
        'brain',
        { subscription: 'サブスク / Subscription login', api: 'API プロバイダー / API provider', server: '接続先 / Server' }[brainSection],
        brainSection === 'api' ? 'API 利用料は別途かかります。 / The provider bills API usage separately.' : '',
      ),
    ),
    el('small', {
      className: 'connection-notice',
      textContent:
        '会話、関連する記憶、共有した画面は選んだ AI に送られます。 / The selected AI receives your words, relevant memories and any screen you share.',
    }),
    ...row(
      'ears',
      '音声認識 / Speech recognition',
      st.ears === false
        ? 'モデルがまだありません。npm run setup を実行するか、オンラインのサービスを選んでください。 / No model yet: run "npm run setup" or choose an online service.'
        : '',
      s.ears.id !== 'none' && only,
    ),
    ...row('voice', '声 / Voice', 'おすすめは AivisSpeech（無料）。 / AivisSpeech is free and sounds best.'),
  ];
}
/* ---- your own things and clothes ---- */
let closet = { things: [], outfits: [], textures: [] };
const post = async (url, f) => (await fetch(url, { method: 'POST', body: f })).json().catch(() => ({})),
  stem = (n) => n.replace(/\.[^.]+$/, ''),
  q = encodeURIComponent;
function fitting(id) {
  // the bar for moving, sizing and turning one thing; null puts it away
  const t = closet.things.find((x) => x.id === id),
    f = t && her.edit(id);
  $('#fit').hidden = !f;
  if (!f) {
    her.edit(null);
    return;
  }
  $('#log').hidden = $('#set').hidden = true;
  const w = f.w,
    say = () => her.onfit(id, f);
  $('#fName').value = t.names;
  $('#fSize').value = 0;
  $('#fTurn').value = Math.round((f.r * 180) / Math.PI);
  $('#fBack').checked = f.back;
  $('#fSize').oninput = (e) => {
    f.w = w * 2 ** +e.target.value;
    say();
  };
  $('#fTurn').oninput = (e) => {
    f.r = (+e.target.value * Math.PI) / 180;
    say();
  };
  $('#fBack').onchange = (e) => {
    her.layer(e.target.checked);
    say();
  };
  $('#fDone').onclick = () => {
    const n = $('#fName').value.trim();
    fitting(null);
    if (n && n !== t.names) setTimeout(() => send({ t: 'thing', id, name: n }), 400); // after the last place has been saved
    $('#bSet').click();
  };
}
const waits = new Map();
her.onfit = (id, fit) => {
  clearTimeout(waits.get(id));
  const girl = her.id;
  waits.set(
    id,
    setTimeout(() => send({ t: 'fit', girl, id, fit }), 250),
  );
};
function things() {
  const box = el('div', { className: 'things' });
  for (const t of closet.things)
    box.append(
      el(
        'div',
        { className: t.on ? 'on' : '' },
        el(
          'button',
          { type: 'button', title: t.name, onclick: () => send({ t: 'thing', id: t.id, on: !t.on }) },
          el('img', { src: t.url, alt: '', loading: 'lazy' }),
          el('span', { textContent: t.name }),
        ),
        el(
          'p',
          {},
          ...(t.on ? [el('button', { type: 'button', textContent: '直す', onclick: () => fitting(t.id) })] : []),
          el('button', {
            type: 'button',
            textContent: '捨てる',
            onclick: () => confirm(`「${t.name}」の画像を、wardrobe フォルダーから消しますか。`) && send({ t: 'thing', id: t.id, remove: true }),
          }),
        ),
      ),
    );
  return box;
}
const noEdges = async (f) => {
  // true when all four corners are painted: the background was not cut out
  try {
    const im = await createImageBitmap(f),
      c = new OffscreenCanvas(im.width, im.height).getContext('2d');
    c.drawImage(im, 0, 0);
    return [0, im.width - 1].every((x) => [0, im.height - 1].every((y) => c.getImageData(x, y, 1, 1).data[3] > 200));
  } catch {
    return false;
  }
};
$('#thingf').onchange = async (e) => {
  const l = [...e.target.files];
  e.target.value = '';
  let last = null;
  for (const f of l) {
    const solid = await noEdges(f);
    const r = await post('/thing?name=' + q(stem(f.name)), f);
    if (r.ok) {
      last = r.id;
      if (solid) toast('この画像は背景が透明ではないので、四角く見えます。');
    } else toast(r.error === 'big' ? 'この画像は大きすぎます。' : '背景が透明な PNG か WebP を選んでください。');
  }
  for (let i = 0; last && i < 40 && !her.items.has(last); i++) await new Promise((r) => setTimeout(r, 100));
  if (last) fitting(last);
};
$('#outfitf').onchange = async (e) => {
  const l = [...e.target.files];
  e.target.value = '';
  if (!l.length) return;
  const n = prompt('この服の名前は？ 「◯◯に着替えて」と言うと、着替えます。', l.length === 1 && closet.textures.length === 1 ? stem(l[0].name) : '');
  if (!n?.trim()) return;
  for (const f of l) {
    const r = await post(`/outfit?name=${q(n.trim())}&file=${q(f.name)}`, f);
    if (r.error === 'name') toast(`ファイルの名前を、元の画像と同じにしてください：${r.want.join('、')}`);
    else if (r.error) toast('この画像は使えませんでした。');
  }
};
$('#scenef').onchange = async (e) => {
  const l = [...e.target.files];
  e.target.value = '';
  let last = null;
  for (const f of l)
    try {
      const im = await createImageBitmap(f),
        k = Math.min(1, 2560 / Math.max(im.width, im.height)),
        c = new OffscreenCanvas(im.width * k, im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const r = await post('/scene?name=' + q(stem(f.name)), await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }));
      if (r.ok) last = r.id;
    } catch {
      toast('この画像は開けませんでした。');
    }
  await getScenes();
  if (last) {
    cfg.bg = last;
    send({ t: 'set', v: { bg: last } });
    draw();
  }
  if (!$('#set').hidden) settings();
};
let deckList = [],
  askedDecks = 0;
function settings() {
  if (Date.now() - askedDecks > 30e3) {
    askedDecks = Date.now();
    send({ t: 'decks' });
  }
  const S = $('#set .list'),
    y = S.scrollTop,
    put = (v) => {
      Object.assign(cfg, v);
      send({ t: 'set', v });
    },
    f = (t, k, s) => el('label', { className: 'f' }, el('b', { textContent: t }), k, ...(s ? [el('small', { textContent: s })] : [])),
    seg = (key, o) => {
      const d = el('div', { className: 'seg' });
      for (const [v, t] of o)
        d.append(
          el('button', {
            type: 'button',
            textContent: t,
            className: cfg[key] === v ? 'on' : '',
            onclick: () => {
              put({ [key]: v });
              settings();
            },
          }),
        );
      return d;
    },
    div = (t, ...k) => el('div', { className: 'f' }, el('b', { textContent: t }), ...k);
  const v = el('select', { onchange: (e) => put({ voice: +e.target.value }) });
  if (voiceList?.now == null) v.append(el('option', { textContent: '読みこみ中', disabled: true, selected: true }));
  if (voiceList)
    for (const p of voiceList.list)
      for (const s of p.styles)
        v.append(el('option', { value: s.id, textContent: p.name + (p.styles.length > 1 ? '・' + s.name : ''), selected: s.id === voiceList.now }));
  const a = el('select', { onchange: (e) => put({ avatar: e.target.value }) });
  for (const x of avatars) a.append(el('option', { value: x.id, textContent: x.name, selected: x.id === her.id }));
  const tab = settings.tab || 'her',
    shut = (settings.shut ||= new Set(['声', '見た目と服', '覚えていること', 'アンキ', '画面'])),
    group = (name, ...k) =>
      el(
        'details',
        {
          open: !shut.has(name),
          ontoggle: (e) => {
            e.target.open ? shut.delete(name) : shut.add(name);
          },
        },
        el('summary', { textContent: name }),
        ...k,
      );
  const tabs = el(
    'div',
    { className: 'seg tabs' },
    ...[
      ['her', cfg.card.name || 'キャラクター'],
      ['app', 'アプリの設定'],
    ].map(([k, t]) =>
      el('button', {
        type: 'button',
        textContent: t,
        className: tab === k ? 'on' : '',
        onclick: () => {
          settings.tab = k;
          S.scrollTop = 0;
          settings();
        },
      }),
    ),
  );
  S.replaceChildren(
    tabs,
    ...(tab === 'her'
      ? [
          group(
            'どんな子か',
            ...fields.map(([k, t, rows]) => {
              const set = (e) => put({ card: { ...cfg.card, [k]: e.target.value } });
              return f(
                t,
                rows > 1
                  ? el('textarea', { rows, value: cfg.card[k], maxLength: 600, onchange: set })
                  : el('input', { type: 'text', value: cfg.card[k], maxLength: 20, onchange: set }),
              );
            }),
            el('button', {
              className: 'plain',
              textContent: 'カードを最初の状態に戻す',
              onclick: () => {
                if (confirm('カードの内容を、最初の状態に戻しますか。')) {
                  put({ card: { ...start } });
                  settings();
                }
              },
            }),
          ),
          group(
            'ノリ',
            ...[
              ['joke', 'ジョーク', ['ほぼなし', 'たまに', 'ふつう', '多め', '全力']],
              ['tease', 'からかい・皮肉', ['なし', '軽く', 'ちょくちょく', 'かなり', '毒舌']],
              ['dirty', '下ネタ', ['なし', 'ごくたまに', 'わりと', '深夜ラジオ']],
            ].map(([k, t, l]) => {
              const s = el('small', { textContent: l[cfg[k]] });
              return el(
                'label',
                { className: 'f' },
                el('b', { textContent: t }),
                el('input', {
                  type: 'range',
                  min: 0,
                  max: l.length - 1,
                  step: 1,
                  value: cfg[k],
                  oninput: (e) => {
                    s.textContent = l[+e.target.value];
                  },
                  onchange: (e) => put({ [k]: +e.target.value }),
                }),
                s,
              );
            }),
          ),
          group(
            '話し方と聞き方',
            div(
              '難しさ',
              seg('level', [
                ['easy', 'やさしい'],
                ['normal', 'ふつう'],
                ['native', '手加減なし'],
              ]),
            ),
            div(
              '言い直し',
              seg('recast', [
                ['kansai', '関西弁'],
                ['standard', '標準語'],
                ['off', 'なし'],
              ]),
            ),
            f(
              '待つ長さ',
              el('input', { type: 'range', min: 0, max: 1.5, step: 0.1, value: cfg.patience, onchange: (e) => put({ patience: +e.target.value }) }),
              '左は返事が速い。右は、考えている間も待ってくれる。',
            ),
            div(
              'すぐの相づち',
              seg('quick', [
                [true, 'する'],
                [false, 'しない'],
              ]),
            ),
            div(
              '言葉に詰まった時',
              seg('help', [
                [true, '助けてくれる'],
                [false, '待つだけ'],
              ]),
            ),
            div(
              '英語の訳',
              seg('tr', [
                ['ask', '頼んだ時だけ'],
                ['always', 'いつも'],
              ]),
            ),
          ),
          group(
            'モードと話しかけ方',
            div(
              'モード',
              (() => {
                const d = el('div', { className: 'seg wrap' });
                for (const [k, n] of [
                  ['normal', 'ふつう'],
                  ['focus', '集中'],
                  ['study', '勉強'],
                  ['watch', '動画'],
                  ['chat', 'おしゃべり'],
                  ['sleep', 'おやすみ'],
                ])
                  d.append(
                    el('button', {
                      type: 'button',
                      textContent: n,
                      className: (cfg.mode || 'normal') === k ? 'on' : '',
                      onclick: () => {
                        cfg.mode = k;
                        send({ t: 'mode', k });
                        setTimeout(settings, 250);
                      },
                    }),
                  );
                return d;
              })(),
              el('small', { textContent: '「集中モードにして」「勉強モードの時は落ち着く曲かけて」のように、声でも変えられます。' }),
            ),
            div(
              '一緒に見ている時の一言',
              seg('chime', [
                ['lots', 'ときどき'],
                ['some', 'たまに'],
                ['off', '黙って見る'],
              ]),
            ),
            div(
              'アンキのとなりで',
              seg('anki', [
                ['lots', 'ときどき'],
                ['some', 'たまに'],
                ['off', '話しかけない'],
              ]),
            ),
            f(
              'ニュースの話題',
              el('input', { type: 'text', value: cfg.topics || '', maxLength: 60, onchange: (e) => put({ topics: e.target.value }) }),
              '空なら、日本の主なニュース。',
            ),
          ),
          group(
            '声',
            ...(st.kind === 'engine'
              ? [
                  f('声', v),
                  div(
                    '気分で声を変える',
                    seg('moods', [
                      [true, 'する'],
                      [false, 'しない'],
                    ]),
                  ),
                  div(
                    '声を作る場所',
                    seg('gpu', [
                      [false, 'プロセッサ'],
                      [true, 'グラフィックボード'],
                    ]),
                    el('small', {
                      textContent:
                        'グラフィックボードの方が少し早いことが多い。使えない時は、自動でプロセッサに戻ります。切り替えに1分くらいかかります。',
                    }),
                  ),
                ]
              : st.kind === 'browser'
                ? [f('声', browserVoices(put), 'ブラウザの声を使っています。AivisSpeech を入れると、もっと自然になります。')]
                : []),
            f(
              '話す速さ',
              el('input', { type: 'range', min: 0.8, max: 1.3, step: 0.05, value: cfg.speed, onchange: (e) => put({ speed: +e.target.value }) }),
            ),
            f(
              '声の大きさ',
              el('input', { type: 'range', min: 0.1, max: 1.5, step: 0.05, value: cfg.loud ?? 1, onchange: (e) => put({ loud: +e.target.value }) }),
              '「もっと小さい声で」と話しても変わります。',
            ),
          ),
          group(
            '見た目と服',
            div('見た目', a, el('button', { className: 'drop', textContent: 'Live2D の zip をここに入れる', onclick: () => $('#zip').click() })),
            div(
              '小物',
              closet.things.length ? things() : '',
              el('button', {
                className: 'drop',
                style: 'margin-top:0',
                textContent: '小物を追加（背景が透明な PNG・WebP）',
                onclick: () => $('#thingf').click(),
              }),
              el('small', { textContent: '帽子、メガネ、飲み物など。「猫耳つけて」「コーヒーしまって」のように、名前で頼めます。' }),
            ),
            div(
              '服',
              ...(closet.outfits.length
                ? [
                    el(
                      'div',
                      { className: 'seg wrap' },
                      ...[null, ...closet.outfits.map((o) => o.name)].map((n) =>
                        el('button', {
                          type: 'button',
                          textContent: n || 'いつもの服',
                          className: closet.outfit === n ? 'on' : '',
                          onclick: () => send({ t: 'thing', set: n }),
                        }),
                      ),
                    ),
                  ]
                : []),
              el('button', {
                className: 'drop',
                style: 'margin-top:0',
                textContent: '服を追加（塗り直したテクスチャ画像）',
                onclick: () => $('#outfitf').click(),
              }),
              el(
                'small',
                {},
                '元の画像を保存して、服の色や柄を塗り直し（透明な所はそのまま）、同じファイル名で追加してください：',
                ...closet.textures.flatMap((t) => [
                  ' ',
                  el('a', { href: t, download: decodeURIComponent(t.split('/').pop()), textContent: decodeURIComponent(t.split('/').pop()) }),
                ]),
              ),
            ),
          ),
          group(
            '覚えていること',
            div(
              '覚えていること',
              ...(mem.length || diary.length
                ? [...mem, ...diary.map((x) => ({ t: x.t, d: x.d }))].map((m) =>
                    el(
                      'div',
                      { className: 'mem' },
                      el('span', { textContent: (diary.some((x) => x.t === m.t) ? m.d.slice(5).replace('-', '/') + '　' : '') + m.t }),
                      el('button', { textContent: '忘れる', onclick: () => send({ t: 'forget', text: m.t }) }),
                    ),
                  )
                : [el('small', { textContent: 'まだ何もありません。' })]),
            ),
          ),
        ]
      : [
          group('つなぐもの', ...services(f)),
          group(
            'スピーカーとマイク',
            f(
              'スピーカー（出す音）',
              devices('audiooutput', 'out', () => {
                audio();
                speaker().then(ding);
              }),
              '選ぶと、確認の音が鳴ります。',
            ),
            div(
              '',
              el('button', {
                className: 'plain',
                textContent: '音を試す',
                onclick: () => {
                  audio();
                  ding();
                },
              }),
            ),
            f(
              'マイク（聞く音）',
              devices('audioinput', 'in', async () => {
                if (!on) return;
                closeMic();
                try {
                  await openMic();
                } catch {
                  toast('そのマイクは使えません。');
                }
              }),
              '名前が出ない時は、一度電話をかけてください。',
            ),
          ),
          group(
            '頭',
            div(
              '頭',
              st.services?.brain.id === 'claude'
                ? seg('model', [
                    ['sonnet', 'Sonnet（賢い）'],
                    ['haiku', 'Haiku（節約）'],
                  ])
                : '',
              el('small', { id: 'lim', textContent: limits() }),
              el('small', { id: 'spent', textContent: spent() }),
              st.services?.brain.plan?.enabled ? managePlan() : '',
            ),
          ),
          group(
            'パソコンと音楽',
            div(
              'パソコンの操作',
              seg('hands', [
                [true, 'まかせる'],
                [false, 'しない'],
              ]),
              el('small', {
                textContent:
                  '「アンキ開いて」「YouTubeで猫の動画探して」「音量下げて」「画面見て」「十分後に教えて」など。消したり、書きこんだりはしません。',
              }),
            ),
            div(
              'パソコンでしていること',
              seg('desk', [
                ['some', '気づいて話す'],
                ['off', '見ない'],
              ]),
              el('small', {
                textContent: 'ゲーム、動画、音楽、お絵かき、コードの時だけ。メール、チャット、プライベートウィンドウなどは、何も伝えません。',
              }),
            ),
            div(
              '話す時に音楽を下げる',
              seg('duck', [
                [true, 'する'],
                [false, 'しない'],
              ]),
            ),
          ),
          group(
            'アンキ',
            div(
              'アンキを声で動かす',
              seg('ankiv', [
                [true, 'する'],
                [false, 'しない'],
              ]),
              el('small', {
                textContent:
                  '「答え」でめくる。「もう一回」「難しい」「正解」「簡単」で答える。「戻して」「聞かせて」「アンキ始めて」も使えます。英語でも大丈夫。',
              }),
            ),
            div(
              'アンキのデッキ',
              deckList.length
                ? el(
                    'select',
                    {
                      onchange: (e) => {
                        if (e.target.value) send({ t: 'deck', n: e.target.value });
                      },
                    },
                    el('option', { value: '', textContent: '選んで始める', selected: true }),
                    ...deckList.map((d) => el('option', { value: d.n, textContent: `${d.n.split('::').join(' › ')}（残り${d.left}）` })),
                  )
                : '',
              el('small', {
                textContent: deckList.length
                  ? '「文化のデッキ開いて」「どのデッキが残ってる？」「苦手な単語のクイズ出して」も使えます。'
                  : 'アンキを開くと、ここでデッキを選べます。',
              }),
            ),
          ),
          group(
            '画面',
            div(
              '明るさ',
              seg('theme', [
                ['dark', '暗い'],
                ['light', '明るい'],
              ]),
            ),
            div(
              '背景',
              scenes.length ? places(put) : '',
              el('button', {
                className: 'drop',
                style: 'margin-top:0',
                textContent: '壁紙を追加（何枚でも。ファイルの名前で呼べます）',
                onclick: () => $('#scenef').click(),
              }),
              el('button', { className: 'plain', textContent: '一枚だけ、今すぐ使う', onclick: () => $('#bgf').click() }),
              ...(cfg.bg
                ? [
                    el('button', {
                      className: 'plain',
                      textContent: '元の背景に戻す',
                      onclick: () => {
                        put({ bg: null });
                        draw();
                        settings();
                      },
                    }),
                  ]
                : []),
            ),
          ),
          el('a', { className: 'plain', href: '/help.html', target: '_blank', textContent: 'できることの一覧' }),
        ]),
  );
  S.scrollTop = y;
}
async function addZip(f) {
  toast('入れています…');
  const r = await (await fetch('/avatar?name=' + encodeURIComponent(f.name), { method: 'POST', body: f })).json();
  if (r.ok) {
    cfg.avatar = r.id;
    send({ t: 'set', v: { avatar: r.id } });
    await pickAvatar();
    toast('この子にしました。');
    if (!$('#set').hidden) settings();
  } else toast(r.error === 'nomodel' ? 'zip の中に Live2D モデル（.model3.json）がありません。' : 'この zip は開けませんでした。');
}
const b64 = (f) =>
  new Promise((r) => {
    const x = new FileReader();
    x.onload = () => r(x.result.split(',')[1]);
    x.readAsDataURL(f);
  });
async function attach(files) {
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) return addZip(f);
    if (f.type.startsWith('image/')) {
      const im = await createImageBitmap(f),
        k = Math.min(1, 1280 / Math.max(im.width, im.height)),
        c = new OffscreenCanvas(im.width * k, im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      att.push({ name: f.name, type: 'image/jpeg', data: await b64(await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 })) });
    } else if (f.size < 400e3) att.push({ name: f.name, text: await f.text() });
  }
  $('#att').hidden = !att.length;
  $('#att').textContent = att.map((x) => x.name).join('、');
  $('#text').focus();
}
$('#typing').onsubmit = (e) => {
  e.preventDefault();
  const t = $('#text').value.trim();
  if (!t && !att.length) return;
  audio();
  send({ t: 'text', text: t, images: att.filter((x) => x.data), file: att.find((x) => x.text) });
  $('#you').textContent = t || att.map((x) => x.name).join('、');
  $('#re').hidden = true;
  $('#text').value = '';
  att = [];
  $('#att').hidden = true;
  her.agree();
};
$('#bFile').onclick = () => $('#file').click();
$('#file').onchange = (e) => {
  attach([...e.target.files]);
  e.target.value = '';
};
$('#bgf').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const im = await createImageBitmap(f),
      k = Math.min(1, 2560 / Math.max(im.width, im.height)),
      c = new OffscreenCanvas(im.width * k, im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    await fetch('/background', { method: 'POST', body: await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }) });
    cfg.bg = Date.now();
    send({ t: 'set', v: { bg: cfg.bg } });
    draw();
    settings();
  } catch {
    toast('この画像は開けませんでした。');
  }
};
$('#zip').onchange = (e) => {
  if (e.target.files[0]) addZip(e.target.files[0]);
  e.target.value = '';
};
$('#bMini').onclick = () =>
  mini.toggle().catch((e) => {
    mini.w = null;
    console.error(e);
    toast('小さい窓を出せませんでした。');
  });
$('#bShow').onclick = $('#seen button').onclick = () => share(!seen);
$('#bCall').onclick = () => call(!on);
$('#bMic').onclick = () => {
  muted = !muted;
  $('#bMic').classList.toggle('off', muted);
  draw();
};
const side = (id, f) => () => {
  const o = $(id).hidden;
  $('#log').hidden = $('#set').hidden = true;
  $(id).hidden = !o;
  if (o) f();
};
$('#bLog').onclick = side('#log', record);
$('#bSet').onclick = side('#set', () => {
  settings();
  send({ t: 'voices' });
  send({ t: 'models' });
});
for (const x of document.querySelectorAll('.x'))
  x.onclick = () => {
    x.closest('aside').hidden = true;
  };
addEventListener('dragover', (e) => {
  e.preventDefault();
  body.classList.add('over');
});
addEventListener('dragleave', () => body.classList.remove('over'));
addEventListener('drop', (e) => {
  e.preventDefault();
  body.classList.remove('over');
  attach([...e.dataTransfer.files]);
});
addEventListener('paste', (e) => {
  if (e.clipboardData.files.length) attach([...e.clipboardData.files]);
});
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 't' && !e.ctrlKey && !e.altKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
    e.preventDefault();
    tr.toggle();
    return;
  }
  if (e.key === 'Escape') {
    if (!$('#fit').hidden) return $('#fDone').click();
    if (!$('#cam').hidden) $('#camX').click();
    else $('#log').hidden = $('#set').hidden = true;
  }
});
/* ---- photos ---- */
const BG = { room: '今の背景', pink: 'ピンク', sky: '空', none: '透明' };
let bg = 'room';
const chips = (id, o, now, f) =>
  $(id).replaceChildren(
    ...Object.entries(o).map(([k, t]) => el('button', { textContent: t, className: k === now ? 'on' : '', onclick: () => f(k) })),
  );
const camDraw = () => {
  chips('#camLooks', { ...LOOK, ...Object.fromEntries((her.exps || []).map((x) => [x, x])) }, her.worn || her.look, (k) => {
    if (LOOK[k]) her.set(k, true);
    else her.wear(k);
    camDraw();
  });
  chips('#camBg', BG, bg, (k) => {
    bg = k;
    camDraw();
  });
};
$('#bCam').onclick = () => {
  body.classList.add('shooting');
  $('#cam').hidden = false;
  camDraw();
};
const camEnd = () => {
  her.set('neutral', true);
};
$('#camX').onclick = () => {
  body.classList.remove('shooting');
  $('#cam').hidden = true;
  camEnd();
};
$('#shot').onclick = () => {
  const p = her.photo(),
    c = el('canvas', { width: p.width, height: p.height }),
    g = c.getContext('2d'),
    cs = getComputedStyle(body),
    v = (n) => cs.getPropertyValue(n).trim(),
    fill = (a, b) => {
      const l = g.createLinearGradient(0, 0, 0, c.height);
      l.addColorStop(0, a);
      l.addColorStop(1, b);
      g.fillStyle = l;
      g.fillRect(0, 0, c.width, c.height);
    };
  if (bg === 'room' && back.img?.naturalWidth) {
    const i = back.img,
      s = Math.max(c.width / i.naturalWidth, c.height / i.naturalHeight);
    g.drawImage(i, (c.width - i.naturalWidth * s) / 2, (c.height - i.naturalHeight * s) / 2, i.naturalWidth * s, i.naturalHeight * s);
  } else if (bg === 'room') {
    fill(v('--bg2'), v('--bg'));
    const r = g.createRadialGradient(c.width / 2, c.height * 0.38, 0, c.width / 2, c.height * 0.38, c.width * 0.5);
    r.addColorStop(0, v('--glow'));
    r.addColorStop(1, 'transparent');
    g.fillStyle = r;
    g.fillRect(0, 0, c.width, c.height);
  } else if (bg === 'pink') fill('#ffe3ee', '#f9b9d2');
  else if (bg === 'sky') fill('#8fc8f5', '#e8f5fd');
  g.drawImage(p, 0, 0);
  c.toBlob((b) => {
    const a = el('a', {
      href: URL.createObjectURL(b),
      download: `${cfg.card.name}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
};
await0();
async function await0() {
  try {
    await her.start();
  } catch (e) {
    console.error(e);
  }
  connect();
}
