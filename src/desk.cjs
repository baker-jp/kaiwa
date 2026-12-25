'use strict';
// What the user is doing on the PC, in one or two words, so she can react to it. Decided here on the PC.
// Only games, videos, music, drawing, code and office programs count. Chats, mail, private windows and anything unknown never leave this file.
const BROWSERS = /^(chrome|msedge|firefox|brave|opera|vivaldi|helium|arc|zen)$/,
  TAIL = / [-–—] (?:Helium|Google Chrome|Chromium|Microsoft\W*Edge|Brave|Mozilla Firefox|Opera|Vivaldi|Arc|Zen Browser)$/,
  SECRET = /inprivate|incognito|シークレット|プライベート|private (?:browsing|window)|secret mode/i;
const VIDEO = [
  [/ - YouTube$/, 'YouTube'],
  [/ - Twitch$/, 'Twitch'],
  [/ - ニコニコ動画$/, 'ニコニコ動画'],
  [/^(?:Watch )?.* (?:- Watch on Crunchyroll|- Crunchyroll)$/i, 'Crunchyroll'],
  [/\bNetflix$/, 'Netflix'],
  [/ABEMA/, 'ABEMA'],
  [/Prime Video/i, 'Prime Video'],
  [/bilibili/i, 'bilibili'],
];
const APPS = {
  code: ['code', 'cursor', 'devenv', 'idea64', 'pycharm64', 'rider64', 'webstorm64', 'zed', 'sublime_text', 'windsurf'],
  art: ['krita', 'clipstudiopaint', 'photoshop', 'illustrator', 'mspaint', 'gimp-2.10', 'gimp-3', 'aseprite', 'medibangpaintpro'],
  make: [
    'blender',
    'unity',
    'unrealeditor',
    'godot',
    'premiere pro',
    'adobe premiere pro',
    'afterfx',
    'resolve',
    'fl64',
    'ableton live 12 suite',
    'ableton live 11 suite',
    'reaper',
    'live2d cubism editor',
  ],
  work: ['winword', 'excel', 'powerpnt', 'onenote', 'notion'],
};
const NAME = {
  code: 'コード',
  winword: 'ワード',
  excel: 'エクセル',
  powerpnt: 'パワーポイント',
  onenote: 'ワンノート',
  notion: 'ノーション',
  krita: 'お絵かき',
  clipstudiopaint: 'お絵かき',
  photoshop: 'フォトショップ',
  illustrator: 'イラストレーター',
  mspaint: 'ペイント',
  aseprite: 'ドット絵',
  blender: 'ブレンダー',
  unity: 'ユニティ',
  unrealeditor: 'アンリアルエンジン',
  godot: 'ゴドー',
  resolve: '動画の編集',
  fl64: '曲作り',
  reaper: '曲作り',
};
const neat = (t) =>
  t
    .replace(/^\(\d+\)\s*/, '')
    .replace(/[〔〕\n|｜]/g, ' ')
    .trim()
    .slice(0, 70);
