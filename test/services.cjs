'use strict';
// Every kind of AI, speech and voice service, played by one small server: no keys, no cost. node test/services.cjs
const http = require('http'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  assert = require('assert');
process.env.KAIWA_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-'));
for (const k of ['KAIWA_CLAUDE', 'GROQ_API_KEY', 'OPENAI_API_KEY', 'OPENROUTER_API_KEY', 'ANTHROPIC_API_KEY']) delete process.env[k];
const seen = [],
  fake = { status: 200, strict: false, slow: 0, text: 'happy|いいね。それで、どうなったの？' };
const server = http.createServer(async (q, s) => {
  const b = [];
  for await (const d of q) b.push(d);
  const raw = Buffer.concat(b),
    body = /json/.test(q.headers['content-type'] || '') ? JSON.parse(raw) : raw,
    say = (o) => s.write(`${o.type ? `event: ${o.type}\n` : ''}data: ${JSON.stringify(o)}\n\n`);
  seen.push({ path: q.url, body, headers: q.headers });
  if (fake.status !== 200) return s.writeHead(fake.status).end('{}');
  if (q.url.endsWith('/models')) return s.end(JSON.stringify({ data: [{ id: 'b' }, { id: 'models/a' }] }));
  if (q.url.endsWith('/transcriptions')) return s.end(JSON.stringify({ text: '昨日は寒かったね。', language: 'ja' }));
  if (q.url.endsWith('/speech')) return s.end(Buffer.from('RIFFsound'));
  if (fake.strict && body.reasoning_effort && body.reasoning_effort !== 'low')
    return s.writeHead(400).end('{"error":{"message":"reasoning_effort"}}');
  if (fake.slow) await new Promise((r) => setTimeout(r, fake.slow));
  s.writeHead(200, { 'content-type': 'text/event-stream' });
  const bits = fake.text.match(/[\s\S]{1,5}/g);
  if (q.url.endsWith('/v1/messages')) {
    say({
      type: 'message_start',
      message: {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: body.model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 10, cache_read_input_tokens: 90, output_tokens: 1 },
      },
    });
    say({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
    for (const x of bits) say({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: x } });
    say({ type: 'content_block_stop', index: 0 });
    say({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 12 } });
    say({ type: 'message_stop' });
  } else {
    for (const x of bits) {
      say({ choices: [{ delta: { content: x } }] });
      if (fake.slow) await new Promise((r) => setTimeout(r, 60));
    }
    say({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 12, prompt_tokens_details: { cached_tokens: 80 } } });
    s.write('data: [DONE]\n\n');
  }
  s.end();
});
const text = (t) => [{ type: 'text', text: t }],
  photo = { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } };
let ok = 0,
  bad = 0;
