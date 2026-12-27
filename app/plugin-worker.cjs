'use strict';
// One trusted plugin per process. Only the host owns deadlines and speech.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const file = path.resolve('index.cjs');
process.on('disconnect', () => process.exit());
const send = process.send.bind(process);
if (crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== process.argv[2]) process.exit(2);
const handle = require(file);
if (typeof handle !== 'function') process.exit(3);
process.on('message', async ({ id, event, start, settings, memory }) => {
  try {
    if (start) return await handle.start?.(settings, memory, words => send({ words }));
    const result = event ? await handle(event) : null;
    const say = typeof result === 'string' ? result : result?.say;
    send({ id, say: typeof say === 'string' ? say.slice(0, 100) : '', undo: result?.undo, memory: result?.memory });
  } catch { process.exit(4); }
});
send({ ready: true });
