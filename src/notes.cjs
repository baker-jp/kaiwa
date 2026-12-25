'use strict';
// Notes in Notepad++. She adds plain text at the end of a tab and can take back her own last line; she never saves, closes or changes anything of the user's.
const fs = require('fs');
const EXE = ['C:/Program Files/Notepad++/notepad++.exe', 'C:/Program Files (x86)/Notepad++/notepad++.exe'].find((f) => fs.existsSync(f)),
  zz = (ms) => new Promise((r) => setTimeout(r, ms));
const name = (t) => t.replace(/^\*/, '').replace(/ - Notepad\+\+.*$/, '');
class Notes {
  constructor({ reach, run, now = Date.now }) {
    Object.assign(this, { reach, run, now });
    this.mine = null;
    this.on = null;
    this.did = [];
  } // mine: the tab she writes in; on: the user is dictating
  async up() {
    const t = await this.reach.note('title');
    if (t.r === 'ok') return true;
    if (!EXE) return false;
    this.run(EXE, []);
    for (let i = 0; i < 40; i++) {
      await zz(150);
      if ((await this.reach.note('title')).r === 'ok') {
        await zz(250);
        return 'new';
      }
    }
    return false;
  }
  async title() {
    const t = await this.reach.note('title');
    return t.r === 'ok' ? name(t.text) : null;
  }
  async open() {
    if (!(await this.up())) return false;
    const x = await this.reach.note('new');
    if (x.r !== 'ok') return false;
    await zz(80);
    this.mine = await this.title();
    this.did = [];
    return true;
  }
  async show() {
    if ((await this.up()) !== true) return !!EXE;
    this.run(EXE, []);
    return true;
  } // one window only: starting it again brings it to the front
  last() {
    const l = this.did.at(-1);
    return l && this.now() - l.at < 60 * 60e3
      ? {
          tab: l.tab,
          lines: this.did
            .filter((x) => x.tab === l.tab)
            .slice(-3)
            .map((x) => x.text),
        }
      : null;
  }
  neat(s) {
    return String(s)
      .replace(/^(?:えっと|えーと|あの|その|んー|うーん|まあ)[、\s]*/g, '')
      .replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ')
      .trim()
      .slice(0, 1200);
  }
  async add(text, { here = false } = {}) {
    const s = this.neat(text);
    if (!s) return false;
    const up = await this.up();
    if (!up) return false;
    const now = await this.title();
    if (!here && (!this.mine || now !== this.mine)) {
      if (!(await this.open())) return false;
    }
    const tab = await this.title(),
      x = await this.reach.note('add', s);
    if (x.r !== 'ok') return false;
    this.did.push({ tab, at: this.now(), text: s });
    return true;
  }
  async undo() {
    const l = this.did.pop();
    if (!l || this.now() - l.at > 10 * 60e3 || (await this.title()) !== l.tab) return false;
    return (await this.reach.note('undo')).r === 'ok';
  }
  async read() {
    const x = await this.reach.note('read');
    return x.r === 'ok' ? { text: x.text.replace(/\r/g, '').trim(), tab: await this.title() } : null;
  }
  async start() {
    if (!(await this.open())) return false;
    this.on = { n: 0, at: this.now() };
    return true;
  }
  async line(text) {
    const o = this.on;
    if (!o) return false;
    o.at = this.now();
    if (!(await this.add(text, { here: true }))) return false;
    o.n++;
    return true;
  }
  end() {
    const n = this.on?.n || 0;
    this.on = null;
    return n;
  }
  stale() {
    return this.on && this.now() - this.on.at > 5 * 60e3;
  }
}
module.exports = { Notes, EXE };