const test = async (name, f) => {
  try {
    await f();
    ok++;
    if (process.env.V) console.log('ok  ', name);
  } catch (e) {
    bad++;
    console.log('FAIL', name, e.message.slice(0, 400));
  }
  Object.assign(fake, { status: 200, strict: false, slow: 0, text: 'happy|いいね。それで、どうなったの？' });
};
server.listen(0, '127.0.0.1', async () => {
  const U = `http://127.0.0.1:${server.address().port}`,
    S = require('../src/services.cjs'),
    B = require('../src/brain.cjs'),
    E = require('../src/ears.cjs'),
    V = require('../src/voice.cjs');
  await test('nothing set up yet', () => {
    assert.equal(S.missing(), 'key');
    assert.equal(B.ready(), false);
  });
  S.set('brain', { id: 'custom', url: U + '/v1', model: 'big', small: 'little', key: 'secret-1' });
  await test('answers stream, history grows, usage is counted', async () => {
    const parts = [],
      L = B.line('SYS', 'sonnet'),
      r = await L.send(text('こんにちは'), (t) => parts.push(t));
    assert.ok(r.ok);
    assert.ok(parts.length > 2);
    assert.equal(B.parse(r.text, true).look, 'happy');
    assert.equal(r.total, 112);
    await L.send([photo, ...text('これ見て')]);
    const m = seen.at(-1).body;
    assert.equal(m.model, 'big');
    assert.deepEqual(
      m.messages.map((x) => x.role),
      ['system', 'user', 'assistant', 'user'],
    );
    assert.match(m.messages[3].content[0].image_url.url, /^data:image\/jpeg;base64,AAAA/);
    assert.equal(seen.at(-1).headers.authorization, 'Bearer secret-1');
  });
  await test('the small model does the quiet jobs', async () => {
    await B.line('SYS', 'haiku').send(text('x'));
    assert.equal(seen.at(-1).body.model, 'little');
  });
  await test('a model that refuses a setting is asked again without it, once', async () => {
    S.set('brain', { model: 'picky' });
    fake.strict = true;
    const n = seen.length,
      L = B.line('SYS', 'sonnet');
    assert.ok((await L.send(text('x'))).ok);
    assert.equal(seen.length - n, 3);
    await L.send(text('y'));
    assert.equal(seen.length - n, 4);
  });
  await test('cutting in stops the answer and keeps what was said', async () => {
    fake.slow = 80;
    const L = B.line('SYS', 'sonnet'),
      who = {};
    let cut = false;
    const r = await L.send(
      text('長い話して'),
      (t) => {
        if (!cut && t.length > 6) {
          cut = true;
          L.cancel();
        }
      },
      who,
    );
    assert.equal(r.why, 'cut');
    assert.equal(L.dead, false);
    fake.slow = 0;
    assert.ok((await L.send(text('ごめん、続けて'))).ok);
    assert.equal(seen.at(-1).body.messages[2].role, 'assistant');
  });
  await test('cut before the first word: both messages go out together', async () => {
    fake.slow = 200;
    const L = B.line('SYS', 'sonnet'),
      p = L.send(text('きのう'));
    setTimeout(() => L.cancel(), 50);
    assert.equal((await p).why, 'cut');
    fake.slow = 0;
    await L.send(text('きのう京都に行った'));
    const m = seen.at(-1).body.messages;
    assert.equal(m.length, 2);
    assert.match(m[1].content, /京都/);
  });
  await test('errors have a reason', async () => {
    for (const [code, why] of [
      [401, 'auth'],
      [429, 'limit'],
      [404, 'model'],
      [500, 'fail'],
    ]) {
      fake.status = code;
      const L = B.line('SYS', 'sonnet');
      assert.equal((await L.send(text('x'))).why, why);
      assert.ok(L.dead);
    }
    S.set('brain', { url: 'http://127.0.0.1:9' });
    assert.equal((await B.line('SYS', 'sonnet').send(text('x'))).why, 'net');
  });
  await test('thinking written into the answer is left out', async () => {
    S.set('brain', { url: U + '/v1' });
    fake.text = '<think>hmm\nhmm</think>\n\nsad|そっか。';
    assert.equal((await B.line('S', 'sonnet').send(text('x'))).text, 'sad|そっか。');
  });
  await test('Anthropic', async () => {
    process.env.ANTHROPIC_BASE_URL = U;
    S.set('brain', { id: 'anthropic', key: 'secret-2' });
    assert.equal(S.missing(), null);
    const L = B.line('SYS', 'sonnet'),
      r = await L.send(text('x'));
    assert.equal(r.text, fake.text);
    assert.equal(r.total, 112);
    const { body, headers } = seen.at(-1);
    assert.equal(body.output_config.effort, 'low');
    assert.match(headers['x-api-key'] || headers.authorization, /secret-2/);
  });
  await test('Claude through OpenRouter is told what to keep', async () => {
    const real = globalThis.fetch;
    let sent;
    globalThis.fetch = (u, o) => {
      sent = [u, JSON.parse(o.body)];
      return real(U + '/v1/chat/completions', o);
    };
    S.set('brain', { id: 'openrouter', key: 'secret-3' });
    const r = await B.line('SYS', 'sonnet').send(text('x'));
    globalThis.fetch = real;
    assert.ok(r.ok);
    assert.match(sent[0], /^https:\/\/openrouter\.ai/);
    assert.ok(sent[1].messages[0].content[0].cache_control && sent[1].messages[1].content[0].cache_control);
    S.set('brain', { id: 'anthropic' });
  });
  await test('web search only where it exists', () => {
    assert.ok(B.canSearch());
    S.set('brain', { id: 'custom' });
    assert.ok(!B.canSearch());
  });
  await test('models are listed', async () => assert.deepEqual(await S.models(), ['a', 'b']));
  await test('keys never reach the page', () => {
    const v = JSON.stringify(S.view());
    assert.ok(!/secret/.test(v));
    assert.ok(S.view().brain.hasKey);
  });
  await test('Claude Code is offered only where it is installed or in use', () => {
    const D = process.env.KAIWA_DATA,
      offered = () => S.view().brain.list.some(([id]) => id === 'claude'),
      own = Object.fromEntries(['PATH', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA'].map((k) => [k, process.env[k]])),
      exe = path.join(D, process.platform === 'win32' ? 'claude.exe' : 'claude');
    for (const k in own) process.env[k] = D;
    try {
      assert.ok(!offered());
      S.set('brain', { id: 'claude' });
      assert.ok(offered());
      S.set('brain', { id: 'custom' });
      fs.writeFileSync(exe, '');
      assert.ok(offered());
    } finally {
      for (const k in own) own[k] === undefined ? delete process.env[k] : (process.env[k] = own[k]);
    }
  });
  await test('bad addresses are refused', () => {
    S.set('ears', { id: 'custom', url: 'file:///etc' });
    assert.equal(S.of('ears').url, '');
  });
  await test('online ears alone', async () => {
    S.set('ears', { id: 'custom', url: U + '/v1', only: true });
    const r = await E.hear(new Float32Array(16000));
    assert.equal(r.text, '昨日は寒かったね。');
    assert.equal(r.via, 'cloud');
    fake.status = 500;
    assert.ok((await E.hear(new Float32Array(16000))).failed);
  });
  await test('voice from a service', async () => {
    S.set('voice', { id: 'custom', url: U + '/v1', voice: 'nova' });
    assert.ok(await V.warm(null));
    assert.equal(V.kind(), 'api');
    assert.equal(String(await V.say('はい。')), 'RIFFsound');
    assert.equal(seen.at(-1).body.voice, 'nova');
  });
  await test('browser voice', async () => {
    S.set('voice', { id: 'browser' });
    await V.warm(null);
    assert.equal(V.kind(), 'browser');
    assert.equal((await V.say('はい。')).length, 0);
  });
  console.log(`${ok} ok, ${bad} failed`);
  server.close();
  server.closeAllConnections();
  fs.rmSync(process.env.KAIWA_DATA, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
});
