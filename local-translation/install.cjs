'use strict';
// Only the settings confirmation or the explicit benchmark command starts this child.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const { runtime, models } = require('./catalog.json');
const version = files => createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 16);
const runtimeName = 'cpu-' + version(runtime);
const modelName = id => id + '-' + version(models[id].files);
const bytes = files => files.reduce((n, f) => n + f.bytes, 0);
function ready(dir, name) {
  return fs.existsSync(path.join(dir, name, '.ready'));
}
function offer(dir, id) {
  if (typeof id !== 'string' || !Object.hasOwn(models, id)) return null;
  const { title, repo, revision, author, license, files } = models[id];
  const shared = ready(dir, runtimeName) ? 0 : bytes(runtime);
  const size = ready(dir, modelName(id)) ? 0 : bytes(files);
  return { id, title, repo, revision, author, license, size, shared, installed: !size && !shared,
    consent: [repo, revision, runtimeName, size, shared].join(':') };
}
async function read(file, progress, get = fetch) {
  const response = await get(file.url, { signal: AbortSignal.timeout(180000) });
  if (!response.ok || !response.body || !response.url.startsWith('https://')) throw Error('Download failed');
  // Small Hugging Face files use Git blob IDs. LFS and runtime files use SHA-256.
  const git = file.hash.length === 40;
  const digest = createHash(git ? 'sha1' : 'sha256');
  if (git) digest.update('blob ' + file.bytes + '\0');
  const data = Buffer.allocUnsafe(file.bytes);
  let at = 0;
  for await (const chunk of response.body) {
    if (at + chunk.length > file.bytes) throw Error('Unexpected size');
    data.set(chunk, at);
    digest.update(chunk);
    at += chunk.length;
    progress(chunk.length);
  }
  if (at !== file.bytes || digest.digest('hex') !== file.hash) throw Error('File check failed');
  return data;
}
function extract(dir, data) {
  const { unzipSync } = require('fflate');
  for (const [name, body] of Object.entries(unzipSync(data))) {
    if (name.endsWith('/')) continue;
    const dest = path.resolve(dir, name);
    if (!dest.startsWith(path.resolve(dir) + path.sep) || /[:\\]/.test(name)) throw Error('Unexpected archive path');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, body, { flag: 'wx' });
  }
}
async function install(dir, id, consent, report = () => {}, get = fetch) {
  const plan = offer(dir, id);
  if (!plan || !consent || consent !== plan.consent) throw Error('Confirm the current download first');
  if (plan.installed) return;
  fs.mkdirSync(dir, { recursive: true });
  let n = 0, last = -1;
  const progress = delta => {
    n += delta;
    const percent = Math.floor(100 * n / (plan.size + plan.shared));
    if (percent !== last) report(last = percent);
  };
  async function stage(name, files) {
    const tmp = fs.mkdtempSync(path.join(dir, '.install-'));
    try {
      for (const f of files) {
        const data = await read(f, progress, get);
        if (f.file) fs.writeFileSync(path.join(tmp, f.file), data);
        else extract(tmp, data);
      }
      fs.writeFileSync(path.join(tmp, '.ready'), '');
      fs.renameSync(tmp, path.join(dir, name));
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  if (plan.shared) await stage(runtimeName, runtime);
  if (plan.size) await stage(modelName(id), models[id].files.map(f => ({
    ...f, url: 'https://huggingface.co/' + plan.repo + '/resolve/' + plan.revision + '/' + f.file
  })));
}
if (require.main === module && process.send) {
  const controller = new AbortController();
  process.on('disconnect', () => controller.abort());
  process.on('message', m => { if (m.cancel) controller.abort(); });
  const get = (url, o) => fetch(url, { signal: AbortSignal.any([o.signal, controller.signal]) });
  const [dir, id, consent] = process.argv.slice(2);
  install(dir, id, consent, percent => process.send?.({ percent }), get)
    .catch(() => { process.exitCode = 1; })
    .finally(() => { if (process.connected) process.disconnect(); });
}
module.exports = { offer, install, read, extract, modelName, runtimeName, models, runtime, bytes };
