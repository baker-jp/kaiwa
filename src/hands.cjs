'use strict';
// Opening programs, folders and pages, volume, media keys, windows and browser tabs. A fixed list of things: no Enter key, nothing is deleted.
const { spawn } = require('child_process'),
  fs = require('fs'),
  path = require('path');
const EXE = path.join(__dirname, 'hands.exe');
const SAY = {
  アンキ: 'anki',
  ディスコード: 'discord',
  ディスコ: 'discord',
  スポティファイ: 'spotify',
  スポティ: 'spotify',
  スチーム: 'steam',
  クローム: 'google chrome',
  グーグルクローム: 'google chrome',
  エッジ: 'microsoft edge',
  ブラウザ: '*browser',
  ブラウザー: '*browser',
  メモ帳: 'notepad',
  ノートパッド: 'notepad',
  電卓: 'calculator',
  計算機: 'calculator',
  設定: 'settings',
  ペイント: 'paint',
  ワード: 'word',
  エクセル: 'excel',
  パワーポイント: 'powerpoint',
  パワポ: 'powerpoint',
  オービーエス: 'obs studio',
  クロード: 'claude',
  カレンダー: 'calendar',
  カメラ: 'camera',
  時計: 'clock',
  フォト: 'photos',
  写真: 'photos',
  メール: 'outlook',
  ブイエスコード: 'visual studio code',
  ライン: 'line',
  ズーム: 'zoom',
  スラック: 'slack',
  タスクマネージャー: 'task manager',
};
const SITE = {
  youtube: 'https://www.youtube.com',
  ユーチューブ: 'https://www.youtube.com',
  ようつべ: 'https://www.youtube.com',
  google: 'https://www.google.com',
  グーグル: 'https://www.google.com',
  gmail: 'https://mail.google.com',
  ジーメール: 'https://mail.google.com',
  netflix: 'https://www.netflix.com',
  ネットフリックス: 'https://www.netflix.com',
  ネトフリ: 'https://www.netflix.com',
  twitter: 'https://x.com',
  ツイッター: 'https://x.com',
  x: 'https://x.com',
  エックス: 'https://x.com',
  twitch: 'https://www.twitch.tv',
  ツイッチ: 'https://www.twitch.tv',
  reddit: 'https://www.reddit.com',
  レディット: 'https://www.reddit.com',
  wikipedia: 'https://ja.wikipedia.org',
  ウィキペディア: 'https://ja.wikipedia.org',
  ウィキ: 'https://ja.wikipedia.org',
  アマゾン: 'https://www.amazon.co.jp',
  amazon: 'https://www.amazon.co.jp',
  ニコニコ: 'https://www.nicovideo.jp',
  ニコニコ動画: 'https://www.nicovideo.jp',
  ニコ動: 'https://www.nicovideo.jp',
  github: 'https://github.com',
  ギットハブ: 'https://github.com',
  claude: 'https://claude.ai',
  jisho: 'https://jisho.org',
  辞書: 'https://jisho.org',
  翻訳: 'https://translate.google.com',
  地図: 'https://www.google.com/maps',
  グーグルマップ: 'https://www.google.com/maps',
  マップ: 'https://www.google.com/maps',
  instagram: 'https://www.instagram.com',
  インスタ: 'https://www.instagram.com',
  bilibili: 'https://www.bilibili.com',
  ビリビリ: 'https://www.bilibili.com',
};
const PLACE = {
  ダウンロード: 'Downloads',
  downloads: 'Downloads',
  デスクトップ: 'Desktop',
  ドキュメント: 'Personal',
  書類: 'Personal',
  ピクチャ: 'My Pictures',
  画像: 'My Pictures',
  ビデオ: 'My Video',
  ミュージック: 'My Music',
  ごみ箱: 'RecycleBinFolder',
  ゴミ箱: 'RecycleBinFolder',
  エクスプローラー: 'MyComputerFolder',
  エクスプローラ: 'MyComputerFolder',
  マイコンピューター: 'MyComputerFolder',
  explorer: 'MyComputerFolder',
};
const NEVER =
  /uninstall|unins\d|アンインストール|削除|remove|repair|reset|registry|レジストリ|command prompt|コマンド ?プロンプト|powershell|terminal|ターミナル|bash|cmd\b|install|setup|セットアップ|administrat|管理ツール|disk|ディスク|format|recovery|回復|readme|license|manual|release notes|documentation|website|homepage|\.(?:url|txt|html?|pdf|chm)$/i;
