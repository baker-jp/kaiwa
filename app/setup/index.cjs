'use strict';
// The first start and "Make your character": what the pages in public/setup/ ask the program. The only thing kept here is one mark, setup.json.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), B = require('../brain.cjs'), Parts = require('./parts.cjs'), Pc = require('./pc.cjs'), Sv = require('../services.cjs'), { planErrors } = require('../brain-settings.cjs'), At = require('../place.cjs'), A = require('./ai.cjs'), P = require('./package.cjs'), R = require('./reader.cjs'), { FIELDS, LOOKS } = require('./fields.cjs');
const GUIDE = path.join(__dirname, '..', 'SETUP-WITH-AI.md'); // only the public program has it
const USED = ['settings.json', 'talk.jsonl', 'log.json', 'memory.json', 'diary.json', 'self.json', 'usage.json']; // any of these: she has been used before, so it never opens by itself
async function body(q) { let n = 0; const c = []; for await (const x of q) { if ((n += x.length) > 4e5) throw Error('big'); c.push(x); } return JSON.parse(Buffer.concat(c)); }
function open(data) { // asked before anything else writes into the folder
  const mark = path.join(data, 'setup.json'), read = () => { try { return JSON.parse(fs.readFileSync(mark, 'utf8')); } catch { return null; } }, write = (o) => { try { fs.writeFileSync(mark, JSON.stringify(o)); } catch { /* it opens again next time */ } };
  if (!fs.existsSync(mark) && !USED.some((f) => fs.existsSync(path.join(data, f)))) write({ done: false });
  const first = () => read()?.done === false;
  async function make(v, s) { // one line of JSON per event: which part is being written, then the finished character
    s.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' }); const say = (o) => s.write(JSON.stringify(o) + '\n'), stop = new AbortController(); s.on('close', () => stop.abort());
    const model = v.model === 'haiku' ? 'haiku' : 'sonnet', input = v.input || {}, text = P.build(input); let last = '';
    const on = (t) => { const tag = [...t.matchAll(/^\[([A-Z]+)\]/gm)].at(-1)?.[1]; if (tag && tag !== last) say({ part: last = tag }); };
    const r = await A.ask(text, model, on, stop.signal); if (!r.ok && !(r.text && r.why === 'net')) { say({ error: r.why || 'fail', say: planErrors[r.why] }); return s.end(); }
    let got = R.read(r.text, input), ms = r.ms, calls = 1;
    if (!got.ok && !got.blocked) { // one more small request for exactly the parts that are missing
      say({ part: 'FIX' }); const tags = got.missing, whole = !tags.length || tags.length > 5;
      const m = await A.ask(whole ? text : `${text}\n\n# Your answer so far\n${P.mend(tags, got.problems.map((p) => p.tell).filter(Boolean), r.text, input.ja)}`, model, null, stop.signal); calls++; ms += m.ms || 0;
      if (m.ok) { const again = R.read(m.text, input, whole ? null : got); if (again.ok || again.problems.length < got.problems.length) got = again; }
    }
    say({ done: got, ms, calls }); s.end();
  }
  /* Claude Code by its own official installer, or its sign-in, in a window the person can see. */
  const CLAUDE = { install: () => ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', "irm https://claude.ai/install.ps1 | iex; Write-Host ''; Read-Host 'Done? Press Enter to close'"], login: () => [B.locateClaude(), 'auth', 'login'] };
  let aid = { at: 0, text: '' }; // what the person's own AI is doing right now, when it sets things up (kaiwa.cjs)
  const all = async (app) => ({ first: first(), aid, parts: Parts.state(), pc: await Pc.look(), free: Pc.free(), ai: { use: Sv.of().id || null, claude: !!B.locateClaude(), ready: !!B.locate(), list: Sv.view().list.map((x) => ({ id: x.id, model: x.model, small: x.small, hasKey: x.hasKey })) }, ...await app.look() });
  /* What an AI may set from outside: how she looks and talks. Nothing that sends, spends or opens the PC. */
  const MAY = { ui: ['ja', 'en'], recast: ['off', 'standard', 'kansai'], level: ['easy', 'normal', 'native'], theme: 0, voice: 0, avatar: 0, speed: [.8, 1.3], patience: [0, 1.5], trends: [true, false], hands: [true, false], sight: [true, false], wake: [true, false], vq: [4, 8, 16] };
  const routes = {
    parts: () => Parts.state(),
    get(v) { const ids = (Array.isArray(v.ids) ? v.ids : []).filter((id) => Object.hasOwn(Parts.PARTS, id)); if (ids.includes('mao') && !Parts.have('mao') && v.live2d !== true) return { error: 'live2d', terms: Parts.PARTS.mao.terms }; return Parts.get(ids); },
    stopget: () => Parts.stop(),
    all: (v, app) => all(app),
    aid(v) { aid = { at: Date.now(), text: String(v.text || '').replace(/\s+/g, ' ').slice(0, 160) }; return {}; },
    claude(v) { const c = Object.hasOwn(CLAUDE, v.do) && CLAUDE[v.do](); if (!c || !c[0]) return { ok: false }; if (process.env.KAIWA_DRY) return { ok: true, dry: c }; spawn('cmd.exe', ['/d', '/c', 'start', '"Claude Code"', ...c], { detached: true, stdio: 'ignore', windowsHide: false }).on('error', () => {}).unref(); return { ok: true }; },
    set(v, app) { const o = {}, no = []; for (const [k, x] of Object.entries(v.set || {})) { const m = Object.hasOwn(MAY, k) ? MAY[k] : null; if (m === 0 ? typeof x === 'string' && x.length < 200 : m && (k === 'speed' || k === 'patience' ? typeof x === 'number' && x >= m[0] && x <= m[1] : m.includes(x))) o[k] = x; else no.push(k); } if (Object.keys(o).length) app.set(o); return { set: Object.keys(o), refused: no, may: no.length ? MAY : undefined }; },
    async check() { const r = await A.ask('Reply with the word OK.', 'haiku', null, null, false, 30e3); return { ok: r.ok, why: r.why }; },
    done() { write({ done: true }); return {}; },
    hear(v, app) { app.hear(); return {}; },
    who: (v, app) => app.who(),
    package: (v) => ({ text: P.build(v.input || {}) }),
    read(v) { const r = R.read(v.text, v.input || {}, v.base); return { ...r, ask: r.missing.length ? P.mend(r.missing, r.problems.map((p) => p.tell).filter(Boolean), '', v.input?.ja) : '' }; },
    async habits(v) { // always the small model: it is only reading. look: nothing was found about them, so it searches the web itself
      const people = (Array.isArray(v.people) ? v.people : []).filter((c) => c?.name && (v.look ? c.from : String(c.page || '').length > 150)).slice(0, 8); if (!people.length || !B.locate()) return { ok: true, habits: [] };
      const r = await A.ask(v.look ? P.look(people, v.ja) : P.boil(people, v.ja), 'haiku', null, null, !!v.look); return { ok: r.ok, ms: r.ms, habits: r.ok ? P.boiled(r.text, people).map((h, i) => ({ id: people[i].id, habits: h })) : [] };
    },
    save(v, app) { // the same walls as for an answer, also after he has edited it
      const card = Object.fromEntries(FIELDS.map((f) => [f.key, String(v.card?.[f.key] ?? '').slice(0, f.max)])), say = R.unsafe(FIELDS.map((f) => card[f.key]).join('\n'));
      if (say || !card.name.trim()) return { ok: false, say: say || '「名前」がありません。' };
      app.apply(card); return { ok: true };
    },
  };
  async function handle(q, send, route, s, app) {
    try {
      if (q.method === 'GET') return route === 'state' ? send(200, JSON.stringify({ first: first(), ai: !!B.locate(), use: Sv.of().id || null, fields: FIELDS, looks: LOOKS, parts: Parts.state(), pc: await Pc.look(), free: Pc.free(), home: At.HOME, guide: fs.existsSync(GUIDE) ? GUIDE : null })) : send(404, '{}');
      if (q.method !== 'POST' || !/^application\/json/.test(q.headers['content-type'] || '')) return send(403, '{}'); // a page of another site cannot send this without asking first, so it cannot spend his plan
      const v = await body(q);
      if (route === 'make') return await make(v, s);
      if (!Object.hasOwn(routes, route)) return send(404, '{}');
      send(200, JSON.stringify(await routes[route](v, app)));
    } catch (e) { console.error(e); if (!s.headersSent) send(400, '{}'); else s.end(); }
  }
  return { handle, first, Parts };
}
module.exports = { open, USED, Parts };
