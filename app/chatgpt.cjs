'use strict';
// Sign in with ChatGPT, and requests that use the plan: https://developers.openai.com/siwc/token-sharing-open-source
// The tokens stay in this process and in data/chatgpt.session.
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto'),
  { execFileSync } = require('child_process');
const DATA = process.env.KAIWA_DATA || require('./place.cjs')('data'),
  FILE = path.join(DATA, 'chatgpt.session');
const AUTH = 'https://auth.openai.com',
  API = 'https://api.openai.com/v1',
  PLAN = 'chatgpt.tokens.use.direct';
// OpenAI's answers after which only a new sign-in helps, and those after which nothing may be sent until the user asks.
const ENDED = /^(invalid_grant|invalid_refresh_token|token_expired|refresh_token_(expired|invalidated|reused))$/,
  PAUSES = { subscription_sharing_usage_limit_exceeded: 'planLimit', subscription_sharing_user_not_eligible: 'ineligible' };
const random = () => crypto.randomBytes(32).toString('base64url'),
  problem = (reason, status) => Object.assign(Error(reason), { reason, status });

// Windows has no owner-only file mode, so there the file is encrypted for the signed-in Windows user.
function dpapi(how, bytes) {
  if (process.platform !== 'win32') return bytes;
  const exe = path.join(process.env.WINDIR, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    script = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security
      $b=[Convert]::FromBase64String([Console]::In.ReadToEnd())
      [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${how}($b,$null,'CurrentUser')))`;
  const out = execFileSync(exe, ['-NoProfile', '-NonInteractive', '-Command', script], {
    input: bytes.toString('base64'),
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  return Buffer.from(out.toString(), 'base64');
}
let saved = null;
function read() {
  if (saved) return saved;
  if (!fs.existsSync(FILE)) return (saved = {});
  try {
    saved = JSON.parse(dpapi('Unprotect', fs.readFileSync(FILE)).toString());
    if (!saved.host) throw Error('not a sign-in');
  } catch {
    saved = { lost: true }; // the error may quote the file, so it goes no further
  }
  return saved;
}
function write(next) {
  const bytes = dpapi('Protect', Buffer.from(JSON.stringify(next)));
  fs.mkdirSync(DATA, { recursive: true });
  if (read().lost) fs.renameSync(FILE, `${FILE}.unreadable-${Date.now()}`);
  fs.writeFileSync(FILE + '.tmp', bytes, { mode: 0o600 });
  fs.renameSync(FILE + '.tmp', FILE);
  saved = next;
}
// One change at a time: a refresh token works only once.
let queue = Promise.resolve();
const inTurn = (work) => {
  const done = queue.then(() => work(read()));
  queue = done.catch(() => {});
  return done;
};

let offered = null, // the models of this account
  attempt = null, // the sign-in that is open in the browser
  blocked = null; // why the plan stopped answering; nothing is sent until the user tries again
const usable = (s) => !!s.access && s.scopes.includes(PLAN),
  signedOut = ({ host, client, subject }) => ({ host, client, subject });
const view = () => {
  const s = read();
  return { email: s.email, signedIn: !!s.client, missing: usable(s) ? blocked : s.lost ? 'storage' : 'signin' };
};
const retry = () => (blocked = null);
const post = (route, fields) =>
  fetch(`${AUTH}/api/accounts/oauth/${route}`, {
    method: 'POST',
    body: new URLSearchParams(fields),
    redirect: 'error',
    signal: AbortSignal.timeout(12e3),
  });
const tokens = (t, old = {}) => ({
  access: t.access_token,
  refresh: t.refresh_token || old.refresh,
  expires: Date.now() + t.expires_in * 1000,
  scopes: t.scope?.split(' ') || old.scopes || [],
});
function begin(redirect) {
  const s = read(),
    host = s.host || 'urn:uuid:' + crypto.randomUUID();
  attempt = { redirect, host, client: s.client, subject: s.subject, state: random(), nonce: random(), verifier: random() };
  return `${AUTH}/api/accounts/authorize?${new URLSearchParams({
    ...(s.client ? { client_id: s.client } : { client_id: 'dynamic_agent_client', agent_name_hint: 'Kaiwa' }),
    ...(s.identity && { id_token_hint: s.identity }),
    ...(s.access && !usable(s) && { prompt: 'consent' }),
    ext_agent_host_id: host,
    response_type: 'code',
    redirect_uri: redirect,
    scope: 'openid profile email offline_access resource.invoke ' + PLAN,
    resource: API,
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge_method: 'S256',
    code_challenge: crypto.createHash('sha256').update(attempt.verifier).digest('base64url'),
  })}`;
}
// Resolves to whether the plan can be used now.
async function finish(params) {
  const mine = attempt;
  if (!mine || params.get('state') !== mine.state) throw problem('state');
  attempt = null;
  if (params.has('error')) throw problem('declined');
  const client = params.get('client_id') || mine.client;
  if (!client || (mine.client && client !== mine.client)) throw problem('account');
  const r = await post('token', {
    grant_type: 'authorization_code',
    client_id: client,
    code: params.get('code'),
    code_verifier: mine.verifier,
    redirect_uri: mine.redirect,
    resource: API,
  });
  if (!r.ok) throw problem('exchange');
  const t = await r.json();
  const { createRemoteJWKSet, jwtVerify } = await import('jose');
  const { payload } = await jwtVerify(t.id_token, createRemoteJWKSet(new URL(AUTH + '/.well-known/jwks.json')), {
    algorithms: ['RS256'],
    issuer: AUTH,
    audience: client,
    requiredClaims: ['exp', 'sub'],
  });
  if (payload.nonce !== mine.nonce || (mine.subject && payload.sub !== mine.subject)) throw problem('identity');
  return inTurn((s) => {
    if (s.client !== mine.client) throw problem('account'); // signed out meanwhile
    write({ host: mine.host, client, subject: payload.sub, email: payload.email, identity: t.id_token, ...tokens(t) });
    offered = blocked = null;
    return usable(read());
  });
}
async function access(refused) {
  const fresh = (s) => usable(s) && s.expires > Date.now() + 60e3 && s.access !== refused;
  if (fresh(read())) return read().access;
  return inTurn(async (s) => {
    if (fresh(s)) return s.access;
    if (!usable(s)) throw problem('signin');
    const r = await post('token', { grant_type: 'refresh_token', client_id: s.client, refresh_token: s.refresh, resource: API }),
      t = await r.json().catch(() => ({}));
    if (r.ok) write({ ...s, ...tokens(t, s) });
    else if (ENDED.test(t.error?.code || t.error)) write(signedOut(s));
    else throw problem('fail', r.status);
    if (!usable(read())) throw problem('signin');
    return read().access;
  });
}
function failure(error, status = 500) {
  const reason = Object.hasOwn(PAUSES, error?.code) ? PAUSES[error.code] : undefined;
  if (reason) blocked = reason;
  return Object.assign(Error(error?.code), { reason, status });
}
async function request(route, options) {
  if (blocked) throw problem(blocked);
  const send = (token) => fetch(API + route, { ...options, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token } });
  const token = await access();
  let r = await send(token);
  if (r.status === 401) r = await send(await access(token));
  if (!r.ok) throw failure((await r.json().catch(() => ({}))).error, r.status);
  return r;
}
async function models() {
  if (offered) return offered;
  const { models } = await (await request('/models', { signal: AbortSignal.timeout(12e3) })).json();
  return (offered = models.filter((m) => m.visibility === 'list').map((m) => m.slug));
}
// Forgets the account, so that another one can sign in. False if OpenAI did not confirm the end of the session.
const signOut = () =>
  inTurn(async (s) => {
    const revoke = () =>
      post('revoke', { client_id: s.client, token: s.refresh, token_type_hint: 'refresh_token' }).then(
        (r) => r.ok,
        () => false,
      );
    const revoked = !s.refresh || (await revoke()) || (await new Promise((r) => setTimeout(r, 500)).then(revoke));
    write({ host: s.host });
    offered = attempt = blocked = null;
    return revoked;
  });
module.exports = { view, retry, begin, finish, request, failure, models, signOut };
