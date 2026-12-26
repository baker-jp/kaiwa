'use strict';
// Exercise the real OAuth and Responses code with a temporary profile, a local test issuer and no network.
const assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const dir = (process.env.KAIWA_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'kaiwa-plan-')));
delete process.env.KAIWA_CLAUDE;
delete process.env.OPENAI_API_KEY;
async function main() {
  const { SignJWT, generateKeyPair, exportJWK } = await import('jose');
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' };
  const issuer = 'https://auth.openai.com',
    client = 'test-client',
    api = 'https://api.openai.com/v1';
  const callback = 'http://127.0.0.1:47800/auth/callback';
  let auth,
    refreshes = 0,
    revoked = false,
    grant = true,
    badNonce = false,
    mode = 'ok',
    body,
    calls = 0;
  global.fetch = async (url, opts) => {
    url = String(url);
    if (url === issuer + '/.well-known/jwks.json') return Response.json({ keys: [jwk] });
    if (url === issuer + '/api/accounts/oauth/token') {
      const p = opts.body;
      assert.equal(p.get('client_id'), client);
      assert.equal(p.get('resource'), api);
      if (p.get('grant_type') === 'refresh_token') {
        assert.equal(p.get('refresh_token'), 'test-renew');
        refreshes++;
        return Response.json({ token_type: 'Bearer', expires_in: 3600, access_token: 'test-rotated', refresh_token: 'test-new' });
      }
      assert.equal(p.get('redirect_uri'), callback);
      assert.equal(auth.get('code_challenge'), crypto.createHash('sha256').update(p.get('code_verifier')).digest('base64url'));
      const token = await new SignJWT({ nonce: badNonce ? 'wrong' : auth.get('nonce'), email: 'test@example.invalid' })
        .setProtectedHeader({ alg: 'RS256', kid: 'test' })
        .setIssuer(issuer)
        .setSubject('tester')
        .setAudience(client)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);
      return Response.json({
        token_type: 'Bearer',
        access_token: 'test-access',
        refresh_token: 'test-renew',
        expires_in: 20,
        id_token: token,
        scope: grant ? auth.get('scope') : 'openid',
      });
    }
    if (url === issuer + '/api/accounts/oauth/revoke') {
      assert.equal(opts.body.get('token'), 'test-new');
      revoked = true;
      return new Response('');
    }
    assert.equal(opts.headers.Authorization, 'Bearer test-rotated');
    if (url === api + '/models')
      return Response.json({
        models: [
          { visibility: 'hide', slug: 'private' },
          { visibility: 'list', slug: 'talk', display_name: 'Test model' },
          { visibility: 'list', slug: 'gpt-6-luna' },
        ],
      });
    assert.equal(url, api + '/responses');
    calls++;
    body = JSON.parse(opts.body);
    if (mode === 'cancel') return new Promise((resolve, reject) => opts.signal.addEventListener('abort', () => reject(Error('cancelled'))));
    const events = [
      { type: 'response.output_text.delta', delta: 'happy|そう' },
      { type: 'response.output_text.delta', delta: 'だね。' },
    ];
    if (mode === 'ok')
      events.push({
        type: 'response.completed',
        response: { usage: { input_tokens: 100, output_tokens: 10, input_tokens_details: { cached_tokens: 80 } } },
      });
    if (mode === 'limit') events.push({ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } });
    const bytes = Buffer.from(events.map((e) => 'data: ' + JSON.stringify(e) + '\r\n\r\n').join(''));
    return new Response(
      new ReadableStream({
        start(c) {
          for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.subarray(i, i + 7));
          c.close();
        },
      }),
    );
  };
  const session = require('../src/chatgpt-session.cjs'),
    S = require('../src/services.cjs'),
    B = require('../src/brain.cjs');
  S.set('brain', { id: 'chatgpt' });
  assert.equal(S.missing(), 'signin');
  const start = async (id) => {
    const url = new URL(await session.begin(callback, id));
    assert.equal(url.origin + url.pathname, issuer + '/api/accounts/authorize');
    auth = url.searchParams;
    assert.equal(auth.get('client_id'), id ? client : 'dynamic_agent_client');
    assert.equal(auth.get('agent_name_hint'), id ? null : 'Kaiwa');
    assert.equal(auth.get('code_challenge_method'), 'S256');
    return new URLSearchParams({ state: auth.get('state'), code: 'test-code', ...(id ? {} : { client_id: client }) });
  };
  const initial = await start(),
    host = auth.get('ext_agent_host_id');
  assert.match(host, /^urn:uuid:/);
  await assert.rejects(session.finish(new URLSearchParams({ state: 'different' })), { reason: 'state' });
  initial.set('error', 'access_denied');
  await assert.rejects(session.finish(initial), { reason: 'declined' });
  badNonce = true;
  await assert.rejects(session.finish(await start()), { reason: 'identity' });
  badNonce = false;
  grant = false;
  const { id } = await session.finish(await start());
  assert.ok(session.view().signedIn && !session.view().enabled);
  await assert.rejects(session.catalog(id), { reason: 'signin' });
  grant = true;
  const p = await start(id);
  assert.equal(auth.get('ext_agent_host_id'), host);
  assert.equal(auth.get('prompt'), 'consent');
  assert.ok((await session.finish(p)).welcome);
  await assert.rejects(session.finish(p), { reason: 'state' });
  await Promise.all([session.catalog(id), session.session(dir).catalog(id)]);
  assert.equal(refreshes, 1);
  assert.equal(S.missing(), null);
  assert.equal(S.view().brain.plan.models.length, 2);
  assert.doesNotMatch(JSON.stringify(S.view()), /test-(access|renew|rotated|new|client)|id_token/);
  const text = [{ type: 'text', text: 'そう？' }],
    parts = [],
    line = B.line('system', 'sonnet');
  const result = await line.send(text, (t) => parts.push(t));
  assert.deepEqual(parts, ['happy|そう', 'happy|そうだね。']);
  assert.equal(result.total, 110);
  assert.equal(body.model, 'talk');
  assert.equal(body.instructions, 'system');
  assert.equal(body.store, false);
  assert.equal(body.stream, true);
  await line.send([{ type: 'image', source: { media_type: 'image/jpeg', data: 'AAAA' } }]);
  assert.deepEqual(
    body.input.map((m) => m.role),
    ['user', 'assistant', 'user'],
  );
  assert.equal(body.input[2].content[0].type, 'input_image');
  await B.line('system', 'haiku').send(text);
  assert.equal(body.model, 'gpt-6-luna');
  mode = 'cancel';
  const delayed = line.send(text);
  setTimeout(() => line.cancel(), 30);
  assert.equal((await delayed).why, 'cut');
  mode = 'incomplete';
  assert.equal((await line.send(text)).ok, false);
  mode = 'limit';
  assert.equal((await B.line('system', 'sonnet').send(text)).why, 'planLimit');
  const n = calls;
  assert.equal((await B.line('system', 'sonnet').send(text)).why, 'planLimit');
  assert.equal(calls, n);
  assert.ok(await session.signOut(id));
  assert.ok(revoked);
  assert.equal(S.missing(), 'signin');
  assert.equal(session.session(dir).view().signedIn, false);
  const again = await start(id);
  assert.equal(auth.has('id_token_hint'), false);
  again.set('client_id', 'other');
  await assert.rejects(session.finish(again), { reason: 'account' });
  // The existing OpenAI setup switches only after an approved, validated callback.
  S.set('brain', { id: 'openai' });
  const web = require('../src/chatgpt-web.cjs');
  const origin = new URL(callback).origin;
  const req = { method: 'POST', headers: { origin, host: new URL(callback).host } };
  const res = {
    setHeader() {},
    writeHead(status, headers) {
      this.status = status;
      this.location = headers.Location;
    },
    end() {},
  };
  await web.handle(req, res, new URL('/auth/start', origin), 47800, () => {});
  assert.equal(res.status, 303);
  auth = new URL(res.location).searchParams;
  assert.equal(auth.get('client_id'), client);
  assert.equal(S.of('brain').id, 'openai');
  let notice;
  await web.handle({ ...req, method: 'GET' }, res, new URL(callback + '?code=test&state=' + auth.get('state')), 47800, (note, welcome) => {
    notice = { note, welcome };
  });
  assert.deepEqual(notice, { note: 'connected', welcome: false });
  assert.equal(S.of('brain').id, 'chatgpt');
  assert.equal(S.missing(), null);
  console.log('ChatGPT sign-in, consent, refresh, streaming, images, cancellation, limits and sign-out passed');
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
