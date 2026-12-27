'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { fork } = require('child_process');
const { core } = require('./skills.cjs');
const grants = {
  instant: '決まった言い方で動く。',
  ai: 'AIが自分で使うことがある。',
  minute: '電話していなくても、一分ごとに動く。',
  settings: '自分の設定を読む。',
  speak: '短い一言を言ってもらう。',
  words: '関係のある短い指示と、聞き返したときの答えを受け取る。'
};
const key = /^[a-z][a-z0-9_-]{0,14}$/;
const check = (ok, why) => { if (!ok) throw Error(why); };
const clean = (s, n) => typeof s === 'string' && s.trim() && s.length <= n && !/[\p{C}\p{Zl}\p{Zp}|｜]/u.test(s);
function read(file, max) {
  const stat = fs.lstatSync(file);
  check(stat.isFile() && stat.size <= max, 'ファイルがないか、リンクか、大きすぎます。');
  return fs.readFileSync(file);
}
function manifest(dir, id) {
  check(key.test(id), 'フォルダー名は短い英小文字で付けてください。');
  const raw = read(path.join(dir, 'manifest.json'), 16384);
  const { name, description, version, permissions, orders = [], settings = [] } = JSON.parse(raw);
  check(clean(name, 48) && clean(description, 180) && clean(version, 24), '名前と説明、版を確かめてください。');
  check(Array.isArray(permissions) && permissions.length <= Object.keys(grants).length && permissions.every(p => typeof p === 'string' && Object.hasOwn(grants, p)), '知らない権限です。');
  const has = p => permissions.includes(p);
  check(Array.isArray(orders) && orders.length <= 6 && Array.isArray(settings) && settings.length <= 6, '指示と設定はそれぞれ六つまでです。');
  const actions = orders.map(({ action, phrase, ai }) => {
    check(typeof action === 'string' && key.test(action) && (phrase || ai), '指示の名前を確かめてください。');
    if (phrase !== undefined) check(has('instant') && clean(phrase, 40) && core(phrase).length >= 2, '言い方と、声で動く権限を確かめてください。');
    if (ai !== undefined) check(has('ai') && clean(ai, 20), 'AIへの説明と権限を確かめてください。');
    return { action, phrase, ai };
  });
  const fields = settings.map(({ name, label, type = 'text', value = type === 'checkbox' ? false : '' }) => {
    check(has('settings') && typeof name === 'string' && key.test(name) && clean(label, 48) && valid(type, value), '設定の内容と権限を確かめてください。');
    check(type !== 'password' || value === '', '秘密の欄の初期値は空にしてください。');
    return { name, label, type, value };
  });
  check(new Set(actions.map(x => x.action)).size === actions.length && new Set(fields.map(x => x.name)).size === fields.length, '同じ名前が二つあります。');
  const hash = crypto.createHash('sha256').update(read(path.join(dir, 'index.cjs'), 256 * 1024)).digest('hex');
  const revision = crypto.createHash('sha256').update(raw).update(hash).digest('hex');
  return { id, name, description, version, permissions, actions, fields, revision, hash };
}
function valid(type, v) {
  if (type === 'password') return v === '' || !!clean(v, 2048);
  if (type === 'checkbox') return typeof v === 'boolean';
  if (type === 'date') return typeof v === 'string' && (!v || /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v));
  return type === 'text' && (v === '' || !!clean(v, 100));
}

