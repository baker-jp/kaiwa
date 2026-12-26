'use strict';
// All tests that need no key and cost nothing, side by side. npm test
const { spawn } = require('child_process'),
  path = require('path'),
  { at } = require('./browser.cjs');
const run = (f) =>
  new Promise((r) => {
    let o = '';
    const p = spawn(process.execPath, [path.join(__dirname, f)], { windowsHide: true }),
      t = setTimeout(() => p.kill(), 110e3);
    p.stdout.on('data', (d) => (o += d));
    p.stderr.on('data', (d) => (o += d));
    p.on('close', (c) => {
      clearTimeout(t);
      const ok = c === 0 && !/^errors: \[/m.test(o);
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${f}\n     ${(ok ? o.trim().split('\n').at(-1) : o.trim()).slice(0, ok ? 160 : 3000)}`);
      r(ok);
    });
  });
(async () => {
  const quick = await Promise.all(['wits.cjs', 'flow.cjs', 'cards.cjs', 'services.cjs', 'chatgpt.cjs', 'card.cjs', 'start.cjs'].map(run)),
    long = await Promise.all(['dev.cjs', 'ankivoice.cjs', 'closet.cjs', ...(at ? ['page.cjs'] : [])].map(run));
  if (!at) console.log('skip page.cjs: no browser found (set KAIWA_BROWSER)');
  process.exit([...quick, ...long].every(Boolean) ? 0 : 1);
})();
