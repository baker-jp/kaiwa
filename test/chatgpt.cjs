'use strict';
// The whole server with a pretend OpenAI: sign-in, consent, talking on a ChatGPT plan, limits, sign-out. node test/chatgpt.cjs
const assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  fs = require('node:fs'),
  net = require('node:net'),
  os = require('node:os'),
  path = require('node:path'),
  WS = require('ws');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-')),
  FILE = path.join(DATA, 'chatgpt.session'),
  AUTH = 'https://auth.openai.com',
  API = 'https://api.openai.com/v1';
fs.writeFileSync(path.join(DATA, 'services.json'), JSON.stringify({ brain: { id: 'openrouter' }, voice: { id: 'browser' } }));
Object.assign(process.env, { KAIWA_DATA: DATA, KAIWA_KEEP: '1', KAIWA_DRY: '1', KAIWA_TRACE: '1', KAIWA_ANKI: 'http://127.0.0.1:9' });
for (const k of ['KAIWA_CLAUDE', 'OPENROUTER_API_KEY']) process.env[k] = '';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  until = async (what, f) => {
    for (let i = 0; i < 100; i++) {
      const x = await f();
      if (x) return x;
      await wait(50);
    }
    throw Error('never happened: ' + what);
  },
  real = fetch,
  printed = [],
  print = console.log;
console.log = (...a) => printed.push(a.join(' '));

// Every token starts with "secret", so one search finds a leak.
const openai = {
    grant: true,
    nonce: null,
    key: null,
    client: 'app-1',
    life: 3600,
    answer: 'ok',
    fail: null,
    valid: null,
    refresh: 'ok',
    revoke: 200,
  },
  seen = { talks: [], refreshes: 0, revoked: [] };
let n = 0,
  asked;
async function pretend(url, o = {}) {
  url = String(url);
  if (url.startsWith('http://127.0.0.1')) return real(url, o);
  if (url === AUTH + '/.well-known/jwks.json') return Response.json({ keys: [openai.jwk] });
  if (url === AUTH + '/api/accounts/oauth/token') {
    const p = o.body,
      t = { token_type: 'Bearer', expires_in: openai.life, access_token: 'secret-access-' + ++n, refresh_token: 'secret-refresh-' + n };
    assert.equal(p.get('resource'), API);
    assert.equal(p.get('client_id'), openai.client);
    if (p.get('grant_type') === 'refresh_token') {
      seen.refreshes++;
      await wait(50);
      if (openai.refresh !== 'ok') return Response.json({ error: openai.refresh }, { status: openai.refresh === 'busy' ? 503 : 400 });
      openai.life = 3600;
      openai.valid = t.access_token;
      return Response.json(t);
    }
    assert.equal(p.get('redirect_uri'), asked.get('redirect_uri'));
    assert.equal(crypto.createHash('sha256').update(p.get('code_verifier')).digest('base64url'), asked.get('code_challenge'));
    openai.valid = t.access_token;
    const { SignJWT } = await import('jose');
    t.id_token = await new SignJWT({ nonce: openai.nonce || asked.get('nonce'), email: openai.client + '@example.invalid' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuer(AUTH)
      .setSubject('someone')
      .setAudience(openai.client)
      .setExpirationTime('5m')
      .sign(openai.key || openai.privateKey);
    return Response.json({ ...t, scope: openai.grant ? asked.get('scope') : 'openid profile email offline_access' });
  }
  if (url === AUTH + '/api/accounts/oauth/revoke') {
    seen.revoked.push(o.body.get('token'));
    return new Response('', { status: openai.revoke });
  }
  if (o.headers.authorization !== 'Bearer ' + openai.valid) return Response.json({ detail: 'no' }, { status: 401 });
  if (openai.fail) return Response.json(openai.fail.body, { status: openai.fail.status });
  if (url === API + '/models')
    return Response.json({
      models: [
        { visibility: 'hide', slug: 'private', display_name: 'Private' },
        { visibility: 'list', slug: 'talk', display_name: 'Talker' },
        { visibility: 'list', slug: 'gpt-6-luna', display_name: 'Luna' },
      ],
    });
  assert.equal(url, API + '/responses');
  seen.talks.push(JSON.parse(o.body));
  const say = [{ type: 'response.output_text.delta', delta: 'happy|そう' }];
  if (openai.answer === 'ok')
    say.push(
      { type: 'response.output_text.delta', delta: 'だね。' },
      { type: 'response.completed', response: { usage: { input_tokens: 100, output_tokens: 10, input_tokens_details: { cached_tokens: 80 } } } },
    );
  if (openai.answer === 'limit') say.push({ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } });
  if (openai.answer.type) say.push(openai.answer);
  const bytes = Buffer.from(say.map((e) => `event: ${e.type}\r\ndata: ${JSON.stringify(e)}\r\n\r\n`).join(''));
  return new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.subarray(i, i + 7));
        if (openai.answer !== 'slow') c.close();
        o.signal.addEventListener('abort', () => c.error(Error('aborted')));
      },
    }),
  );
}

