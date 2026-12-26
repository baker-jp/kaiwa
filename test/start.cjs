'use strict';
// Starting Kaiwa a second time has to notice the first one and end quietly. node test/start.cjs
const { spawnSync } = require('child_process'),
  assert = require('assert'),
  fs = require('fs'),
  net = require('net'),
  os = require('os'),
  path = require('path');
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-start-'));
const first = net.createServer().listen(0, '127.0.0.1', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '../src/server.cjs')], {
    env: { ...process.env, KAIWA_DATA: D, KAIWA_PORT: first.address().port, KAIWA_DRY: '1' },
    encoding: 'utf8',
    timeout: 20e3,
    windowsHide: true,
  });
  fs.rmSync(D, { recursive: true, force: true });
  assert.match(r.stderr, /already running/);
  assert.strictEqual(r.status, 0);
  console.log('second start ok');
  process.exit(0);
});