function what(exe, title) {
  // → { kind, name } or null
  const file = String(exe || '')
      .replace(/\\/g, '/')
      .toLowerCase(),
    app = file
      .split('/')
      .pop()
      .replace(/\.exe$/, ''),
    t = neat(String(title || '').replace(TAIL, ''));
  if (!t || SECRET.test(title)) return null;
  if (BROWSERS.test(app)) {
    if (/geo\s*guessr/i.test(t)) return { kind: 'game', name: 'GeoGuessr' };
    for (const [re, s] of VIDEO)
      if (re.test(t)) {
        const n = t
          .replace(/ - (?:YouTube|Twitch|ニコニコ動画|Crunchyroll)$/, '')
          .replace(/ - Watch on Crunchyroll$/i, '')
          .trim();
        return n && n !== s && !/^(?:YouTube|Twitch|Home|ホーム|検索)$/i.test(n) ? { kind: 'video', name: n, on: s } : null;
      }
    return null;
  }
  if (app === 'spotify') return / - /.test(t) && !/^spotify/i.test(t) ? { kind: 'music', name: t } : null;
  if (
    /\/(?:steamapps\/common|epic games|riot games|gog galaxy\/games|xboxgames|ea games|ubisoft game launcher\/games|hoyoplay\/games)\//.test(file) &&
    !/launcher|helper|crash|overlay|webhelper|wallpaper/.test(app)
  )
    return { kind: 'game', name: t };
  if (/^(?:javaw|minecraft\.windows)$/.test(app) && /minecraft/i.test(t)) return { kind: 'game', name: 'Minecraft' };
  for (const k in APPS)
    if (APPS[k].includes(app)) return { kind: k, name: NAME[app] || { code: 'コード', art: 'お絵かき', make: '作りもの', work: '書類' }[k] };
  return null;
}
const SAY = {
  game: (n) => `ゲーム「${n}」を遊んでいる`,
  video: (n, s) => `${s}で「${n}」を見ている`,
  music: (n) => `「${n}」を聞いている`,
  code: () => 'プログラムを書いている',
  art: () => '絵をかいている',
  make: (n) => `${n}で何か作っている`,
  work: (n) => `${n}で書類仕事をしている`,
};
class Desk {
  constructor({ look, now = Date.now }) {
    this.look = look;
    this.now = now;
    this.reset();
  } // look(): { exe, title } of the window in front
  reset() {
    this.cur = null;
    this.since = 0;
    this.seen = 0;
    this.next = null;
    this.told = '';
    this.noted = new Set();
    this.marks = 0;
  }
  key(a) {
    return a ? a.kind + (a.kind === 'video' || a.kind === 'music' ? '' : ':' + a.name) : '';
  } // the next song or video is still the same evening
  async tick() {
    // twice in a row before it counts, so passing by does not
    const w = await this.look().catch(() => null),
      a = w && what(w.exe, w.title),
      t = this.now();
    if (!a) {
      if (this.cur && t - this.seen > 180e3) {
        this.cur = null;
        this.marks = 0;
      }
      this.next = null;
      return;
    }
    if (this.cur && this.key(a) === this.key(this.cur)) {
      this.cur = a;
      this.seen = t;
      this.next = null;
      return;
    }
    if (this.next && this.key(this.next.a) === this.key(a)) {
      if (t - this.next.at >= 14e3) {
        this.cur = a;
        this.since = this.next.at;
        this.seen = t;
        this.next = null;
        this.marks = 0;
      }
    } else this.next = { a, at: t };
  }
  mins() {
    return this.cur ? Math.round((this.now() - this.since) / 60e3) : 0;
  }
  text() {
    const a = this.cur;
    return a ? SAY[a.kind](a.name, a.on) + (this.mins() >= 20 ? `（もう${this.mins()}分）` : '') : '';
  }
  note() {
    const a = this.cur,
      k = a ? a.kind + a.name : '';
    if (!a || k === this.told) return '';
    this.told = k;
    return `相手は今、パソコンで${this.text()}`;
  } // told once per thing
  again() {
    this.told = '';
  }
  event() {
    // something worth a word: a new thing, or a long time at it. Each comes once.
    const a = this.cur;
    if (!a) return null;
    const k = this.key(a);
    if (!this.noted.has(k) && this.now() - this.since > 25e3) {
      this.noted.add(k);
      return { id: 'new', ...a };
    }
    const m = this.mins(),
      mark = m >= 240 ? 3 : m >= 150 ? 2 : m >= 75 ? 1 : 0;
    if (mark > this.marks) {
      this.marks = mark;
      return { id: 'long', mins: m, ...a };
    }
    return null;
  }
  deep() {
    return !!this.cur && /^(game|video|code|art|make|work)$/.test(this.cur.kind);
  } // busy with something: silence is normal
}
module.exports = { Desk, what };
