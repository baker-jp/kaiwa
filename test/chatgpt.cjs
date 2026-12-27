'use strict';
// The whole server with a pretend OpenAI: sign-in, talking on a ChatGPT plan, renewal, limits, sign-out. node test/chatgpt.cjs
const assert = require('assert/strict'),
  crypto = require('crypto'),
  fs = require('fs'),
  os = require('os'),
  path = require('path');
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-')),
  FILE = path.join(D, 'chatgpt.session'),
  PORT = 46000 + (process.pid % 900),
  origin = 'http://127.0.0.1:' + PORT,
  AUTH = 'https://auth.openai.com',
  API = 'https://api.openai.com/v1';
process.on('exit', () => fs.rmSync(D, { recursive: true, force: true }));
Object.assign(process.env, { KAIWA_DATA: D, KAIWA_PORT: PORT, KAIWA_DRY: '1' });

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }),
  other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey,
  real = fetch,
  seen = { talks: [], refreshes: 0, revoked: [] };
let openai, asked, valid;
const normal = () => (openai = { key: privateKey, nonce: null, grant: true, life: 3600, refresh: null, revoke: 200, fail: null, end: null });
function idToken() {
  const part = (x) => Buffer.from(JSON.stringify(x)).toString('base64url'),
    claims = {
      iss: AUTH,
      sub: 'me',
      aud: 'app-1',
      exp: Date.now() / 1000 + 300,
      nonce: openai.nonce || asked.get('nonce'),
      email: 'me@example.invalid',
    },
    signed = `${part({ alg: 'RS256', kid: 'k' })}.${part(claims)}`;
  return `${signed}.${crypto.sign('RSA-SHA256', signed, openai.key).toString('base64url')}`;
}
let n = 0;
global.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.startsWith('http://127.0.0.1')) return real(url, o);
  if (url === AUTH + '/.well-known/jwks.json') return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k', alg: 'RS256' }] });
  if (url.endsWith('/oauth/revoke')) {
    seen.revoked.push(o.body.get('token'));
    return new Response('', { status: openai.revoke });
  }
  if (url.endsWith('/oauth/token')) {
    const p = o.body,
      first = p.get('grant_type') === 'authorization_code';
    if (first) assert.equal(crypto.createHash('sha256').update(p.get('code_verifier')).digest('base64url'), asked.get('code_challenge'));
    else {
      seen.refreshes++;
      if (openai.refresh) return Response.json({ error: openai.refresh }, { status: openai.refresh === 'busy' ? 503 : 400 });
    }
    valid = 'secret-access-' + ++n;
    const t = { access_token: valid, refresh_token: 'secret-refresh-' + n, expires_in: first ? openai.life : 3600 };
    return Response.json(first ? { ...t, id_token: idToken(), scope: openai.grant ? asked.get('scope') : 'openid' } : t);
  }
  if (o.headers.authorization !== 'Bearer ' + valid) return Response.json({}, { status: 401 });
  if (openai.fail) return Response.json({ error: { code: openai.fail[1] } }, { status: openai.fail[0] });
  if (url === API + '/models') return Response.json({ models: ['hide', 'list'].map((visibility) => ({ visibility, slug: visibility + 'ed' })) });
  assert.equal(url, API + '/responses');
  seen.talks.push(JSON.parse(o.body));
  const usage = { input_tokens: 100, output_tokens: 10 },
    say = [{ type: 'response.output_text.delta', delta: 'happy|そうだね。' }, openai.end || { type: 'response.completed', response: { usage } }];
  return new Response(
    new ReadableStream({
      start(c) {
        o.signal.addEventListener('abort', () => c.error(Error('aborted')));
        for (const e of say) if (e !== 'hang') c.enqueue(Buffer.from(`data: ${JSON.stringify(e)}\r\n\r\n`));
        if (openai.end !== 'hang') c.close();
      },
    }),
  );
};
const settings = (body, o) => real(origin + '/brain-service', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body), ...o }),
  act = async (action) => (await settings({ action, id: 'chatgpt' })).json(),
  start = async () => new URL((await act('signin')).url).searchParams,
  back = async (p) => (await real(origin + '/auth/callback?' + new URLSearchParams(p))).text(),
  signIn = async (change) => {
    Object.assign(normal(), change);
    asked = await start();
    return back({ state: asked.get('state'), code: 'x', client_id: 'app-1' });
  };

