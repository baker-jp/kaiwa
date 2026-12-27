'use strict';
const path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const { fork, spawn } = require('node:child_process');
const { models, offer, runtimeName, modelName } = require('./install.cjs');

function launch(dir, id) {
  const python = path.join(dir, runtimeName, 'python.exe');
  const args = ['-I', '-B', '-u', '-X', 'utf8', path.join(__dirname, 'worker.py'), path.join(dir, modelName(id))];
  const child = spawn(python, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  try { if (child.pid) os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* optional */ }
  return child;
}

// translate.cjs serializes requests. A late reply from a discarded process
// must never satisfy the next request.
class Worker {
  constructor(start, { idle = 180000, cold = 12000, warm = 4000 } = {}) {
    Object.assign(this, { start, idle, cold, warm });
  }
  stop() {
    clearTimeout(this.unload);
    clearTimeout(this.timeout);
    const p = this.child;
    this.child = null;
    this.pending?.(null);
    this.pending = null;
    try { p?.kill(); } catch { /* already stopped */ }
  }
  request(message) {
    if (this.pending) return Promise.resolve(null);
    clearTimeout(this.unload);
    const cold = !this.child;
    if (cold) {
      const p = this.child = this.start();
      const fail = () => { if (p === this.child) this.stop(); };
      p.on('error', fail).on('exit', fail);
      p.stdin.on('error', fail);
      let buf = '';
      p.stdout.setEncoding('utf8');
      p.stdout.on('error', fail).on('data', chunk => {
        if (p !== this.child) return;
        buf += chunk;
        if (buf.length > 32768 || !this.pending) return fail();
        if (!buf.includes('\n')) return;
        let answer;
        try { answer = JSON.parse(buf); } catch { return fail(); }
        if (!answer || answer.error) return fail();
        buf = '';
        clearTimeout(this.timeout);
        this.pending(answer);
        this.pending = null;
        this.unload = setTimeout(fail, this.idle);
        this.unload.unref();
      });
    }
    return new Promise(resolve => {
      this.pending = resolve;
      this.timeout = setTimeout(() => this.stop(), cold ? this.cold : this.warm);
      try { this.child.stdin.write(JSON.stringify(message) + '\n'); } catch { this.stop(); }
    });
  }
}
function valid(en, ja) {
  return typeof en === 'string' && en.length <= 2400 && /[a-z]/i.test(en) && en.trim() !== ja &&
    !/[ぁ-んァ-ヶ一-龯�]|<unk>|<\/s>|(.{3,32})\1{4}/i.test(en);
}
class Local {
  constructor(data, notify, start = launch) {
    this.dir = path.resolve(data, 'local-translation');
    this.pref = path.resolve(data, 'translation.json');
    this.notify = notify;
    this.active = 'off';
    this.worker = new Worker(() => start(this.dir, this.active));
    try {
      const { id } = JSON.parse(fs.readFileSync(this.pref, 'utf8'));
      if (offer(this.dir, id)?.installed) this.active = id;
      else if (id !== 'off') this.error = 'ファイルが見つかりません。いつものAIで訳します。';
    } catch { /* off until enabled */ }
  }
  status() {
    return { t: 'localTranslation', active: this.active, error: this.error, loading: this.job?.id,
      percent: this.job?.percent, choices: Object.keys(models).map(id => offer(this.dir, id)) };
  }
  show() { this.notify(this.status()); }
  select(id) {
    if (id !== 'off' && !offer(this.dir, id)?.installed) return;
    try {
      fs.writeFileSync(this.pref + '.tmp', JSON.stringify({ id }));
      fs.renameSync(this.pref + '.tmp', this.pref);
    } catch { this.error = '保存できませんでした。'; return; }
    this.worker.stop();
    this.active = id;
    this.retry = 0;
    this.error = '';
  }
  async translate(ja) {
    if (this.active === 'off' || Date.now() < this.retry) return null;
    const id = this.active;
    let answer;
    try { answer = await this.worker.request({ ja }); } catch { this.worker.stop(); }
    if (id !== this.active) return null;
    if (!valid(answer?.en, ja)) {
      if (!answer) this.retry = Date.now() + 30000;
      this.error = 'うまく訳せなかったので、いつものAIに聞きます。';
      this.show();
      return null;
    }
    if (this.error) { this.error = ''; this.show(); }
    return { en: answer.en.trim(), words: [] };
  }
  cancel() {
    if (!this.job) return;
    this.job.cancelled = true;
    if (this.job.p.connected) this.job.p.send({ cancel: true }, () => {});
  }
  stop() { this.worker.stop(); this.cancel(); }
  handle({ action, id, consent }) {
    if (this.job) {
      if (action === 'cancel') this.cancel();
    } else if (action === 'select') this.select(id);
    else if (action === 'install') {
      const plan = offer(this.dir, id);
      if (!plan || plan.installed || plan.consent !== consent) return this.show();
      this.error = '';
      try {
        const p = fork(path.join(__dirname, 'install.cjs'), [this.dir, id, consent],
          { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'], execArgv: [] });
        const job = this.job = { id, p, percent: 0 };
        p.on('message', m => { if (this.job === job) { job.percent = m.percent; this.show(); } });
        const finish = code => {
          if (this.job !== job) return;
          this.job = null;
          if (!job.cancelled) {
            if (code === 0 && offer(this.dir, id).installed) this.select(id);
            else this.error = 'ダウンロードできませんでした。もう一度試してください。';
          }
          this.show();
        };
        p.on('error', () => finish(1)).on('exit', finish);
      } catch { this.error = '始められませんでした。'; }
    }
    this.show();
  }
}
module.exports = { Local, Worker, launch, valid };
