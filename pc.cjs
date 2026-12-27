'use strict';
// The running picture of his PC: which windows are open, where they stand, which one is in front. Read in a few hundredths of a second, so it is always fresh when he has finished a sentence.
// What Claude may see of it is decided here: names of programs, and the title only where it is harmless. Chats, mail, banks, passwords and private windows are never more than a name.
const A = '\u0001', B = '\u0002';
const WEB = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|helium|arc|zen)$/, TAIL = / [-–—] (?:Helium|Google Chrome|Chromium|Microsoft\W*Edge|Brave|Mozilla Firefox|Opera|Vivaldi|Arc|Zen Browser)$/;
const PRIVATE = /inprivate|incognito|シークレット|プライベート|private (?:browsing|window)|secret mode/i, CLOSED = /gmail|outlook|メール|受信トレイ|inbox|\bmail\b|messenger|whatsapp|telegram|slack|teams|discord|\bline\b|instagram|direct message|\bDMs?\b|bank|銀行|paypal|stripe|billing|checkout|支払|1password|bitwarden|keepass|password|パスワード|sign ?in|log ?in|ログイン|@/i;
const NAME = { discord: 'Discord', spotify: 'Spotify', anki: 'Anki', 'notepad++': 'Notepad++', notepad: 'メモ帳', explorer: 'エクスプローラー', code: 'VS Code', steam: 'Steam', steamwebhelper: 'Steam', claude: 'Claude', obs64: 'OBS', vlc: 'VLC', mpv: 'mpv', winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', krita: 'Krita', blender: 'Blender', windowsterminal: 'ターミナル', powershell: 'ターミナル', cmd: 'ターミナル', taskmgr: 'タスクマネージャー', calculatorapp: '電卓', systemsettings: 'Windowsの設定', photos: 'フォト', mspaint: 'ペイント', slack: 'Slack', zoom: 'Zoom', line: 'LINE', telegram: 'Telegram', thunderbird: 'メール', olk: 'メール', outlook: 'メール', javaw: 'Minecraft', acrobat: 'PDF', sumatrapdf: 'PDF', chrome: 'Chrome', msedge: 'Edge', helium: 'Helium', firefox: 'Firefox', brave: 'Brave', applicationframehost: '' };
const cap = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s), neat = (t) => t.replace(/^\(\d+\+?\)\s*/, '').replace(/[〔〕「」\n|｜]/g, ' ').replace(/\s+/g, ' ').trim();
function parse(s) { return String(s || '').split(B).filter(Boolean).map((x) => { const [id, exe, state, mon, mons, l, r, t, b, see, title = ''] = x.split(A); return { id: +id, exe, state, mon: +mon, mons: parseInt(mons, 10), main: /:/.test(mons) && +mons.split(':')[1] === +mon, home: /:/.test(mons) ? +mons.split(':')[1] : -1, l: +l, r: +r, t: +t, b: +b, see: +see, title }; }); }
/* a name that may be told; '' = not worth telling */
function label(w) {
  const raw = w.title.replace(TAIL, ''), t = neat(raw);
  if (WEB.test(w.exe)) { if (PRIVATE.test(w.title)) return 'ブラウザーの窓'; if (/ - YouTube$|^YouTube$/.test(t)) { const v = t.replace(/ ?-? ?YouTube$/, ''); return v ? `YouTube「${cap(v, 32)}」` : 'YouTube'; } if (/ - Twitch$/.test(t)) return `Twitch「${cap(t.replace(/ - Twitch$/, ''), 24)}」`; if (CLOSED.test(raw)) return /gmail|mail|inbox|受信/i.test(raw) ? 'メールのページ' : 'ブラウザーの窓'; return !t || /^(?:新しいタブ|New Tab)$/i.test(t) ? '新しいタブ' : `${NAME[w.exe] || 'ブラウザー'}「${cap(t, 36)}」`; }
  const n = NAME[w.exe]; if (n) return n; if (w.exe === 'applicationframehost') return CLOSED.test(t) ? '' : cap(t, 20); if (/^(?:textinputhost|searchhost|shellexperiencehost|startmenuexperiencehost|lockapp|nvidia overlay)$/.test(w.exe)) return ''; return cap(w.exe, 20);
}
const where = (w) => { const wide = w.r - w.l, c = (w.l + w.r) / 2; return w.state === 'max' || wide >= 88 ? '' : wide > 70 ? '' : c < 42 ? '左' : c > 58 ? '右' : '真ん中'; }, MON = (i, n) => (n < 2 ? '' : n === 2 ? ['左の画面', '右の画面'][i] : i === 0 ? '左の画面' : i === n - 1 ? '右の画面' : '真ん中の画面');
class Pc {
  constructor({ reach, hers = () => '', now = Date.now }) { this.reach = reach; this.hers = hers; this.now = now; this.list = []; this.at = 0; this.busy = null; }
  fresh(ms = 700) { // at most one question at a time, and none when the picture is new enough
    if (this.now() - this.at < ms) return Promise.resolve(this.list); return this.busy ||= this.reach.ask('wins', 1500).then((s) => { if (s != null && s !== '?' && s !== 'ok') { this.list = parse(s).filter((w) => w.title !== this.hers()); this.at = this.now(); } return this.list; }, () => this.list).finally(() => { this.busy = null; });
  }
  front() { return this.list.find((w) => w.state !== 'min') || null; }
  text() { // one short line; nothing when it is old
    if (this.now() - this.at > 15e3 || !this.list.length) return ''; const all = this.list.map((w) => ({ ...w, name: label(w) })).filter((w) => w.name); if (!all.length) return ''; const open = all.filter((w) => w.state !== 'min'), f = open[0], seen = open.filter((w) => w === f || w.see >= 20), rest = open.filter((w) => !seen.includes(w)), low = all.filter((w) => w.state === 'min');
    const by = new Map(); for (const w of seen) { const k = MON(w.mon, w.mons); by.set(k, [...(by.get(k) || []), `${w.name}${where(w) ? `（${where(w)}）` : ''}${w === f ? '＝今使っている' : ''}`]); } const names = (l) => [...new Set(l.map((w) => w.name))].slice(0, 6).join('、');
    const a = all[0], desk = a.mons > 1 && a.home >= 0 ? `画面は${'〇一二三四五六'[a.mons] || a.mons}つで、メインは${MON(a.home, a.mons).replace('の画面', '')}` : ''; return [desk, [...by].map(([k, l]) => (k ? k + 'に' : '画面に') + l.slice(0, 4).join('、')).join('。'), rest.length && `後ろに隠れている：${names(rest)}`, low.length && `しまってある：${names(low)}`].filter(Boolean).join('。');
  }
}
module.exports = { CLOSED, PRIVATE, Pc, parse, label, NAME, MON };
