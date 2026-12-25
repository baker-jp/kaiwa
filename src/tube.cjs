'use strict';
// Watching a video or shorts together without sharing the screen: Windows says what plays and where in it, the captions say what is being said. No picture and no the AI needed to know either.
const { spawn } = require('child_process'),
  fs = require('fs'),
  path = require('path'),
  os = require('os');
const YT = (process.env.PATH || '')
    .split(path.delimiter)
    .map((d) => path.join(d, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'))
    .find((f) => fs.existsSync(f)), // optional: with yt-dlp installed she can read the subtitles of a video
  TAIL = / - (?:YouTube|TikTok)$/;
const WEB = / [-–—] (?:Helium|Google Chrome|Chromium|Microsoft\W*Edge|Brave|Mozilla Firefox|Opera|Vivaldi|Arc|Zen Browser)$/;
const idOf = (u) => {
  const m = String(u || '').match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return { id: m[1], site: /shorts\//.test(u) ? 'shorts' : 'youtube', url: 'https://www.youtube.com/watch?v=' + m[1] };
  const t = String(u || '').match(/tiktok\.com\/(@[\w.-]+)\/video\/(\d{8,22})/);
  return t ? { id: t[2], site: 'tiktok', url: `https://www.tiktok.com/${t[1]}/video/${t[2]}` } : null;
};
const hhmm = (s) => {
  const n = Math.max(0, Math.round(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};
function lines(json) {
  // YouTube's caption file → whole lines with their times
  const o = [];
  for (const e of json.events || []) {
    const t = (e.segs || [])
      .map((x) => x.utf8 || '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!t || (e.aAppend && t === '')) continue;
    const a = e.tStartMs / 1000,
      b = a + (e.dDurationMs || 2000) / 1000,
      p = o.at(-1);
    if (/^[[(（♪].{0,12}[\])）♪]$/.test(t)) continue;
    if (p && p.b > a) p.b = a;
    if (p && p.t === t && a - p.b < 0.3) {
      p.b = b;
      continue;
    }
    o.push({ a, b, t });
  }
  return o;
}
class Tube {
  constructor({ reach, hands, music, dir, trace }) {
    Object.assign(this, { reach, hands, music, trace });
    this.dir = path.join(dir, 'captions');
    this.mem = new Map();
    this.jobs = new Map();
    this.now_ = null;
  }
  async window(title = '') {
    const l = (await this.hands.titles().catch(() => [])).filter((x) => WEB.test(x.title)),
      t = title.slice(0, 24);
    return (t && l.find((x) => x.title.includes(t))) || l.find((x) => / - (?:YouTube|TikTok)| TikTok|\| TikTok|YouTube Shorts/.test(x.title)) || null;
  }
  async tick(want = true) {
    // follow whatever video is open; its captions are fetched as soon as it starts
    const v = this.music.video();
    if (!v && !this.shorts) {
      this.now_ = null;
      return null;
    }
    if (this.now_ && v && this.now_.title === v.title && !this.shorts) {
      this.now_.v = v;
      return this.now_;
    }
    if (this.busy) return this.now_;
    this.busy = true;
    try {
      const w = await this.window(v?.title);
      if (!w) {
        this.now_ = v ? { title: v.title, by: v.by, v, at: Date.now() } : null;
        return this.now_;
      }
      const u = idOf(await this.reach.url(w.id));
      if (this.now_ && this.now_.id && u && this.now_.id === u.id) {
        this.now_.v = v;
        this.now_.win = w.id;
        return this.now_;
      }
      this.now_ = {
        ...(u || {}),
        title:
          v?.title ||
          w.title
            .replace(WEB, '')
            .replace(TAIL, '')
            .replace(/^\(\d+\)\s*/, ''),
        by: v?.by || '',
        v,
        win: w.id,
        at: Date.now(),
      };
      if (u && want) this.captions(u).catch(() => {});
      return this.now_;
    } finally {
      this.busy = false;
    }
  }
  captions(u) {
    // → { title, by, lang, lines }
    const f = path.join(this.dir, u.id + '.json');
    if (this.mem.has(u.id)) return Promise.resolve(this.mem.get(u.id));
    if (this.jobs.has(u.id)) return this.jobs.get(u.id);
    try {
      const o = JSON.parse(fs.readFileSync(f, 'utf8'));
      this.mem.set(u.id, o);
      return Promise.resolve(o);
    } catch {
      /* not seen yet */
    }
    if (!YT) return Promise.resolve(null);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kaiwa-cap-')),
      t0 = Date.now(),
      job = new Promise((done) => {
        const p = spawn(
          YT,
          [
            '-q',
            '--no-warnings',
            '--encoding',
            'utf-8',
            '--js-runtimes',
            'node',
            '--skip-download',
            '--write-subs',
            '--write-auto-subs',
            '--sub-langs',
            'ja,ja-orig,en,en-orig',
            '--sub-format',
            'json3',
            '--ignore-no-formats-error',
            '--print',
            '%(.{id,title,channel,duration,language,description,tags})j\t%(subtitles.:.0.ext)j',
            '--no-simulate',
            '-o',
            path.join(tmp, 'c.%(ext)s'),
            u.url,
          ],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
        );
        try {
          os.setPriority(p.pid, 10);
        } catch {
          /* fine */
        }
        let s = '';
        p.stdout.setEncoding('utf8');
        p.stdout.on('data', (d) => {
          s += d;
        });
        const kill = setTimeout(() => p.kill(), 25e3);
        p.on('error', () => done(null));
        p.on('close', () => {
          clearTimeout(kill);
          try {
            done(this.pick(s, tmp));
          } catch {
            done(null);
          }
        });
      }).then((o) => {
        fs.rmSync(tmp, { recursive: true, force: true });
        this.jobs.delete(u.id);
        if (o) {
          this.mem.set(u.id, o);
          if (this.mem.size > 60) this.mem.delete(this.mem.keys().next().value);
          try {
            fs.mkdirSync(this.dir, { recursive: true });
            fs.writeFileSync(f, JSON.stringify(o));
            const l = fs.readdirSync(this.dir);
            if (l.length > 400) for (const x of l.slice(0, 100)) fs.unlinkSync(path.join(this.dir, x));
          } catch {
            /* not kept */
          }
        }
        this.trace?.(`captions ${u.id} ${o ? `${o.lang} ${o.lines.length} lines` : 'none'} ${Date.now() - t0}ms`);
        return o;
      });
    this.jobs.set(u.id, job);
    return job;
  }
  pick(out, dir) {
    const [info, subs] = out.trim().split('\n').at(-1).split('\t'),
      i = JSON.parse(info),
      own = (() => {
        try {
          return Object.keys(JSON.parse(subs));
        } catch {
          return [];
        }
      })(),
      have = (l) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(dir, `c.${l}.json3`), 'utf8'));
        } catch {
          return null;
        }
      },
      jp = /^ja/.test(i.language || '') || /[ぁ-ん]/.test(i.title || '');
    let lang = '',
      got = null;
    for (const l of [own.includes('ja') && 'ja', jp && 'ja-orig', jp && 'ja', own.includes('en') && 'en', 'en-orig', 'en'].filter(Boolean))
      if ((got = have(l))) {
        lang = l;
        break;
      }
    return {
      id: i.id,
      title: i.title || '',
      by: i.channel || '',
      secs: i.duration || 0,
      about: String(i.description || '')
        .replace(/https?:\S+/g, '')
        .replace(/\s+/g, ' ')
        .slice(0, 160),
      lang: lang.slice(0, 2),
      hand: own.includes(lang),
      lines: got ? lines(got) : [],
    };
  }
  pos() {
    const v = this.now_?.v;
    if (!v) return 0;
    const l = this.music.video();
    return (l && l.title === v.title ? l : v).pos + (this.music.readAt && (l || v).on ? (Date.now() - this.music.readAt) / 1000 : 0);
  }
  cap() {
    return this.now_?.id ? this.mem.get(this.now_.id) || null : null;
  }
  // The words just spoken: whole lines, back to the last pause or full stop, not more than about twelve seconds.
  said(back = 12, lag = 0.9) {
    const c = this.cap();
    if (!c?.lines.length) return null;
    const p = this.pos() - lag;
    let j = c.lines.findLastIndex((l) => l.a <= p);
    if (j < 0) return null;
    if (p - c.lines[j].a < 0.7 && j && c.lines[j].b - c.lines[j].a > 1.5) j--;
    let i = j;
    while (
      i > 0 &&
      c.lines[j].b - c.lines[i - 1].a < back &&
      c.lines[i].a - c.lines[i - 1].b < 0.9 &&
      !/[。！？!?」]$/.test(c.lines[i - 1].t) &&
      c.lines
        .slice(i - 1, j + 1)
        .map((l) => l.t)
        .join('').length < 70 &&
      !(c.hand && c.lines[i].t.length > 9)
    )
      i--;
    const l = c.lines.slice(i, j + 1);
    return { text: l.map((x) => x.t).join(/^ja/.test(c.lang) ? '' : ' '), a: l[0].a, b: l.at(-1).b, lang: c.lang };
  }
  story(room = 380) {
    // what it is about so far, for the AI, short
    const n = this.now_,
      c = this.cap();
    if (!n) return '';
    const p = this.pos(),
      out = [
        `見ている${n.site === 'shorts' || n.site === 'tiktok' ? 'ショート動画' : '動画'}：「${(c?.title || n.title).slice(0, 90)}」${c?.by || n.by ? `（${(c?.by || n.by).slice(0, 30)}）` : ''}${n.v?.end > 90 ? `、${hhmm(p)}/${hhmm(n.v.end)}のところ` : ''}`,
      ];
    if (c?.lines.length) {
      const b = n.v?.end > 90 ? c.lines.filter((l) => l.a <= p + 1) : c.lines,
        k = c.lang === 'en' ? 3 : 1;
      let t = '',
        left = room * k;
      for (const l of [...b].reverse()) {
        if ((left -= l.t.length + 1) < 0) break;
        t = l.t + ' ' + t;
      }
      if (b.length && b[0].a < p && !t.startsWith(b[0].t) && n.v?.end > 90) {
        let h = '';
        for (const l of b) {
          if (h.length > 110 * k) break;
          h += l.t + ' ';
        }
        t = h.trim() + '……' + t;
      }
      if (t) out.push(`話していること：「${t.trim()}」`);
    } else if (c?.about) out.push(`説明：${c.about}`);
    return out.join('。');
  }
  /* short videos */
  open(site) {
    this.shorts = { site, at: Date.now(), n: 0 };
    this.now_ = null;
    this.hands.web(site === 'tiktok' ? 'https://www.tiktok.com/foryou' : 'https://www.youtube.com/shorts');
  }
  async move(to) {
    const w = await this.window();
    if (!w) return false;
    this.shorts ||= { site: 'youtube', at: Date.now(), n: 0 };
    this.shorts.n++;
    this.shorts.at = Date.now();
    const y = await this.reach.tap(w.id, to === 'prev' ? 'up' : 'down');
    this.now_ = null;
    return y;
  }
  end() {
    this.shorts = null;
  }
}
module.exports = { Tube, idOf, lines };
