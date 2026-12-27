'use strict';
// Spotify's own window, read like a person would: search, songs only, take the row that really is the song. Nothing is pressed before the search field shows THIS search.
const T = require('./tunes.cjs'), { bones } = require('./hands.cjs'), zz = (ms) => new Promise((r) => setTimeout(r, ms));
const FAKE = /karaoke|カラオケ|tribute|made popular|originally performed|in the style of|instrumental|インスト|backing|オルゴール|music box|ピアノ|piano|8.?bit|lullab|cover|カバー|歌ってみた|sped.?up|speed up|slowed|reverb|nightcore|chopped/i, OTHER = /\blive\b|ライブ|remix|リミックス|acoustic|アコースティック|demo\b|first take/i;
const jp = (s) => /[ぁ-んァ-ヶ一-龯]/.test(s), box = (s) => T.flat(String(s || '').replace(/\+/g, ' ')), core = (s) => T.flat(String(s || '').replace(/ [([].*$| - .*$/, ''));
const names = (by) => { const l = String(by || '').split(/, |、| & | feat\.? /i), a = T.artist(by); return [...new Set([...l, ...(a ? [a.name, ...a.al] : [])])].filter(Boolean); };
const sameBy = (row, by) => { if (!by) return true; const r = String(row).split(/, /), n = names(by); return r.some((x) => { const f = T.flat(x), a = T.artist(x); return n.some((y) => { const g = T.flat(y); return f === g || (a && a === T.artist(y)) || (Math.min(f.length, g.length) > 3 && (f.includes(g) || g.includes(f))) || (jp(x) !== jp(y) && bones(x).length > 2 && bones(x) === bones(y)); }); }); };
function titleScore(row, s) { // 0-10
  let best = 0; for (const t of [s.title, ...(s.al || [])]) { const f = T.flat(row), g = T.flat(t), c = core(row), d = core(t); if (!g || !f) continue; let k = 0; if (f === g) k = 10; else if (c && c === d) k = 9; else if (jp(row) !== jp(t) && bones(core(row)).length > 1 && bones(core(row)) === bones(core(t))) k = 8; else if (g.length > 2 && f.startsWith(g)) k = 6; else if (Math.min(f.length, g.length) > 3 && (f.includes(g) || g.includes(f))) k = 5; best = Math.max(best, k); } return best;
}
// rows as Spotify orders them → the right one, or null. want.raw: his own words, when no song list knows them.
function best(rows, s) {
  const said = [s.title, s.by, s.raw].join(' '); let top = null, k = 0;
  rows.forEach((r, n) => {
    let p; const by = sameBy(r.by, s.by), t = titleScore(r.title, s); if (s.artist) p = sameBy(r.by, s.artist) ? 10 : 0;
    else if (s.raw) { const q = T.flat(s.raw), a = T.flat(r.by.split(', ')[0]), b = core(r.title), l = s.raw.split(/の|[\s　]+/).map(T.flat).filter(Boolean); p = titleScore(r.title, { title: s.raw }); if (l.length > 1 && l.every((x) => (a + b).includes(x))) p = 10; else if (a && b && q.includes(b) && q.includes(a)) p = 10; else if (sameBy(r.by, s.raw)) p = Math.max(p, 8); else if (!p && n < 3 && bones(s.raw).length > 2 && (bones(r.title) === bones(s.raw) || bones(r.by) === bones(s.raw))) p = 7; }
    else if (by && t) p = t + 2; else if (by && s.by && n < 3 && jp(r.title) !== jp(s.title)) p = 5; /* 宿命 is "Shukumei" there */ else p = !s.by && t >= 8 ? t : 0;
    if (!p) return; if (FAKE.test(r.title + ' ' + r.by) && !FAKE.test(said)) p -= 8; else if (OTHER.test(r.title) && !OTHER.test(said)) p -= 2; p -= n * .05; if (p > k) { k = p; top = r; }
  }); return k > 3 ? top : null;
}
class Spot {
  constructor(o) { Object.assign(this, o); this.last = null; } // reach, hands, now, uri, win
  async open(u, w) { this.uri(u); return w || this.win(); }
  // search → { w, rows } once the field really shows this search and the song rows are there
  async search(q, live = () => true, tab = ['曲', 'Songs']) {
    const want = box(q), kind = tab[1] === 'Albums' ? 'albums' : 'tracks', sig = (r) => r.rows.length + r.rows.slice(0, 12).map((x) => x.by + x.title).join('|'); let w = await this.win(1); const r0 = w ? await this.reach.tracks(w) : { box: '', rows: [] };
    if (this.last?.kind === kind && box(this.last.q) === want && box(r0.box) === want && r0.rows.length) return { w, rows: r0.rows }; // still open from a moment ago
    if (!this.plain && live()) { w = await this.open(`spotify:app:search:${encodeURIComponent(q)}:${kind}`); if (!w) return null; const old = sig(r0), t0 = this.now(); let at = 0, fresh = !r0.rows.length; while (this.now() - t0 < 4200 && live()) { const r = await this.reach.tracks(w); if (box(r.box) !== want) { await zz(60); continue; } at ||= this.now(); if (!r.rows.length || sig(r) !== old) fresh = true; if (r.rows.length && (fresh || this.now() - at > 1500)) { this.last = { q, kind, at: this.now() }; this.missed = 0; return { w, rows: r.rows }; } await zz(60); } if ((this.missed = (this.missed || 0) + 1) > 2) this.plain = true; } // straight to the right tab. The field changes before the list does: rows from the search before do not count
    for (let go = 0; go < 2 && live(); go++) {
      w = await this.open('spotify:search:' + encodeURIComponent(q)); if (!w) return null; const t0 = this.now(); let at = 0, seen = 0, lost = 0; while (this.now() - t0 < (go ? 6000 : 4500) && live()) { const r = await this.reach.tracks(w); if (box(r.box) !== want) { seen = 0; if (at && ++lost > 4) break; await zz(90); continue; } seen ||= this.now(); if (this.now() - seen < 380 + go * 400) { await zz(70); continue; } /* pressing the filter while the page still changes throws Spotify back to the search before */ if (at && r.rows.length) { this.last = { q, kind, at: this.now() }; return { w, rows: r.rows }; } if (this.now() - at > 900) { at = this.now(); if ((await this.reach.push(w, tab[0])).r !== 'ok') await this.reach.push(w, tab[1]); } await zz(90); } // a new search always starts at "all"
    } return w ? { w, rows: [] } : null;
  }
  async shown() { // what is on the page now, without searching again
    const w = await this.win(1500); if (!w) return null; let r = await this.reach.tracks(w); if (!r.rows.length && r.box) { if ((await this.reach.push(w, '曲')).r !== 'ok') await this.reach.push(w, 'Songs'); for (let i = 0; i < 20 && !r.rows.length; i++) { await zz(120); r = await this.reach.tracks(w); } } return { w, rows: r.rows };
  }
  async press(r) { return r.on ? 'on' : (await this.reach.row(r.i, r.title)); }
}
module.exports = { Spot, best, sameBy, titleScore, box, core };