(async () => {
  normal();
  require('../app/server.cjs');
  const P = require('../app/chatgpt.cjs'),
    S = require('../app/services.cjs'),
    B = require('../app/brain.cjs'),
    words = [{ type: 'text', text: 'そう？' }],
    plan = async () => (await (await real(origin + '/brain-service')).json()).list.find((s) => s.id === 'chatgpt').plan,
    make = async () => (await real(origin + '/setupapi/make', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"input":{"like":[],"dislike":[]}}' })).text(),
    ask = async () => (await new B.Line('SYSTEM', 'sonnet').send(words)).why || 'ok';
  while (!(await real(origin).catch(() => null))) await new Promise((r) => setTimeout(r, 50));

  // Only Kaiwa's own page starts a sign-in, and only an answer that belongs to it is believed.
  for (const headers of [{}, { origin: 'https://example.com', 'content-type': 'application/json' }]) assert.equal((await settings({ action: 'signin' }, { headers })).status, 403);
  asked = await start();
  assert.equal(asked.get('client_id'), 'dynamic_agent_client');
  assert.match(await back({ state: 'other', code: 'x', client_id: 'app-1' }), /did not finish/);
  assert.match(await back({ state: asked.get('state'), error: 'access_denied' }), /Nothing has changed/);
  assert.match(await signIn({ nonce: 'other' }), /did not finish/);
  assert.match(await signIn({ key: other }), /did not finish/);
  assert.equal(fs.existsSync(FILE), false);
  assert.match(await signIn({ grant: false }), /not allowed yet/);
  assert.equal(S.of().id, 'claude', 'she keeps her AI until the plan can be used');
  assert.match(await signIn(), /Manage usage/);
  assert.deepEqual([asked.get('client_id'), asked.get('prompt')], ['app-1', 'consent']);
  assert.deepEqual([S.of().id, S.of().model, S.of().small], ['chatgpt', 'listed', 'listed']);
  if (process.platform === 'win32') assert.doesNotMatch(fs.readFileSync(FILE, 'utf8'), /secret/);
  else assert.equal(fs.statSync(FILE).mode & 0o777, 0o600);
  assert.doesNotMatch(JSON.stringify([S.view(), await plan()]), /secret|eyJ/, 'the page never gets a token');

  assert.deepEqual((await plan()).models, ['listed'], 'the settings offer the models of the account');

  // Talking, with a picture, and cutting her off.
  require('../app/sight.cjs').set(true);
  const line = new B.Line('SYSTEM', 'sonnet');
  assert.equal((await line.send(words)).total, 110);
  await line.send([{ type: 'image', source: { media_type: 'image/jpeg', data: 'AAAA' } }]);
  const { instructions, input, store, tools } = seen.talks.at(-1);
  assert.equal(tools, undefined);
  assert.deepEqual([instructions, store, input.map((m) => m.role)], ['SYSTEM', false, ['user', 'assistant', 'user']]);
  assert.deepEqual(input[1].content, [{ type: 'output_text', text: 'happy|そうだね。' }]);
  assert.equal(input[2].content[0].image_url, 'data:image/jpeg;base64,AAAA');
  await new B.Line('SYSTEM', 'haiku', undefined, 'WebSearch').send(words);
  assert.deepEqual(seen.talks.at(-1).tools, [{ type: 'web_search' }]);
  openai.end = 'hang';
  setTimeout(() => line.cancel(), 50);
  assert.equal((await line.send(words)).why, 'cut');

  // Two requests with the same expired token renew it once. Only a refusal ends the sign-in.
  normal();
  valid = null;
  assert.deepEqual(await Promise.all([ask(), ask()]), ['ok', 'ok']);
  assert.equal(seen.refreshes, 1);
  valid = null;
  openai.refresh = 'busy';
  assert.equal(await ask(), 'fail');
  assert.equal(P.view().missing, null);
  openai.refresh = 'invalid_grant';
  assert.equal(await ask(), 'signin');
  assert.equal(P.view().missing, 'signin');
  await signIn({ life: 20 });
  seen.refreshes = 0;
  assert.deepEqual([await ask(), seen.refreshes], ['ok', 0], 'reading the models after the sign-in already renewed it');

  // At the limit nothing more is sent until the user asks. Other failures pass.
  const limit = 'subscription_sharing_usage_limit_exceeded';
  for (const [change, why] of [
    [{ fail: [429, limit] }, 'planLimit'],
    [{ end: { type: 'response.failed', response: { error: { code: limit } } } }, 'planLimit'],
    [{ fail: [403, 'subscription_sharing_user_not_eligible'] }, 'ineligible'],
    [{ fail: [429, 'rate_limit_exceeded'] }, 'limit'],
    [{ fail: [503, 'constructor'] }, 'fail'],
    [{ end: { type: 'response.output_text.done' } }, 'fail'],
  ]) {
    Object.assign(normal(), change);
    assert.equal(await ask(), why);
    normal();
    const sent = seen.talks.length,
      stops = why === 'planLimit' || why === 'ineligible';
    assert.deepEqual([await ask(), seen.talks.length - sent], stops ? [why, 0] : ['ok', 1]);
    if (stops) {
      assert.match(await make(), /ChatGPT/, 'making a character in the setup says why it stopped');
      const { paused, models } = await plan();
      assert.deepEqual([paused, models], [true, ['listed']]);
    }
    await act('retry');
    assert.equal(await ask(), 'ok');
  }

  assert.match((await act('signout')).message, /^サインアウト/);
  assert.equal(seen.revoked[0], 'secret-refresh-' + n);
  assert.deepEqual([P.view().signedIn, P.view().missing], [false, 'signin']);
  await signIn();
  assert.equal(asked.get('client_id'), 'dynamic_agent_client', 'another account can sign in');
  openai.revoke = 503;
  assert.equal(await P.signOut(), false);
  assert.equal(P.view().signedIn, false);

  // A file that cannot be opened is kept when a new sign-in takes its place.
  fs.writeFileSync(FILE, 'torn');
  const at = require.resolve('../app/chatgpt.cjs');
  delete require.cache[at];
  const next = require(at);
  assert.equal(next.view().missing, 'storage');
  normal();
  asked = new URL(next.begin(origin + '/auth/callback')).searchParams;
  assert.equal(fs.readFileSync(FILE, 'utf8'), 'torn');
  assert.equal(await next.finish(new URLSearchParams({ state: asked.get('state'), code: 'x', client_id: 'app-1' })), true);
  const aside = fs.readdirSync(D).find((f) => f.includes('.unreadable-'));
  assert.equal(fs.readFileSync(path.join(D, aside), 'utf8'), 'torn');
  console.log('sign-in, talking, renewal, limits, recovery and sign-out ok');
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