const SOUND = {
  ア: 'a',
  イ: 'i',
  ウ: 'u',
  エ: 'e',
  オ: 'o',
  カ: 'ka',
  キ: 'ki',
  ク: 'ku',
  ケ: 'ke',
  コ: 'ko',
  サ: 'sa',
  シ: 'si',
  ス: 'su',
  セ: 'se',
  ソ: 'so',
  タ: 'ta',
  チ: 'ti',
  ツ: 'tu',
  テ: 'te',
  ト: 'to',
  ナ: 'na',
  ニ: 'ni',
  ヌ: 'nu',
  ネ: 'ne',
  ノ: 'no',
  ハ: 'ha',
  ヒ: 'hi',
  フ: 'fu',
  ヘ: 'he',
  ホ: 'ho',
  マ: 'ma',
  ミ: 'mi',
  ム: 'mu',
  メ: 'me',
  モ: 'mo',
  ヤ: 'ya',
  ユ: 'yu',
  ヨ: 'yo',
  ラ: 'ra',
  リ: 'ri',
  ル: 'ru',
  レ: 're',
  ロ: 'ro',
  ワ: 'wa',
  ヲ: 'o',
  ン: 'n',
  ガ: 'ga',
  ギ: 'gi',
  グ: 'gu',
  ゲ: 'ge',
  ゴ: 'go',
  ザ: 'za',
  ジ: 'zi',
  ズ: 'zu',
  ゼ: 'ze',
  ゾ: 'zo',
  ダ: 'da',
  ヂ: 'zi',
  ヅ: 'zu',
  デ: 'de',
  ド: 'do',
  バ: 'ba',
  ビ: 'bi',
  ブ: 'bu',
  ベ: 'be',
  ボ: 'bo',
  パ: 'pa',
  ピ: 'pi',
  プ: 'pu',
  ペ: 'pe',
  ポ: 'po',
  ヴ: 'bu',
};
const flat = (s) =>
  String(s)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96))
    .replace(/[\s・.\-_'’]/g, '');
// ディスコード and Discord both come down to "dskd": the sounds left when the vowels and long marks are taken away.
const bones = (s) =>
  flat(s)
    .replace(/([キシチニヒミリギジビピテデ])[ャュョァィゥェォ]/g, '$1')
    .replace(/[ーッァィゥェォャュョ]/g, '')
    .replace(/[ァ-ヺ]/g, (c) => SOUND[c] || c)
    .replace(/ph/g, 'f')
    .replace(/dg/g, 'z')
    .replace(/ck/g, 'k')
    .replace(/ch/g, 't')
    .replace(/sh/g, 's')
    .replace(/th/g, 's')
    .replace(/x/g, 'ks')
    .replace(/[cq]/g, 'k')
    .replace(/v/g, 'b')
    .replace(/l/g, 'r')
    .replace(/j/g, 'z')
    .replace(/r(?=[^aeiou]|$)/g, '')
    .replace(/m(?=[bp])/g, 'n')
    .replace(/[aeiouyw]/g, '')
    .replace(/(.)\1+/g, '$1');
class Hands {
  constructor() {
    this.apps = [];
    this.wait = [];
    this.p = null;
  }
  ask(l, ms = 6000) {
    // one order, one answer
    if (process.env.KAIWA_DRY && /^(?:press|type|lock|focus|media|vol|mute|desk|save)/.test(l)) {
      console.log('DRY', l);
      return Promise.resolve('ok');
    }
    if (!this.p) {
      if (!fs.existsSync(EXE)) return Promise.resolve(null);
      const p = (this.p = spawn(EXE, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }));
      let b = '';
      p.stdout.setEncoding('utf8');
      p.stdout.on('data', (d) => {
        b += d;
        let i;
        while ((i = b.indexOf('\n')) >= 0) {
          const x = b.slice(0, i).replace(/\r$/, '');
          b = b.slice(i + 1);
          this.wait.shift()?.(x[0] === '!' || x === '?' ? null : x);
        }
      });
      const gone = () => {
        if (this.p === p) {
          this.p = null;
          for (const f of this.wait.splice(0)) f(null);
        }
      };
      p.on('error', gone);
      p.on('close', gone);
      p.stdin.on('error', () => {});
    }
    return new Promise((r) => {
      const t = setTimeout(() => r(null), ms);
      this.wait.push((x) => {
        clearTimeout(t);
        r(x);
      });
      this.p.stdin.write(l.replace(/[\r\n]/g, ' ') + '\n');
    });
  }
  async load() {
    const s = await this.ask('apps', 15000);
    if (s)
      this.apps = s
        .split('\u0002')
        .filter(Boolean)
        .map((x) => {
          const [name, id] = x.split('\u0001');
          return { name, id, f: flat(name), b: bones(name) };
        })
        .filter((x) => x.id && !NEVER.test(x.name) && !NEVER.test(x.id) && !/^https?:/i.test(x.id));
    return this.apps.length;
  }
  find(what) {
    // only a clear match counts; ドア開けて finds nothing and stays ordinary talk
    const w = String(what)
        .normalize('NFKC')
        .trim()
        .replace(/(?:さん|くん|ちゃん)$/, ''),
      f = flat(w);
    if (!f || f.length > 40) return null;
    const get = (o) => {
      for (const k in o) if (flat(k) === f) return o[k];
      return null;
    };
    const al = get(SAY),
      n = al ? flat(al) : f;
    if (al === '*browser') return { kind: 'web', to: 'https://www.google.com', name: 'ブラウザ' };
    const place = get(PLACE);
    if (place && !al) return { kind: 'place', to: place, name: w };
    const exact =
      this.apps.find((x) => x.f === n) ||
      (n.length >= 3 && this.apps.filter((x) => x.f.startsWith(n) || (n.length >= 4 && x.f.includes(n))).sort((a, b) => a.f.length - b.f.length)[0]);
    if (exact) return { kind: 'app', to: exact.id, name: w };
    const site = get(SITE);
    if (site) return { kind: 'web', to: site, name: w };
    if (/^[ァ-ヺー]+$/.test(f) && f.length >= 4) {
      const b = bones(f);
      if (b.length >= 3) {
        const m = this.apps.filter((x) => x.b === b || (b.length >= 4 && x.b.startsWith(b))).sort((x, y) => x.b.length - y.b.length)[0];
        if (m) return { kind: 'app', to: m.id, name: w };
      }
    }
    return null;
  }
  open(t) {
    if (t.kind === 'web') return this.web(t.to);
    this.run('explorer.exe', [t.kind === 'place' ? 'shell:' + t.to : 'shell:AppsFolder\\' + t.to]);
  }
  web(u) {
    if (/^https:\/\//.test(u)) this.run('rundll32.exe', ['url.dll,FileProtocolHandler', u]);
  }
  search(q) {
    this.web('https://www.google.com/search?q=' + encodeURIComponent(q));
  }
  tube(q) {
    this.web('https://www.youtube.com/results?search_query=' + encodeURIComponent(q));
  }
  run(f, a) {
    if (process.env.KAIWA_DRY) {
      console.log('DRY', f, a.join(' '));
      return;
    }
    const p = spawn(f, a, { detached: true, stdio: 'ignore' });
    p.on('error', () => {});
    p.unref();
  }
  volume(o) {
    return this.ask('vol ' + ('to' in o ? Math.round(o.to) : (o.by > 0 ? '+' : '') + o.by));
  }
  mute() {
    return this.ask('mute');
  }
  media(k) {
    return this.ask('media ' + k);
  }
  desk() {
    return this.ask('desk');
  }
  async shot(hers) {
    const s = await this.ask('shot ' + hers, 4000);
    if (!s) return null;
    const [size, title, data] = s.split('\t');
    return { size, title, type: 'image/jpeg', data };
  }
  async front(hers) {
    if (process.env.KAIWA_FRONT) {
      const [exe, title] = require('fs').readFileSync(process.env.KAIWA_FRONT, 'utf8').split('\t');
      return { exe, title };
    }
    const s = await this.ask('front ' + hers, 2000);
    if (!s) return null;
    const [exe, title = ''] = s.split('\t');
    return { exe, title };
  }
  async press(k, hers) {
    return (await this.ask('press ' + k + ' ' + hers, 3000)) === 'ok';
  }
  async type(t, hers) {
    return (await this.ask('type ' + hers + '\t' + t.replace(/\t/g, ' ').slice(0, 300), 5000)) === 'ok';
  }
  lock() {
    return this.ask('lock');
  }
  async save(hers) {
    return this.ask('save ' + hers, 5000);
  }
  async clip() {
    const s = await this.ask('clip', 2000);
    return s ? Buffer.from(s, 'base64').toString('utf8') : '';
  }
  async stat() {
    const s = await this.ask('stat', 6000);
    if (!s) return null;
    const [cpu, ram, top] = s.split('\t');
    return {
      cpu: +cpu,
      ram: +ram,
      top: (top || '').split(',').map((x) => {
        const i = x.lastIndexOf(':');
        return { name: x.slice(0, i), mb: +x.slice(i + 1) };
      }),
    };
  }
  async go(what, hers) {
    const w = await this.window(what, hers);
    return w ? (await this.ask('focus ' + w.id, 3000)) === 'ok' : false;
  } // bring an open window to the front
  async window(what, hers) {
    // found by name like the programs; '' = the one in front that is not hers
    if (!what)
      return (
        (await this.titles()).find((x) => x.title !== hers && !x.small && !/^(?:Program Manager|Windows 入力エクスペリエンス)$/.test(x.title)) || null
      );
    const al = Object.entries(SAY).find(([k]) => flat(k) === flat(what))?.[1],
      n = flat(al || what),
      b = bones(what);
    if (n.length < 2) return null;
    if (al === '*browser' || n === 'ブラウザー')
      return (
        (await this.titles()).find(
          (x) => x.title !== hers && / [-–—] (?:Helium|Google Chrome|Microsoft\W*Edge|Brave|Mozilla Firefox|Opera|Vivaldi)$/.test(x.title),
        ) || null
      );
    const l = (await this.titles()).filter((x) => x.title !== hers),
      end = (x) => flat(x.title.split(/ [-–—|] /).pop()),
      w =
        l.find((x) => end(x) === n) ||
        l.find((x) => end(x).includes(n)) ||
        l.find((x) => flat(x.title).includes(n)) ||
        (b.length >= 3 && /^[ァ-ヺー]+$/.test(flat(what)) && l.find((x) => bones(x.title.split(/ [-–—|] /).pop()) === b));
    return w || null;
  }
  async titles() {
    if (process.env.KAIWA_TITLES) return JSON.parse(process.env.KAIWA_TITLES);
    const s = await this.ask('titles', 2000);
    return (s || '')
      .split('\u0002')
      .filter(Boolean)
      .map((x) => {
        const [id, cls, small, title] = x.split('\u0001');
        return { id: +id, cls, small: small === '1', title };
      });
  }
  stop() {
    try {
      this.p?.stdin.end();
    } catch {
      /* closed */
    }
  }
}
module.exports = { Hands, bones, flat };