class Plugins {
  constructor({ root, own, state = {}, save, publish, speak, remember, timeout = 1000 }) {
    Object.assign(this, { root, own: own || root, save, publish, speak, remember, timeout });
    this.items = new Map();
    const dirs = new Map(); // the ones that came with the program, then the person's own (an update leaves those alone); one of the same name wins
    for (const box of new Set([root, own || root])) {
      try { for (const d of fs.readdirSync(box, { withFileTypes: true })) if (d.isDirectory()) dirs.set(d.name, path.join(box, d.name)); }
      catch (e) { if (e.code !== 'ENOENT') this.error = 'プラグインのフォルダーを読めませんでした。'; }
    }
    for (const [id, dir] of dirs) {
      try {
        const info = manifest(dir, id), old = state?.[id];
        const same = old?.revision === info.revision;
        const values = Object.fromEntries(info.fields.map(f => [f.name, same && valid(f.type, old.values?.[f.name]) ? old.values[f.name] : f.value]));
        const item = { info, dir, values, on: false, failures: 0, reason: old && !same ? '中身が変わりました。確かめてから、もう一度使ってください。' : same && old.failed ? '三回失敗したので、止めました。' : '' };
        item.memory = same ? old.memory : undefined;
        this.items.set(id, item);
        if (same && old.on === true) this.enable(item);
      } catch (e) {
        this.items.set(id, { info: { id, invalid: true }, reason: e.constructor === Error && !e.code ? e.message : 'manifest.json と index.cjs を確かめてください。' });
      }
    }
    this.index();
    this.clock = setInterval(() => this.minute(), 60000);
    this.clock.unref();
  }
  report() {
    this.publish({ t: 'plugins', error: this.error, list: Array.from(this.items.values(), ({ info, on, values, reason, ready, details }) =>
      ({ ...info, on, details, values: info.fields && Object.fromEntries(info.fields.map(f =>
        [f.name, f.type === 'password' ? !!values[f.name] : values[f.name]])), reason, ready, access: info.permissions?.map(p => grants[p]) })) });
  }
  index() {
    this.phrases = new Map();
    this.actions = new Map();
    this.menu = '';
    for (const { info, on } of this.items.values()) if (on) {
      for (const { action, phrase, ai } of info.actions) {
        const name = info.id + '.' + action, order = { do: 'plugin', id: info.id, action };
        if (phrase) this.phrases.set(core(phrase), order);
        if (ai) {
          this.actions.set(name, order);
          this.menu += `\nする|plugin|${name}（${ai}）`;
        }
      }
    }
  }
  changed() {
    this.index();
    const state = {};
    for (const { info, on, values, memory, failures } of this.items.values()) if (!info.invalid)
      state[info.id] = { revision: info.revision, on, values, memory, failed: failures >= 3 };
    try { this.save(state); this.error = ''; } catch { this.error = '保存できませんでした。'; }
    this.report();
  }
  change({ id, revision, on, values }) {
    const p = this.items.get(id);
    if (!p || p.info.invalid || p.info.revision !== revision) return this.report();
    if (values && p.info.fields.every(f => valid(f.type, values[f.name]))) {
      const privateFields = p.info.fields.filter(f => f.type === 'password');
      const replace = privateFields.some(f => values[f.name]);
      if (replace && !privateFields.every(f => values[f.name])) return this.report();
      p.values = Object.fromEntries(p.info.fields.map(f => [f.name, f.type === 'password' && !replace && !values.clear ? p.values[f.name] : values[f.name]]));
      if (replace || values.clear) p.memory = undefined;
      if (p.on && p.info.permissions.includes('words')) { this.stop(p); this.start(p); }
    } else if (on === true && !p.on) this.enable(p);
    else if (on === false) { p.on = false; p.reason = ''; this.stop(p); }
    this.changed();
  }
  enable(p) {
    const active = [...this.items.values()].filter(x => x.on);
    if (active.length >= 4) return p.reason = '同時に使えるのは四つまでです。';
    const orders = [...active, p].flatMap(x => x.info.actions);
    if (orders.filter(x => x.ai).length > 8) return p.reason = 'AIが使える作業は、全部で八つまでです。';
    const phrases = orders.filter(x => x.phrase).map(x => core(x.phrase));
    if (new Set(phrases).size !== phrases.length) return p.reason = '同じ言い方が、もうあります。';
    p.on = true;
    p.failures = 0;
    p.reason = '';
    this.start(p);
  }
  start(p) {
    const env = {};
    for (const k of ['SystemRoot', 'TEMP', 'TMP', 'PATH', 'HOME', 'USERPROFILE', 'ELECTRON_RUN_AS_NODE']) if (process.env[k]) env[k] = process.env[k];
    try {
      const child = p.child = fork(path.join(__dirname, 'plugin-worker.cjs'), [p.info.hash], {
        cwd: p.dir, windowsHide: true, env,
        execArgv: ['--max-old-space-size=48'], stdio: ['ignore', 'ignore', 'ignore', 'ipc']
      });
      const fail = () => { if (p.child === child) this.fail(p); };
      child.on('exit', fail).on('disconnect', fail).on('error', fail);
      p.timer = setTimeout(fail, 3000);
      child.on('message', msg => {
        if (p.child !== child) return;
        if (!p.ready && msg?.ready === true) {
          clearTimeout(p.timer);
          p.ready = true;
          p.reason = '';
          p.ping = setInterval(() => { if (!p.pending) this.send(p, null); }, 5000);
          if (p.info.permissions.includes('words')) child.send({ start: true, settings: p.values, memory: p.memory });
          this.report();
          return;
        }
        if (msg?.words && p.info.permissions.includes('words')) {
          const words = a => Array.isArray(a) ? a.slice(0, 4096).filter(x => clean(x, 80)) : [];
          const { nouns, endings, starts, answers } = msg.words;
          p.words = { nouns: words(nouns), endings: words(endings), starts: words(starts),
            answers: new Set(words(answers)), until: Date.now() + 30000 };
          const details = words(msg.words.details).slice(0, 200);
          if (JSON.stringify(details) !== JSON.stringify(p.details)) { p.details = details; this.report(); }
          return;
        }
        if (!p.pending || msg?.id !== p.pending.id) return fail();
        const { done } = p.pending;
        p.pending = null;
        clearTimeout(p.timer);
        if (p.info.permissions.includes('words') && clean(msg.memory, 8192)) { p.memory = msg.memory; this.changed(); }
        if (done && Number.isSafeInteger(msg.undo)) this.remember?.(async () => {
          if (child !== p.child) return false;
          return new Promise(resolve => this.send(p, { type: 'undo', handle: msg.undo }, line => resolve(line === 'ok')));
        });
        if (done) done(p.info.permissions.includes('speak') && clean(msg.say, 100) ? msg.say.trim() : '');
      });
    } catch { this.fail(p); }
  }
  stop(p) {
    clearTimeout(p.timer);
    clearInterval(p.ping);
    const child = p.child;
    p.ready = false;
    const done = p.pending?.done;
    p.child = p.pending = p.words = p.details = null;
    child?.kill();
    done?.(null);
  }
  fail(p) {
    this.stop(p);
    if (++p.failures >= 3) {
      p.on = false;
      p.reason = '三回失敗したので、止めました。';
      this.changed();
    } else {
      p.reason = '失敗したので、始め直しています。';
      p.timer = setTimeout(() => this.start(p), 500 * p.failures);
      this.report();
    }
  }
  send(p, event, done) {
    if (!p?.ready || p.pending) return done?.(null);
    const id = p.serial = (p.serial || 0) + 1;
    p.pending = { id, done };
    const fail = () => { if (p.pending?.id === id) this.fail(p); };
    p.timer = setTimeout(fail, this.timeout);
    try { p.child.send({ id, event: event && { ...event, settings: p.values } }, e => { if (e) fail(); }); }
    catch { fail(); }
  }
  minute() {
    for (const p of this.items.values()) if (p.ready && p.info.permissions.includes('minute'))
      this.send(p, { type: 'minute' }, line => { if (line) this.speak(line); });
  }
  find(text) {
    const exact = this.phrases.size && this.phrases.get(core(text));
    if (exact) return exact;
    if (text.length > 100) return;
    for (const p of this.items.values()) if (p.words) {
      const { nouns, endings, starts, answers, until } = p.words;
      const s = text.normalize('NFKC').toLowerCase().replace(/[、。,.!?！？\s…]/g, '')
        .replace(/(?:ください|くれる|お願い(?:します)?|ね|よ|please)+$/, '');
      if ((Date.now() < until && answers.has(s)) ||
          ((endings.some(x => s.endsWith(x)) || starts.some(x => s.startsWith(x))) && nouns.some(x => s.includes(x))))
        return { do: 'plugin', id: p.info.id, action: 'words', arg: text };
    }
  }
  run(order, done) {
    this.send(this.items.get(order.id), { type: 'instant', action: order.action, arg: order.arg }, done);
  }
  ai(line, done) {
    const [, name, arg = '', ...extra] = line.split(/[|｜]/).map(s => s.trim());
    const order = this.actions.get(name);
    if (!order || extra.length || (arg && !clean(arg, 100))) return;
    const p = this.items.get(order.id), child = p.child;
    this.send(p, { type: 'ai', action: order.action, arg }, say => {
      if (say) done(say, () => p.child === child);
    });
  }
  close() {
    clearInterval(this.clock);
    for (const p of this.items.values()) this.stop(p);
  }
}
module.exports = { Plugins };
