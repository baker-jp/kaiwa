'use strict';
const fs = require('node:fs'), path = require('node:path'), { randomUUID } = require('node:crypto');
const reserved = /^faces-[a-f0-9-]{36}$/i;
function read(dir, folder) {
  if (!reserved.test(folder)) return;
  const p = path.join(dir, folder);
  try {
    const { card, expressions } = JSON.parse(fs.readFileSync(path.join(p, 'faces.json'), 'utf8'));
    if (typeof card.name === 'string' && Array.isArray(expressions) && expressions.includes('neutral') &&
        expressions.every(x => /^[a-z]+$/.test(x) && fs.existsSync(path.join(p, x + '.png')))) {
      return { id: folder + '/faces.json', name: card.name, expressions, own: true, card };
    }
  } catch { /* incomplete import */ }
}
async function store(dir, card, files) {
  const folder = 'faces-' + randomUUID(), dest = path.resolve(dir, folder);
  await fs.promises.mkdir(dir, { recursive: true });
  const tmp = await fs.promises.mkdtemp(path.join(dir, '.pack-'));
  try {
    for (const [name, buf] of Object.entries(files)) {
      if (!/^[a-z]+$/.test(name)) throw Error();
      await fs.promises.writeFile(path.join(tmp, name + '.png'), buf);
    }
    await fs.promises.writeFile(path.join(tmp, 'faces.json'), JSON.stringify({ card, expressions: Object.keys(files) }));
    await fs.promises.rename(tmp, dest);
  } catch (err) {
    if (path.dirname(path.resolve(tmp)) === path.resolve(dir)) await fs.promises.rm(tmp, { recursive: true, force: true });
    throw err;
  }
  return folder + '/faces.json';
}
module.exports = { read, store, reserved };
