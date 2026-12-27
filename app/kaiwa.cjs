'use strict';
// Kaiwa from a terminal, for people and for their AI: kaiwa help. Every answer is JSON. It talks to the running program and starts it when needed.
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const HOME = process.env.KAIWA_HOME || path.join(process.env.LOCALAPPDATA || os.homedir(), 'Kaiwa'), PORT = +process.env.KAIWA_PORT || 47300, URL_ = `http://127.0.0.1:${PORT}`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const [cmd = 'help', ...rest] = process.argv.slice(2), args = rest.filter((x) => !x.startsWith('--')), opt = (k) => { const i = rest.indexOf('--' + k); return i < 0 ? null : rest[i + 1]?.startsWith('--') || rest[i + 1] == null ? true : rest[i + 1]; };
const out = (o) => console.log(JSON.stringify(o, null, 1)), fail = (error, more = {}) => { out({ ok: false, error, ...more }); process.exit(1); };
const ask = async (p, body, ms = 120e3) => { const r = await fetch(URL_ + p, body === undefined ? { signal: AbortSignal.timeout(ms) } : { method: 'POST', headers: { 'content-type': 'application/json', origin: URL_ }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) }); if (!r.ok) throw Error('the program answered ' + r.status); return r.json(); };
const api = (route, body = {}, ms) => ask('/setupapi/' + route, body, ms), up = () => ask('/setupapi/state', undefined, 2500).then(() => true, () => false);
async function start() {
  if (await up()) return; const exe = [path.join(__dirname, '../../Kaiwa.exe'), path.join(__dirname, 'node_modules/electron/dist/electron.exe')].find(fs.existsSync); if (!exe) fail('Kaiwa.exe was not found next to this program');
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; spawn(exe, /electron\.exe$/.test(exe) ? [__dirname] : [], { detached: true, stdio: 'ignore', env }).unref(); for (let i = 0; i < 80; i++) { await wait(500); if (await up()) return; } fail('Kaiwa did not start', { log: path.join(HOME, 'log.txt') });
}
const hidden = (q) => new Promise((ok) => { // a key is typed or pasted without being shown, and goes only into the program
  if (!process.stdin.isTTY) fail('A key can only be typed by the person: in the app (Settings, AI), or by running this command in their own terminal window.'); process.stderr.write(q); process.stdin.setRawMode(true).setEncoding('utf8').resume(); let s = '';
  process.stdin.on('data', (d) => { for (const c of d) { if (c === '\r' || c === '\n') { process.stdin.setRawMode(false).pause(); process.stderr.write('\n'); return ok(s.trim()); } if (c === '\u0003') process.exit(1); if (c === '\b' || c === '\u007f') s = s.slice(0, -1); else s += c; } }); });
