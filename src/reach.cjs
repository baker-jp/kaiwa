'use strict';
// Talks to reach.exe: what is playing, one program's volume, where windows stand, what is under the mouse.
const { spawn } = require('child_process'),
  fs = require('fs'),
  path = require('path');
const EXE = path.join(__dirname, 'reach.exe'),
  A = '\u0001',
  B = '\u0002',
  cut = (s, c) => String(s || '').split(c);
const ACTS = /^(?:media|mixset|place|push|tap|wheel|song|row|watch|pushitem|note\t(?:new|add|undo))\t/,
  PAD = () => process.env.KAIWA_PAD || '';
class Reach {
  constructor() {
    this.wait = [];
    this.p = null;
  }
  ask(l, ms = 3000) {
    if (process.env.KAIWA_REACH) {
      const f = require(process.env.KAIWA_REACH);
      return Promise.resolve(f(l));
    } // tests bring their own PC
    if (process.env.KAIWA_DRY && ACTS.test(l)) {
      console.log('DRY', l.replace(/\t/g, ' '));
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
          if (x[0] === '!' && process.env.KAIWA_TRACE) console.log('reach', x);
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
  async now() {
    const s = await this.ask('now', 5000);
    return cut(s, B)
      .filter(Boolean)
      .map((x) => {
        const [app, on, title, by, album, pos, end, cur, seek] = cut(x, A);
        return { app, on: on === '1', title, by, album, pos: +pos, end: +end, cur: cur === '1', seek: seek === '1' };
      });
  }
  media(what, arg = '', app = '') {
    return this.ask(`media\t${what}\t${arg}\t${app}`);
  }
  async mix() {
    const s = await this.ask('mix');
    return cut(s, B)
      .filter(Boolean)
      .map((x) => {
        const [exe, vol, mute, on] = cut(x, A);
        return { exe, vol: +vol, mute: mute === '1', on: on === '1' };
      });
  }
  async mixset(exe, to) {
    const r = await this.ask(`mixset\t${exe}\t${to}`);
    return r == null || r === 'no' ? null : +r;
  }
  async place(id, where, like = '') {
    return (await this.ask(`place\t${id}\t${where}\t${like}`)) === 'ok';
  }
  async spot() {
    const s = await this.ask('spot', 1500);
    if (!s) return null;
    const [exe, title, me, up, word, line, at, win] = cut(s, B),
      el = (x) => {
        const [kind, name, value, help, pass] = cut(x, A);
        return { kind, name, value, help, secret: pass === '1' };
      };
    return { exe, title, me: el(me), up: el(up), word, line, at, win: +win };
  }
  async url(id) {
    return (await this.ask(`url\t${id}`, 2500)) || '';
  }
  async text(id, max = 14000) {
    const s = await this.ask(`text\t${id}\t${max}`, 6000);
    return s ? Buffer.from(s, 'base64').toString('utf8') : '';
  }
  async push(id, name, dry) {
    const [r, x] = cut(await this.ask(`push\t${id}\t${name.replace(/\t/g, ' ')}\t${dry ? 'dry' : ''}`, 6000), A);
    return { r: r || 'none', name: x };
  }
  async videos(id) {
    return cut(await this.ask(`videos\t${id}`, 6000), B)
      .filter(Boolean)
      .map((x) => {
        const [i, l, t, r, b, s, name, by, v] = cut(x, A);
        return { i: +i, l: +l, t: +t, r: +r, b: +b, s: !!s, name, by, id: v };
      });
  }
  async watch(v) {
    return cut(await this.ask(`watch\t${v}`, 5000), A)[0];
  }
  async tracks(id) {
    const [box, ...l] = cut(await this.ask(`tracks\t${id}`, 6000), B);
    return {
      box: box || '',
      rows: l.filter(Boolean).map((x, i) => {
        const [by, title, on] = cut(x, A);
        return { i, by, title, on: on === '1' };
      }),
    };
  }
  async winof(name) {
    return +(await this.ask(`winof\t${name}`, 3000)) || 0;
  }
  async row(i, title, dry) {
    return cut(await this.ask(`row\t${i}\t${title.replace(/\t/g, ' ')}\t${dry ? 'dry' : ''}`, 5000), A)[0];
  }
  async song(id, title, by, dry) {
    const [r, x] = cut(await this.ask(`song\t${id}\t${title}\t${by}\t${dry ? 'dry' : ''}`, 5000), A);
    return { r: r || 'none', name: x };
  }
  async note(what, text = '') {
    const [r, x = ''] = cut(await this.ask(`note\t${what}\t${text && Buffer.from(text, 'utf8').toString('base64')}\t${PAD()}`, 5000), A);
    return { r: r || 'no', text: what === 'read' ? Buffer.from(x, 'base64').toString('utf8') : x };
  }
  async items(id) {
    return cut(await this.ask(`items\t${id}`, 6000), B).filter(Boolean);
  } // what can be pressed, with numbers and places
  async pushitem(id, n, dry) {
    const [r, x] = cut(await this.ask(`pushitem\t${id}\t${n}\t${dry ? 'dry' : ''}`, 6000), A);
    return { r: r || 'none', name: x };
  }
  async names(id, max = 200) {
    return cut(await this.ask(`names\t${id}\t${max}`, 6000), B).filter(Boolean);
  }
  async status(id, to = '') {
    const [r, was] = cut(await this.ask(`status\t${id}\t${to}`, 14000), A);
    return { r, was: was || '' };
  } // to: online, idle, dnd, hidden; '' only reads it
  async saying(id, text, dry) {
    const [r, was, now, can] = cut(await this.ask(`saying\t${id}\t${Buffer.from(text, 'utf8').toString('base64')}\t${dry ? 'dry' : ''}`, 16000), A);
    return { r, was: was || '', now, can };
  }
  async visit(id, name) {
    const [r, x] = cut(await this.ask(`visit\t${id}\t${Buffer.from(name, 'utf8').toString('base64')}`, 12000), A);
    return { r, title: x || '' };
  }
  async voice(id, what, to = '') {
    const [r, was] = cut(await this.ask(`voice\t${id}\t${what}\t${to}`, 5000), A);
    return { r, was: was || '' };
  }
  async box(id, dry) {
    const [r, x] = cut(await this.ask(`box\t${id}\t${dry ? 'dry' : ''}`, 6000), A);
    return r === 'ok' ? x || '' : null;
  }
  async tap(id, k) {
    return (await this.ask(`tap\t${id}\t${k}`)) === 'ok';
  }
  wheel(id, n) {
    return this.ask(`wheel\t${id}\t${n}`);
  }
  async idle() {
    return +(await this.ask('idle')) || 0;
  }
  stop() {
    try {
      this.p?.stdin.end();
    } catch {
      /* closed */
    }
  }
}
module.exports = { Reach };
