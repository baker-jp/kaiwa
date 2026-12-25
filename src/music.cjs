'use strict';
// Music: what is playing, starting a song by its name on Spotify, turning it down while she talks. No Spotify key: the open search of Apple's store tells which song is meant, Spotify's own page plays it.
const fs = require('fs'),
  path = require('path'),
  T = require('./tunes.cjs'),
  D = require('./dict.cjs'),
  SP = require('./spot.cjs'),
  { bones, flat: hf } = require('./hands.cjs');
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
const PLAYERS = /spotify|applemusic|itunes|foobar|aimp|musicbee|winamp|amazon ?music|tidal|deezer|media\.player|groove|youtube ?music/i,
  BROWSERS = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|helium|arc|zen)$/,
  OWN = /^(?:claude|run|node|anki|explorer|systemsettings|shellexperiencehost|)$/;
const ALIAS = {
  ディスコード: 'discord',
  ディスコ: 'discord',
  スポティファイ: 'spotify',
  スチーム: 'steam',
  クローム: 'chrome',
  エッジ: 'msedge',
  ヘリウム: 'chrome',
  ブラウザ: '*web',
  ブラウザー: '*web',
  動画: '*web',
  ビデオ: '*web',
  ユーチューブ: '*web',
  映画: '*web',
  アニメ: '*web',
  ショート: '*web',
  ゲーム: '*game',
  アンキ: 'anki',
  オービーエス: 'obs64',
  クロード: 'claude',
  ズーム: 'zoom',
  ライン: 'line',
};
const GENRE = [
  [/ヒップホップ|ラップ|hip-?hop|rap/i, 'ヒップホップ'],
  [/R&B|ソウル/i, 'アールアンドビー'],
  [/アニメ/, 'アニソン'],
  [/J-?Pop/i, 'ジェイポップ'],
  [/K-?Pop/i, 'ケイポップ'],
  [/ロック|rock|オルタナ/i, 'ロック'],
  [/ジャズ|jazz/i, 'ジャズ'],
  [/クラシック|classic/i, 'クラシック'],
  [/ダンス|エレクトロ|dance|electro/i, 'ダンス音楽'],
  [/サウンドトラック|soundtrack/i, 'サントラ'],
  [/ポップ|pop/i, 'ポップス'],
];
class Music {
  constructor({ reach, hands, load, save, cfg, now = Date.now, search }) {
    Object.assign(this, { reach, hands, load, save, cfg, now });
    this.list = [];
    this.mem = load('music.json', { info: {}, heard: {}, liked: [] });
    this.ducked = null;
    if (search) this.search = search;
    this.spot = new SP.Spot({ reach, hands, now, uri: (u) => this.uri(u), win: (ms) => this.win(ms) });
    const d = load('duck.json', null);
    if (d?.exe) {
      this.reach.mixset(d.exe, d.vol).catch(() => {});
      save('duck.json', {});
    }
  }
  async tick() {
    const l = await this.reach.now().catch(() => null);
    if (!l) return;
    this.list = l.filter((x) => x.title);
    this.readAt = this.now();
    const c = this.track(),
      k = c && c.on ? c.title + '\t' + c.by : '';
    if (k && k === this.key) {
      if (!this.counted && this.now() - this.since > 45e3) {
        this.counted = true;
        this.heard(c);
      }
    } else if (k) {
      this.key = k;
      this.since = this.now();
      this.counted = false;
      this.info(c.title, c.by).catch(() => {});
    }
  }
  track() {
    return this.list.find((x) => PLAYERS.test(x.app) && x.on) || this.list.find((x) => PLAYERS.test(x.app)) || null;
  } // the music program
  video() {
    return this.list.find((x) => !PLAYERS.test(x.app) && x.on) || this.list.find((x) => !PLAYERS.test(x.app)) || null;
  } // a video or anything else with a play button
  on() {
    return !!this.track()?.on;
  }
  heard(c) {
    const k = T.flat(c.by) + '|' + T.flat(c.title),
      h = (this.mem.heard[k] ||= { t: c.title, by: c.by, n: 0, first: new Date(this.now()).toISOString().slice(0, 10) });
    h.n++;
    h.last = new Date(this.now()).toISOString().slice(0, 10);
    const keys = Object.keys(this.mem.heard);
    if (keys.length > 3000) delete this.mem.heard[keys[0]];
    this.keep();
  }
  keep() {
    this.save('music.json', this.mem);
  }
  async search(q, limit = 6) {
    const r = await fetch(`https://itunes.apple.com/search?entity=song&limit=${limit}&country=JP&lang=ja_jp&term=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(3500),
    });
    return r.ok
      ? (await r.json()).results.map((x) => ({
          title: x.trackName,
          by: x.artistName,
          genre: x.primaryGenreName,
          year: +(x.releaseDate || '').slice(0, 4) || 0,
        }))
      : [];
  }
  async info(title, by) {
    // genre and year of a song she does not know; looked up once, then kept
    if (T.song(title, by)) return null;
    const k = T.flat(by) + '|' + T.flat(title);
    if (this.mem.info[k]) return this.mem.info[k];
    const l = await this.search(`${title} ${by}`.slice(0, 90)).catch(() => []),
      f = T.flat(title),
      m = l.find((x) => T.flat(x.title) === f) || l.find((x) => T.flat(x.title).includes(f) || f.includes(T.flat(x.title)));
    if (!m) return null;
    const o = (this.mem.info[k] = { g: GENRE.find(([re]) => re.test(m.genre))?.[1] || '', y: m.year });
    this.keep();
    return o;
  }
  name(c) {
    const a = T.artist(c.by),
      jp = a?.al.find((x) => /^[ァ-ヶー・＆ぁ-ん一-龯]+$/.test(x) && x.length > 2);
    return {
      title: c.title.replace(/ [([](?:feat|with|prod)[^)\]]*[)\]]/gi, '').slice(0, 60),
      by: c.by.split(/, |、/)[0].slice(0, 40),
      said: a && /[A-Za-z]/.test(a.name) && jp ? jp.replace(/・/g, '') : c.by.split(/, |、/)[0],
    };
  }
  // One line for the AI about this song: hers if she knows it, honest if she does not.
  view(c) {
    const s = T.song(c.title, c.by),
      a = T.artist(c.by),
      k = T.flat(c.by) + '|' + T.flat(c.title),
      h = this.mem.heard[k],
      i = this.mem.info[k],
      w = (y) => (y ? `${y}年の曲` : ''),
      again = h?.n > 3 ? `相手はこの曲を何度も聴いている（${h.n}回目くらい）` : '';
    return [
      s
        ? `あなたも知っている曲。感想は、自分の好みに合わせて言う`
        : a
          ? `この曲はよく知らない。${this.name(c).by}のことは知っている`
          : `あなたは初めて聴いた${i?.g || i?.y ? `（${[i.g, w(i.y)].filter(Boolean).join('、')}）` : ''}。知っているふりはしないで、聴いた感じだけ言う`,
      again,
    ]
      .filter(Boolean)
      .join('。');
  }
  note(text) {
    // when the user talks about the music that is playing, or about somebody she has an opinion on
    const s = String(text || ''),
      c = this.track(),
      l = [];
    if (c?.on && /(曲|歌|音楽|これ(?:いい|好き|最高|やば)|この人|ラップ|ビート|サビ|歌詞|アルバム|聴いて|聞いてる)/.test(s)) {
      const n = this.name(c);
      l.push(`今流れている曲：${n.by}「${n.title}」。${this.view(c)}`);
    }
    const f = T.flat(s);
    if (f.length > 3) {
      for (const a of T.artists) {
        if (l.length > 1) break;
        if (
          a.f.some((x) => (x.length > 3 || (/[一-龯]{2}/.test(x) && x.length > 1)) && f.includes(x)) &&
          !(c?.on && T.artist(c.by) === a && l.length)
        ) {
          if (this.toldA === a.name && this.now() - this.toldAt < 20 * 60e3) continue;
          this.toldA = a.name;
          this.toldAt = this.now();
          l.push(`${a.name}は、音楽のアーティスト`);
        }
      }
    }
    return l.join('。');
  }
  /* ---- playing ---- */
  async which(w) {
    // what the user means: a song she knows, somebody's song, or whatever the open search says. null = that is no song
    if (w.fav) return T.favourite();
    if (w.any) return T.any();
    if (w.mood) return T.forMood(w.mood) || T.any();
    const q = String(w.what || '').trim();
    if (!q) return T.any();
    const s = T.song(q);
    if (s) return s;
    const m = q.match(/^(.+?)(?:の|, | - | by )(.+)$/i);
    if (m) {
      const x = T.song(m[2], m[1]) || T.song(m[1], m[2]);
      if (x) return x;
      const b = T.artist(m[1]) || (T.artist(m[2]) && null);
      if (b) {
        const l = await this.search(`${b.name} ${m[2]}`).catch(() => []),
          y = l.find((z) => T.flat(z.title).includes(T.flat(m[2])));
        if (y) return y;
      }
    }
    const a = T.artist(q);
    if (a) {
      let r = T.flat(q);
      for (const n of [a.name, ...(a.al || []), ...(a.f || [])]) r = r.replace(T.flat(n), '');
      if (r.length > 2) {
        const l = await this.search(q).catch(() => []),
          y = l.find((z) => {
            const t = T.flat(z.title);
            return t.length > 1 && (r.includes(t) || t.includes(r));
          });
        if (y) return y;
      }
    }
    if (a) return (Math.random() < 0.4 && T.byArtist(a)) || { title: a.name, by: a.name, artist: a.name };
    if (!w.sure) {
      const e = D.look(q);
      if (e && q.length < 7 && (e.term === q || e.read === D.hira(q)) && e.rank < 60000) return null;
    }
    const l = await this.search(q.replace(/の(?=[^の]+$)/, ' ')).catch(() => []),
      f = T.flat(q),
      hit = l.find((x) => T.flat(x.title) === f);
    if (hit) return hit;
    const who = l.find((x) => T.flat(x.by) === f);
    if (who) return { title: who.by, by: who.by, artist: who.by };
    const parts = q.split(/の| /).map(T.flat).filter(Boolean),
      both = l.find((x) => parts.length > 1 && parts.every((p) => (T.flat(x.title) + T.flat(x.by)).includes(p)));
    if (both) return both;
    if (!w.sure) return null;
    const near =
      l.find((x) => {
        const t = T.flat(x.title),
          b = T.flat(x.by);
        return (
          (t.length > 2 && (f.includes(t) || t.includes(f))) ||
          (b.length > 2 && (f.includes(b) || b.includes(f))) ||
          (hf(q).length > 4 && bones(q).length > 2 && (bones(x.title) === bones(q) || bones(x.by) === bones(q)))
        );
      }) || (l.length && l.slice(0, 3).every((x) => x.by === l[0].by) ? l[0] : null);
    if (near) {
      let r = f;
      for (const x of [near.title, ...near.by.split(/, | & /), ...(T.artist(near.by)?.f || [])]) r = r.replace(T.flat(x), '');
      if (r.replace(/ノ/g, '').length < 3) return near;
    }
    return { title: q, by: '', raw: q };
  }
  async first(name) {
    return (await this.search(name).catch(() => []))[0] || null;
  }
  uri(u) {
    if (process.env.KAIWA_REACH) this.reach.ask('uri\t' + u);
    this.hands.run('explorer.exe', [u]);
  }
  async win(ms = 8000) {
    const t = this.now();
    while (this.now() - t < ms) {
      const id = await this.reach.winof?.('Spotify');
      if (id) return id;
      const w = (await this.hands.titles()).find(
        (x) =>
          x.exe === 'spotify' ||
          /^spotify/i.test(x.title) ||
          (this.track() && x.title.includes(this.track().title) && / - /.test(x.title) && !/ - (?:YouTube|.*Chrome|Helium)$/.test(x.title)),
      );
      if (w) return w.id;
      await zz(250);
    }
    return 0;
  }
  async back(f) {
    // do something in Spotify, then give the user the user's window back
    const was = await this.hands.front('').catch(() => null),
      w0 = was && !/spotify/i.test(was.exe || '') ? (await this.hands.titles().catch(() => []))[0] : null;
    try {
      return await f();
    } finally {
      if (w0 && !/spotify/i.test(w0.exe || w0.title)) this.hands.ask('focus ' + w0.id, 2000).catch(() => {});
    }
  }
  is(c, r) {
    return !!c && SP.titleScore(c.title, r) >= 8 && SP.sameBy(c.by, r.by);
  }
  async sure(r, was, live) {
    // did it really start? an advert first is fine
    for (let i = 0; i < 34 && live(); i++) {
      await this.tick();
      const c = this.track();
      if (c?.on && (this.is(c, r) || /^(?:advertisement|広告|spotify)/i.test(c.title))) return true;
      if (c?.on && i > 14 && c.title !== was) return SP.sameBy(c.by, r.by);
      await zz(120);
    }
    return false;
  }
  async play(s, live = () => true) {
    // → { title, by } of what really plays, or false
    await this.tick();
    const c = this.track();
    if (!s.artist && !s.raw && c && this.is(c, s)) {
      await this.reach.media(c.on ? 'to' : 'play', c.on ? 0 : '', c.app.toLowerCase());
      return { title: c.title, by: c.by };
    } // it is already on: start it again instead of pressing pause by mistake
    return this.back(async () => {
      const qs = s.artist
        ? [s.artist]
        : s.raw
          ? [s.raw.replace(/の(?=[^の]+$)/, ' '), s.raw]
          : [`${s.title} ${s.by}`, ...(s.al?.[0] ? [`${s.al[0]} ${s.by}`] : []), s.title];
      const done = new Set();
      for (const q0 of qs) {
        const q = q0
          .replace(/[():*"+[\]]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!q || done.has(q) || !live()) continue;
        done.add(q);
        const l = await this.spot.search(q, live);
        if (!l) return false;
        let r = SP.best(l.rows, s);
        if (r && s.artist) {
          const mine = l.rows.filter((x) => SP.sameBy(x.by, s.artist) && SP.best([x], s)).slice(0, 8),
            fresh = mine.filter((x) => !(this.lately ||= []).includes(x.title));
          r = (fresh.length ? fresh : mine)[Math.floor(Math.random() * (fresh.length || mine.length))];
        }
        if (!r) continue;
        return this.start(l.w, r, live);
      }
      return false;
    });
  }
  async start(w, r, live = () => true) {
    const was = this.track()?.title;
    this.lately = [r.title, ...(this.lately || [])].slice(0, 12);
    for (let n = 0; n < 2 && live(); n++) {
      let row = r;
      if (n) {
        const l = await this.reach.tracks(w);
        row = l.rows.find((x) => x.title === r.title && x.by === r.by);
        if (!row) break;
      }
      const p = await this.spot.press(row);
      if (p === 'on') return { title: r.title, by: r.by };
      if (p === 'ok' && (await this.sure(r, was, live))) {
        const c = this.track();
        return this.is(c, r) || !c ? { title: r.title, by: r.by } : { title: r.title, by: r.by };
      }
    }
    return false;
  }
  async nth(n, live) {
    return this.back(async () => {
      const l = await this.spot.shown();
      if (!l) return false;
      const r = n < 0 ? l.rows.at(n) : l.rows[n];
      return r ? this.start(l.w, r, live) : false;
    });
  } // "the top one": what the page shows, no new search
  async playlist(name, live = () => true) {
    // one of the user's playlists, or the user's liked songs (name = null)
    return this.back(async () => {
      await this.tick();
      const c0 = this.track(),
        was = c0?.title,
        on0 = c0?.on,
        began = async () => {
          for (let i = 0; i < 22 && live(); i++) {
            await zz(130);
            await this.tick();
            const c = this.track();
            if (c?.on && (c.title !== was || !on0)) return true;
          }
          return false;
        };
      let w,
        title = 'お気に入りの曲';
      if (!name) {
        w = await this.spot.open('spotify:collection:tracks');
        if (!w) return false;
      } else {
        w = (await this.win(400)) || (await this.spot.open('spotify:'));
        if (!w) return false;
        await zz(200);
        const f = T.flat(name),
          l = (await this.reach.names(w, 900)).map((x) => [x, /^(.+?) (?:プレイリスト|Playlist)(?: •.*)?$/.exec(x)?.[1]]).filter((x) => x[1]),
          m =
            l.find((x) => T.flat(x[1]) === f) ||
            l.find((x) => f.length > 1 && (T.flat(x[1]).includes(f) || (f.includes(T.flat(x[1])) && T.flat(x[1]).length > 2))) ||
            l.find((x) => bones(x[1]).length > 1 && bones(x[1]) === bones(name));
        if (!m) return null;
        title = m[1];
        if ((await this.reach.push(w, m[0])).r !== 'ok') return false;
      }
      for (let i = 0; i < 30 && live(); i++) {
        await zz(150);
        for (const b of [title + 'を再生', 'Play ' + title, ...(name ? [] : ['Liked Songsを再生', 'Play Liked Songs'])]) {
          const r = await this.reach.push(w, b);
          if (r.r === 'ok' && (await began())) return { title };
        }
        if ((await this.reach.push(w, title + 'を一時停止', true)).r === 'ok') return { title };
      }
      return false;
    });
  }
  async queue(s, live = () => true) {
    // next up, without stopping this song
    return this.back(async () => {
      for (let go = 0; go < 2 && live(); go++) {
        if (go) await zz(400);
        const l = await this.spot.search((s.raw || s.artist || `${s.title} ${s.by}`).replace(/[():*"+[\]]/g, ' ').trim(), live),
          r = l && SP.best(l.rows, s);
        if (!r) continue;
        if ((await this.reach.push(l.w, `${r.by}「${r.title}」のその他のオプション`)).r !== 'ok') continue;
        for (let i = 0; i < 12; i++) {
          await zz(120);
          for (const b of ['[次に再生] に追加', '次に再生に追加', '「次に再生」に追加', '再生待ちに追加', 'キューに追加', 'Add to queue'])
            if ((await this.reach.push(l.w, b)).r === 'ok') return { title: r.title, by: r.by };
        }
      }
      return false;
    });
  }
  async button(re) {
    const w = await this.win(400);
    if (!w) return null;
    const n = (await this.reach.names(w, 900)).find((x) => re.test(x));
    return n ? (await this.reach.push(w, n)).r === 'ok' : false;
  }
  /* ---- volumes ---- */
  pick(app, mix) {
    // the program the user means, by the name the user uses
    if (app === '*music') return mix.find((x) => PLAYERS.test(x.exe))?.exe || null;
    const f = hf(app),
      al = Object.entries(ALIAS).find(([k]) => hf(k) === f)?.[1];
    if (al === '*web') return mix.find((x) => BROWSERS.test(x.exe) && x.on)?.exe || mix.find((x) => BROWSERS.test(x.exe))?.exe || null;
    if (al === '*game')
      return (
        mix.find(
          (x) => x.on && !PLAYERS.test(x.exe) && !BROWSERS.test(x.exe) && !OWN.test(x.exe) && !/discord|steam|zoom|teams|obs|slack|line/.test(x.exe),
        )?.exe || null
      );
    const n = al || f,
      t = !al && this.hands.find(app),
      id =
        t?.kind === 'app'
          ? hf(
              t.to
                .split(/[\\!]/)
                .pop()
                .replace(/\.exe$/i, ''),
            )
          : '';
    return (
      (
        mix.find((x) => hf(x.exe) === n) ||
        mix.find((x) => n.length > 2 && (hf(x.exe).startsWith(n) || (n.startsWith(hf(x.exe)) && x.exe.length > 2))) ||
        (id && mix.find((x) => hf(x.exe) === id || (id.includes(hf(x.exe)) && x.exe.length > 3))) ||
        (/^[ァ-ヺー]+$/.test(hf(app)) && bones(app).length > 2 && mix.find((x) => bones(x.exe) === bones(app))) ||
        null
      )?.exe || null
    );
  }
  async volume(w) {
    // → the new volume, or null when no such program makes sound
    const mix = await this.reach.mix(),
      exe = this.pick(w.app, mix);
    if (!exe) return null;
    const d = this.ducked,
      cur = d?.exe === exe ? d.vol : mix.find((x) => x.exe === exe).vol;
    if ('mute' in w) {
      await this.reach.mixset(exe, w.mute ? 'mute' : 'unmute');
      return w.mute ? 0 : cur;
    }
    const to = Math.max(0, Math.min(100, 'to' in w ? w.to : cur + w.by));
    if (d?.exe === exe) {
      d.vol = to;
      this.save('duck.json', { exe, vol: to });
      await this.reach.mixset(exe, Math.min(to, this.low(to)));
    } else await this.reach.mixset(exe, to);
    return to;
  }
  low(v) {
    return Math.round(v * 0.28);
  }
  async duck(on) {
    // down when she is about to speak, back up a moment after
    clearTimeout(this.upT);
    if (on) {
      if (this.cfg().duck === false || this.ducked || !this.on()) return;
      const exe = 'spotify',
        x = (await this.reach.mix()).find((y) => PLAYERS.test(y.exe) && y.on && !y.mute);
      if (!x || this.ducked || x.vol < 8) return;
      this.ducked = { exe: x.exe || exe, vol: x.vol };
      this.save('duck.json', this.ducked);
      await this.glide(x.exe, x.vol, this.low(x.vol));
      return;
    }
    if (!this.ducked) return;
    this.upT = setTimeout(() => this.up().catch(() => {}), 700);
    this.upT.unref?.();
  }
  async up() {
    const d = this.ducked;
    if (!d) return;
    this.ducked = null;
    const x = (await this.reach.mix()).find((y) => y.exe === d.exe);
    if (x && Math.abs(x.vol - this.low(d.vol)) < 9) await this.glide(d.exe, x.vol, d.vol);
    if (!this.ducked) this.save('duck.json', {});
  } // if the user moved it himself in between, the user's choice stays
  async glide(exe, a, b) {
    const n = 4,
      me = (this.gl = {});
    for (let i = 1; i <= n; i++) {
      if (this.gl !== me) return;
      await this.reach.mixset(exe, Math.round(a + ((b - a) * i) / n));
      await zz(28);
    }
  }
  stop() {
    clearTimeout(this.upT);
    const d = this.ducked;
    this.ducked = null;
    if (d) {
      this.reach.mixset(d.exe, d.vol).catch(() => {});
      this.save('duck.json', {});
    }
  }
}
module.exports = { Music, PLAYERS, BROWSERS };