async function main() {
  const { generateKeyPair, exportJWK } = await import('jose'),
    { publicKey, privateKey } = await generateKeyPair('RS256');
  Object.assign(openai, { privateKey, jwk: { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' } });
  global.fetch = pretend;
  const port = await new Promise((r) => {
      const s = net.createServer().listen(0, '127.0.0.1', () => {
        const p = s.address().port;
        s.close(() => r(p));
      });
    }),
    origin = 'http://127.0.0.1:' + port,
    got = [];
  process.env.KAIWA_PORT = port;
  require('../src/server.cjs');
  const B = require('../src/brain.cjs'),
    PLAN = require('../src/chatgpt-session.cjs');
  let page;
  const openPage = () =>
      until('the page opens', async () => {
        page = new WS(origin.replace('http', 'ws'), { origin });
        page.on('message', (d) => got.push(String(d)));
        return new Promise((r) => page.on('open', () => r(true)).on('error', () => r(false)));
      }),
    all = (t) => got.map((x) => JSON.parse(x)).filter((m) => m.t === t),
    send = (m) => page.send(JSON.stringify(m)),
    act = async (action, more) => {
      const n = all('status').length;
      send({ t: 'plan', action, ...more });
      await until(action, () => all('status').length > n);
    },
    using = () => JSON.parse(fs.readFileSync(path.join(DATA, 'services.json'), 'utf8')).brain.id,
    start = (account = '', o = {}) =>
      real(origin + '/auth/start?account=' + account, { method: 'POST', redirect: 'manual', headers: { origin }, ...o }),
    comeBack = async (p) => {
      const text = await (await real(origin + '/auth/callback?' + new URLSearchParams(p))).text();
      got.push(JSON.stringify(text));
      return text;
    },
    signIn = async (account) => {
      asked = new URL((await start(account)).headers.get('location')).searchParams;
      return comeBack({ state: asked.get('state'), code: 'x', ...(account ? {} : { client_id: openai.client }) });
    },
    text = [{ type: 'text', text: 'そう？' }],
    ask = (role = 'sonnet') => B.line('SYSTEM', role).send(text);
  await openPage();

  // Only Kaiwa's own page can start a sign-in.
  for (const o of [{ method: 'GET' }, { headers: {} }, { headers: { origin: 'https://example.com' } }])
    assert.equal((await start('', o)).status, 403);
  const r = await start(),
    to = new URL(r.headers.get('location'));
  assert.equal(r.status, 303);
  assert.equal(to.origin + to.pathname, AUTH + '/api/accounts/authorize');
  asked = to.searchParams;
  const host = asked.get('ext_agent_host_id');
  assert.match(host, /^urn:uuid:/);
  assert.equal(asked.get('client_id'), 'dynamic_agent_client');
  assert.equal(asked.get('agent_name_hint'), 'Kaiwa');
  assert.equal(asked.get('code_challenge_method'), 'S256');
  assert.equal(asked.get('redirect_uri'), origin + '/auth/callback');

  // Until the plan is allowed, the AI in use stays.
  assert.match(await comeBack({ state: 'other', code: 'x', client_id: 'app-1' }), /did not finish/);
  assert.match(await comeBack({ state: asked.get('state'), error: 'access_denied' }), /Nothing has changed/);
  assert.match(await comeBack({ state: asked.get('state'), code: 'x', client_id: 'app-1' }), /did not finish/);
  openai.nonce = 'other';
  assert.match(await signIn(), /did not finish/);
  openai.nonce = null;
  openai.key = (await generateKeyPair('RS256')).privateKey;
  assert.match(await signIn(), /did not finish/);
  openai.key = null;
  assert.equal(PLAN.view().accounts.length, 0);
  openai.grant = false;
  assert.match(await signIn(), /See the Kaiwa settings/);
  assert.equal(using(), 'openrouter');
  assert.equal(all('error').at(-1).why, 'permission');
  assert.equal(all('welcome').length, 0);

  // The notice about the plan comes once, even when the models cannot be loaded at first.
  openai.grant = true;
  openai.fail = { status: 503, body: {} };
  const [first] = PLAN.view().accounts;
  assert.match(await signIn(first.id), /See the Kaiwa settings/);
  assert.deepEqual([all('welcome').length, all('error').at(-1).why, PLAN.view().model], [1, 'busy', undefined]);
  const errors = all('error').length;
  await act('reload');
  assert.deepEqual([all('welcome').length, all('error').length, all('error').at(-1).why], [1, errors + 1, 'busy']);
  openai.fail = null;
  await act('reload');
  assert.deepEqual([all('welcome').length, all('error').length, PLAN.view().model], [1, errors + 1, 'talk']);
  assert.equal(asked.get('prompt'), 'consent');
  assert.equal(asked.get('client_id'), 'app-1');
  assert.equal(asked.get('ext_agent_host_id'), host);
  assert.match(await signIn(first.id), /is connected/);
  assert.equal(all('welcome').length, 1);
  assert.equal(using(), 'chatgpt');
  const { model, small, models } = PLAN.view();
  assert.deepEqual([model, small, models.length], ['talk', 'gpt-6-luna', 2]);
  if (process.platform === 'win32') assert.doesNotMatch(fs.readFileSync(FILE, 'utf8'), /secret/);
  else assert.equal(fs.statSync(FILE).mode & 0o777, 0o600);

  // Opening the page uses nothing. Talking does.
  page.close();
  await openPage();
  await wait(1500);
  assert.equal(seen.talks.length, 0);
  send({ t: 'text', text: '今日は寒かったね。' });
  await until('her answer', () => all('her').at(-1)?.ja === 'そうだね。');
  const { store, stream } = seen.talks[0];
  assert.deepEqual([store, stream], [false, true]);
  const line = B.line('SYSTEM', 'sonnet'),
    parts = [];
  assert.equal((await line.send(text, (t) => parts.push(t))).total, 110);
  assert.deepEqual(parts, ['happy|そう', 'happy|そうだね。']);
  await line.send([{ type: 'image', source: { media_type: 'image/jpeg', data: 'AAAA' } }]);
  const { instructions, input } = seen.talks.at(-1);
  assert.equal(instructions, 'SYSTEM');
  assert.deepEqual(
    input.map((m) => m.role),
    ['user', 'assistant', 'user'],
  );
  assert.equal(input[2].content[0].image_url, 'data:image/jpeg;base64,AAAA');
  await ask('haiku');
  assert.equal(seen.talks.at(-1).model, 'gpt-6-luna');
  await act('choose', { model: 'gpt-6-luna', small: 'not in the list' });
  assert.deepEqual([PLAN.view().model, PLAN.view().small], ['gpt-6-luna', 'gpt-6-luna']);
  openai.answer = 'slow';
  setTimeout(() => line.cancel(), 50);
  assert.equal((await line.send(text)).why, 'cut');
  openai.answer = 'broken off';
  assert.equal((await ask()).why, 'fail');
  openai.answer = 'ok';

  // Two programs with the same expired token renew it once.
  delete require.cache[require.resolve('../src/chatgpt-session.cjs')];
  const second = require('../src/chatgpt-session.cjs');
  openai.valid = null;
  await Promise.all([PLAN.request('/models'), second.request('/models')]);
  assert.equal(seen.refreshes, 1);
  openai.valid = null;
  openai.refresh = 'busy';
  assert.equal((await ask()).why, 'fail');
  assert.ok(PLAN.view().enabled, 'a passing failure must not sign out');
  openai.refresh = 'invalid_grant';
  assert.equal((await ask()).why, 'signin');
  assert.ok(!PLAN.view().signedIn);
  openai.refresh = 'ok';
  openai.life = 20;
  await signIn(first.id);
  assert.equal(seen.refreshes, 4, 'a token about to expire is renewed before use');
  assert.equal(all('welcome').length, 1);

  // At the limit nothing more is sent, by any AI, until the user asks.
  openai.answer = 'limit';
  send({ t: 'text', text: '元気？' });
  await until('the limit', () => all('error').at(-1).why === 'planLimit');
  const talks = seen.talks.length;
  assert.equal((await ask()).why, 'planLimit');
  assert.deepEqual([seen.talks.length, using(), all('status').at(-1).missing], [talks, 'chatgpt', 'planLimit']);
  openai.answer = 'ok';
  await act('reload');
  assert.ok((await ask()).ok);

  // Any other failure is told as it is, and the next request is sent.
  const coded = (status, code) => ({ status, body: { error: { code } } });
  for (const [fail, why] of [
    [coded(429, 'rate_limit_exceeded'), 'busy'],
    [coded(429, 'constructor'), 'busy'],
    [{ status: 429, body: {} }, 'busy'],
    [coded(503, 'subscription_sharing_usage_unavailable'), 'busy'],
    [{ status: 503, body: { detail: 'unavailable' } }, 'busy'],
    [coded(403, 'subscription_sharing_route_not_supported'), 'refused'],
    [coded(403, 'chatpass_v2_scope_not_authorized'), 'refused'],
    [{ status: 403, body: { detail: 'subscription_sharing_user_not_eligible' } }, 'refused'],
  ]) {
    openai.fail = fail;
    assert.equal((await ask()).why, why, JSON.stringify(fail));
    openai.fail = null;
    assert.equal(PLAN.view().blocked, null, JSON.stringify(fail));
    assert.ok((await ask()).ok);
  }
  const failed = (code) => ({ type: 'response.failed', response: { error: { code } } });
  for (const answer of [failed('rate_limit_exceeded'), failed('subscription_sharing_usage_unavailable'), { type: 'error', code: 'server_error' }]) {
    openai.answer = answer;
    assert.equal((await ask()).why, 'fail');
    openai.answer = 'ok';
    assert.equal(PLAN.view().blocked, null, JSON.stringify(answer));
    assert.ok((await ask()).ok);
  }
  openai.fail = coded(429, 'rate_limit_exceeded');
  await act('reload');
  assert.deepEqual([all('error').at(-1).why, PLAN.view().blocked, PLAN.view().models.length], ['busy', null, 2]);

  // The two codes that stop the plan do so from a response or a stream.
  for (const [fail, answer, why] of [
    [coded(429, 'subscription_sharing_usage_limit_exceeded'), 'ok', 'planLimit'],
    [coded(403, 'subscription_sharing_user_not_eligible'), 'ok', 'ineligible'],
    [null, failed('subscription_sharing_user_not_eligible'), 'ineligible'],
  ]) {
    Object.assign(openai, { fail, answer });
    assert.equal((await ask()).why, why);
    Object.assign(openai, { fail: null, answer: 'ok' });
    const sent = seen.talks.length;
    assert.equal((await ask()).why, why);
    assert.deepEqual([PLAN.view().blocked, seen.talks.length], [why, sent]);
    await act('reload');
    assert.ok((await ask()).ok);
  }

  // A second account takes over only when its plan is allowed.
  openai.client = 'app-2';
  openai.grant = false;
  const token = openai.valid;
  await signIn();
  assert.equal(PLAN.view().active, first.id);
  openai.valid = token;
  assert.ok((await ask()).ok);
  assert.equal(all('welcome').length, 1);
  openai.grant = true;
  openai.fail = coded(403, 'subscription_sharing_user_not_eligible');
  await signIn();
  assert.deepEqual([all('welcome').length, all('error').at(-1).why], [1, 'ineligible']);
  openai.fail = null;
  await act('reload');
  assert.equal(all('welcome').length, 2, 'an account that may use its plan only later gets the notice then');
  await signIn();
  assert.equal(all('welcome').length, 2);
  assert.equal(PLAN.view().accounts.length, 2);
  assert.notEqual(PLAN.view().active, first.id);
  asked = new URL((await start(first.id)).headers.get('location')).searchParams;
  assert.match(await comeBack({ state: asked.get('state'), code: 'x', client_id: 'app-2' }), /did not finish/);

  await act('signout');
  assert.match(seen.revoked[0], /^secret-refresh/);
  assert.deepEqual([PLAN.view().signedIn, all('status').at(-1).missing], [false, 'signin']);
  asked = new URL((await start(PLAN.view().active)).headers.get('location')).searchParams;
  assert.equal(asked.has('id_token_hint'), false);
  await signIn();
  openai.revoke = 503;
  await act('signout');
  assert.equal(all('error').at(-1).why, 'localOnly');
  assert.equal(PLAN.view().signedIn, false);

  // A saved sign-in that cannot be opened stays where it is until the user forgets it, and is kept even then.
  openai.revoke = 200;
  const good = fs.readFileSync(FILE),
    aside = () =>
      fs
        .readdirSync(DATA)
        .filter((f) => f.startsWith('chatgpt.session.unreadable-'))
        .map((f) => fs.readFileSync(path.join(DATA, f), 'utf8'))
        .sort(),
    broken = ['secret-torn {', '{"accounts":[{"access":"secret-odd"}]}', '{}'];
  for (const [i, bad] of broken.entries()) {
    fs.writeFileSync(FILE, bad);
    const no = await start(),
      page = await no.text();
    got.push(JSON.stringify(page));
    assert.equal(no.status, 500);
    assert.match(no.headers.get('content-type'), /^text\/html/);
    assert.match(page, /See the Kaiwa settings/);
    assert.doesNotMatch(page, /JSON|chatgpt\.session|storage/);
    await until('the settings hear of it', () => all('status').at(-1).services.brain.plan.error === 'storage');
    await assert.rejects(PLAN.request('/models'), { message: 'storage' });
    assert.equal(fs.readFileSync(FILE, 'utf8'), bad);
    assert.equal(aside().length, i);
    await act('forget');
    assert.deepEqual(aside(), broken.slice(0, i + 1).sort());
    assert.equal(fs.existsSync(FILE), false);
    assert.equal(all('status').at(-1).services.brain.plan.error, undefined);
    assert.match(await signIn(), /is connected/);
  }

  // A sign-in that opens is never moved, even if it could not be opened a moment ago or another program is just saving it.
  const kept = fs.readFileSync(FILE);
  await act('forget');
  assert.deepEqual(fs.readFileSync(FILE), kept);
  assert.ok(PLAN.view().enabled);
  const at = new Date(1e12);
  fs.writeFileSync(FILE, 'secret-torn');
  fs.utimesSync(FILE, at, at);
  assert.equal(PLAN.view().error, 'storage');
  const release = await require('proper-lockfile').lock(FILE, { realpath: false }),
    before = all('status').length;
  send({ t: 'plan', action: 'forget' });
  await wait(300);
  assert.equal(all('status').length, before, 'forgetting waits for the lock');
  fs.writeFileSync(FILE, good);
  fs.utimesSync(FILE, at, at);
  await release();
  await until('forgetting', () => all('status').length > before);
  assert.deepEqual(fs.readFileSync(FILE), good);
  assert.equal(aside().length, broken.length);
  assert.equal(PLAN.view().error, undefined);

  assert.doesNotMatch(got.join('\n') + printed.join('\n'), /secret|eyJ/, 'a token reached the page or the log');
  print('sign-in, consent, talking, renewal, limit, accounts, sign-out and recovery ok');
}
main().then(
  () => process.exit(0),
  (e) => {
    print(e);
    process.exit(1);
  },
);
process.on('exit', () => fs.rmSync(DATA, { recursive: true, force: true }));