const read = (f) => { if (!f || !fs.existsSync(f)) fail('no such file: ' + f); return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); };
const HELP = `kaiwa status                      what is there: computer, downloads, AI, voices, looks, settings
kaiwa say "what you are doing"    shown in the app while you set things up
kaiwa get ears voice more deep    download parts (ears is needed). They go on in the background
kaiwa get mao --live2d-accepted   the character; only after the person has accepted both terms in "status"
kaiwa wait                        until the downloads are done (up to 9 minutes; run it again for longer)
kaiwa claude install | login      opens a window where the person installs Claude Code or signs in
kaiwa ai claude                   think with Claude Code
kaiwa ai ollama --model NAME [--small NAME]      also: studio, openai, anthropic, gemini, openrouter, groq, deepseek, custom --url URL
kaiwa ai openai --model NAME --key               asks for the key, hidden. Only in the person's own terminal
kaiwa test                        one very short question to the AI
kaiwa hear                        she says one sentence out loud
kaiwa set theme=nord speed=1.05   ui recast level theme voice avatar speed patience trends hands sight wake vq
kaiwa character                   the character as it is
kaiwa character brief picks.json  the task text for inventing one. picks.json: {"like":[{"name":"","from":"","why":""}],"dislike":[],"yes":"","no":"","basics":{"name":"","sex":"woman|man|any"}}
kaiwa character use answer.txt    checks what was written after the brief and takes it over
kaiwa open                        the window to the front
kaiwa done                        ends the first setup`;
(async () => {
  if (cmd === 'help' || cmd === '--help') return console.log(HELP); await start();
  if (cmd === 'status') return out(await api('all'));
  if (cmd === 'say') { await api('aid', { text: args.join(' ') }); return out({ ok: true }); }
  if (cmd === 'get') { const r = await api('get', { ids: args, live2d: !!opt('live2d-accepted') }); return r.error ? fail('Show the person both terms first. When they accept, add --live2d-accepted', { terms: r.terms }) : out(r); }
  if (cmd === 'wait') { for (let i = 0; i < 540; i++) { const p = await api('parts'); if (!p.on) return out({ ok: !p.why, why: p.why, have: p.parts.filter((x) => x.have).map((x) => x.id) }); await wait(1000); } const p = await api('parts'); return out({ ok: false, still: p.now, percent: Math.round(p.got / p.all * 100) }); }
  if (cmd === 'claude') { const r = await api('claude', { do: args[0] }); return r.ok ? out({ ok: true, next: 'A window is open on the screen. The person finishes it there. Then run: kaiwa test' }) : fail(args[0] === 'login' ? 'Claude Code is not installed yet: kaiwa claude install' : 'use: kaiwa claude install | login'); }
  if (cmd === 'ai') { const id = args[0], v = { action: 'save', id }; for (const k of ['model', 'small', 'url']) if (typeof opt(k) === 'string') v[k] = opt(k); if (opt('key')) v.key = await hidden('Key for ' + id + ' (not shown): '); const r = await ask('/brain-service', v), now = r.view || await ask('/brain-service'); return now.id === id ? out({ ok: true, ai: id, model: v.model }) : fail(r.message || 'not changed', { known: now.list.map((x) => x.id) }); }
  if (cmd === 'test') { const r = await api('check'); return r.ok ? out({ ok: true }) : fail({ none: 'Claude Code is not installed: kaiwa claude install', auth: 'not signed in, or the key was refused: kaiwa claude login', limit: 'the usage limit is reached, or there is no credit', net: 'no answer from the service', model: 'the service does not know this model name', signin: 'not signed in to ChatGPT, or plan usage is not allowed: the person signs in under AI & usage in the settings', storage: 'the saved ChatGPT sign-in cannot be opened: the person signs in again under AI & usage in the settings', planLimit: 'the ChatGPT plan limit is reached: the person presses Use it again under AI & usage in the settings when they can go on', ineligible: 'this account cannot share its ChatGPT plan: choose another AI' }[r.why] || 'the AI did not answer'); }
  if (cmd === 'hear') { await api('hear'); return out({ ok: true }); }
  if (cmd === 'set') { const set = {}; for (const x of args) { const i = x.indexOf('='), v = x.slice(i + 1); if (i > 0) set[x.slice(0, i)] = v === 'true' ? true : v === 'false' ? false : v !== '' && !isNaN(v) ? +v : v; } const r = await api('set', { set }); return out({ ok: !r.refused.length, ...r }); }
  if (cmd === 'character') {
    if (!args.length) return out(await api('who')); const picks = args[0] === 'brief' ? args[1] : opt('picks'), input = typeof picks === 'string' ? JSON.parse(read(picks)) : {};
    if (args[0] === 'brief') return console.log((await api('package', { input })).text);
    if (args[0] === 'use') { const r = await api('read', { text: read(args[1]), input }); if (!r.ok) fail('not complete yet', { missing: r.missing, problems: r.problems.map((p) => p.tell || p.say).filter(Boolean), ask: r.ask || undefined }); const s = await api('save', { card: r.card }); return s.ok ? out({ ok: true, name: r.card.name }) : fail(s.say); }
  }
  if (cmd === 'open') { const exe = path.join(__dirname, '../../Kaiwa.exe'); if (fs.existsSync(exe)) spawn(exe, [], { detached: true, stdio: 'ignore' }).unref(); return out({ ok: true }); }
  if (cmd === 'done') { await api('done'); return out({ ok: true }); }
  fail('unknown command. Try: kaiwa help');
})().catch((e) => fail(e.message));
