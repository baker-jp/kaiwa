'use strict';
// Kaiwa as an installed program: it starts the part that thinks and talks (server.cjs, in a plain Node of its own) and opens the window (shell/main.cjs).
const { app, dialog } = require('electron'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const HOME = process.env.KAIWA_HOME ||= path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'Kaiwa'), PORT = +(process.env.KAIWA_PORT ||= '47300'), LOG = path.join(HOME, 'log.txt');
process.env.KAIWA_SHELL = '1'; process.env.KAIWA_SHELL_DATA ||= path.join(HOME, 'window'); fs.mkdirSync(HOME, { recursive: true });
const node = path.join(process.resourcesPath || '', 'node.exe'), alive = async () => { try { return (await fetch(`http://127.0.0.1:${PORT}/setupapi/state`, { signal: AbortSignal.timeout(2500) })).ok; } catch { return false; } };
function serve() {
  try { if (fs.statSync(LOG).size > 1e6) fs.renameSync(LOG, LOG + '.old'); } catch { /* none yet */ }
  const own = fs.existsSync(node), out = fs.openSync(LOG, 'a'), p = spawn(own ? node : process.execPath, [path.join(__dirname, 'server.cjs')], { cwd: HOME, detached: true, windowsHide: true, stdio: ['ignore', out, out], env: { ...process.env, ...(own ? {} : { ELECTRON_RUN_AS_NODE: '1' }) } });
  p.on('error', (e) => fs.appendFileSync(LOG, String(e) + '\n')); p.unref(); fs.closeSync(out);
}
require('./shell/main.cjs');
if (app.hasSingleInstanceLock()) (async () => {
  if (!await alive()) serve(); let gone = 0;
  for (let i = 0; !await alive(); i++) { if (i === 60) { dialog.showErrorBox('Kaiwa', `Kaiwa could not start. What went wrong is written in ${LOG}`); return app.quit(); } await new Promise((r) => setTimeout(r, 300)); }
  setInterval(async () => { if (await alive()) gone = 0; else if (++gone === 4) { gone = 0; serve(); } }, 5000).unref(); // it fell over: up again
})();
