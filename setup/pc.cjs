'use strict';
// What this computer has, as far as it matters for her: graphics memory decides which voice and ears fit. Nothing leaves the computer.
const os = require('os'), fs = require('fs'), { execFile } = require('child_process'), at = require('../place.cjs');
const run = (f, a) => new Promise((r) => execFile(f, a, { windowsHide: true, timeout: 6000, encoding: 'utf8' }, (e, out) => r(e ? '' : String(out)))), CLASS = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}';
let was = null;
async function look() { // the memory of the biggest card, in whole gigabytes
  if (was) return was; let card = 0, name = '';
  if (process.platform === 'win32') {
    const out = await run('reg', ['query', CLASS, '/s', '/v', 'HardwareInformation.qwMemorySize']); let key = '', best = '';
    for (const l of out.split(/\r?\n/)) { if (/^HKEY/.test(l)) key = l.trim(); const m = /REG_QWORD\s+0x([0-9a-f]+)/i.exec(l); if (m && parseInt(m[1], 16) > card) { card = parseInt(m[1], 16); best = key; } }
    if (best) name = /DriverDesc\s+REG_SZ\s+(.+)/.exec(await run('reg', ['query', best, '/v', 'DriverDesc']))?.[1].trim() || '';
  }
  return was = { card: Math.round(card / 2 ** 30), name, ram: Math.round(os.totalmem() / 2 ** 30), cores: os.cpus().length, system: `${os.type()} ${os.release()}` };
}
const free = () => { try { const s = fs.statfsSync(fs.existsSync(at.HOME) ? at.HOME : os.homedir()); return s.bavail * s.bsize; } catch { return 0; } };
module.exports = { look, free };
