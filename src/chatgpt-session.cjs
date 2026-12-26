'use strict';
// Sign in with ChatGPT, and requests that use the plan: https://developers.openai.com/siwc/token-sharing-open-source
// Tokens stay in this process and in data/chatgpt.session.
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto'),
  { execFileSync } = require('child_process'),
  { lock } = require('proper-lockfile');
const DATA = process.env.KAIWA_DATA || path.join(require('./root.cjs'), 'data'),
  FILE = path.join(DATA, 'chatgpt.session');
const AUTH = 'https://auth.openai.com',
  API = 'https://api.openai.com/v1',
  PLAN = 'chatgpt.tokens.use.direct';
const ENDED = new Set([
  'invalid_grant',
  'invalid_refresh_token',
  'token_expired',
  'refresh_token_expired',
  'refresh_token_invalidated',
  'refresh_token_reused',
]);
const PAUSES = {
    subscription_sharing_usage_limit_exceeded: 'planLimit',
    subscription_sharing_user_not_eligible: 'ineligible',
  },
  PASSING = { 403: 'refused', 429: 'busy', 503: 'busy' };
const random = () => crypto.randomBytes(32).toString('base64url'),
  problem = (reason, status) => Object.assign(Error(reason), { reason, status });

// Windows has no owner-only file mode, so there the file is encrypted for the signed-in Windows user.
function dpapi(how, bytes) {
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
const WINDOWS = process.platform === 'win32',
  seal = (bytes) => (WINDOWS ? dpapi('Protect', bytes) : bytes),
  unseal = (bytes) => (WINDOWS ? dpapi('Unprotect', bytes) : bytes);

let saved = null,
  savedAt = null;
const sound = (db) => Array.isArray(db?.accounts) && db.accounts.every((a) => a?.id && Array.isArray(a.scopes));
const changedAt = () => fs.statSync(FILE, { throwIfNoEntry: false })?.mtimeMs;
function read() {
  const at = changedAt();
  if (at !== savedAt) {
    savedAt = at;
    saved = null;
    try {
      const db = at ? JSON.parse(unseal(fs.readFileSync(FILE)).toString()) : { accounts: [] };
      if (sound(db)) saved = db;
    } catch {
      // The error may quote the file, so it goes no further.
    }
  }
  if (!saved) throw problem('storage');
  return saved;
}
async function locked(work) {
  fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
  // The app and "npm run check" can run together, and a refresh token works only once. PowerShell stops this process from
  // renewing the lock while it runs, so the lock lasts a minute.
  const release = await lock(FILE, { realpath: false, stale: 60e3, retries: { retries: 55, minTimeout: 100, maxTimeout: 500 } });
  try {
    if (!saved) savedAt = null; // Windows may open now what it refused before, with the file unchanged
    return await work();
  } finally {
    await release();
  }
}
const update = (change) =>
  locked(async () => {
    const db = structuredClone(read()),
      result = await change(db);
    fs.writeFileSync(FILE + '.tmp', seal(Buffer.from(JSON.stringify(db))), { mode: 0o600 });
    fs.renameSync(FILE + '.tmp', FILE);
    saved = db;
    savedAt = changedAt();
    return result;
  });

const current = (db) => db.accounts.find((a) => a.id === db.active),
  usable = (a) => !!a?.access && a.scopes.includes(PLAN);
function keep(a, t) {
  a.access = t.access_token;
  a.refresh = t.refresh_token || a.refresh;
  a.expires = Date.now() + t.expires_in * 1000;
  if (t.scope) a.scopes = t.scope.split(' ');
}
function clear(a) {
  for (const k of ['access', 'refresh', 'identity', 'expires']) delete a[k];
  a.scopes = [];
}
let attempt = null, // the sign-in that is open in the browser
  blocked = null; // why the plan stopped answering; requests wait until the user tries again
function view() {
  try {
    const db = read(),
      a = current(db);
    return {
      accounts: db.accounts.map(({ id, email }, i) => ({ id, label: `${email || 'ChatGPT'} · ${i + 1}` })),
      active: db.active,
      signedIn: !!a?.access,
      enabled: usable(a),
      models: a?.models || [],
      model: a?.model,
      small: a?.small,
      blocked,
    };
  } catch {
    return { accounts: [], models: [], error: 'storage' };
  }
}
const post = (route, fields) =>
  fetch(`${AUTH}/api/accounts/oauth/${route}`, {
    method: 'POST',
    body: new URLSearchParams(fields),
    redirect: 'error',
    signal: AbortSignal.timeout(12e3),
  });
async function begin(redirect, id) {
  const { host, accounts } = await update((db) => {
    db.host ||= 'urn:uuid:' + crypto.randomUUID();
    return db;
  });
  const a = accounts.find((x) => x.id === id);
  attempt = { redirect, client: a?.client, state: random(), nonce: random(), verifier: random() };
  return `${AUTH}/api/accounts/authorize?${new URLSearchParams({
    ...(a ? { client_id: a.client } : { client_id: 'dynamic_agent_client', agent_name_hint: 'Kaiwa' }),
    ...(a?.identity && { id_token_hint: a.identity }),
    ...(a?.access && !usable(a) && { prompt: 'consent' }),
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
  if (payload.nonce !== mine.nonce) throw problem('identity');
  return update((db) => {
    let a = db.accounts.find((x) => x.client === client);
    if (a && a.subject !== payload.sub) throw problem('identity');
    if (!a) db.accounts.push((a = { id: crypto.randomUUID(), client, subject: payload.sub }));
    clear(a);
    keep(a, t);
    a.identity = t.id_token;
    a.email = payload.email;
    const enabled = usable(a);
    if (enabled) blocked = null;
    if (enabled || !usable(current(db))) db.active = a.id;
    return enabled;
  });
}
async function access(refused) {
  const fresh = (a) => a.expires > Date.now() + 60e3 && a.access !== refused;
  const now = current(read());
  if (usable(now) && fresh(now)) return now.access;
  const token = await update(async (db) => {
    const a = current(db);
    if (!usable(a)) return null;
    if (fresh(a)) return a.access;
    const r = await post('token', { grant_type: 'refresh_token', client_id: a.client, refresh_token: a.refresh, resource: API }),
      t = await r.json().catch(() => ({}));
    if (r.ok) keep(a, t);
    else if (ENDED.has(t.error?.code || t.error)) clear(a);
    else throw problem('fail', r.status);
    return usable(a) && a.access;
  });
  if (!token) throw problem('signin');
  return token;
}
function failure(error, status) {
  const code = error?.code,
    pause = Object.hasOwn(PAUSES, code) ? PAUSES[code] : null;
  if (pause) blocked = pause;
  return Object.assign(Error(code), { reason: pause || PASSING[status], status: status || 500 });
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
async function loadModels() {
  blocked = null;
  const { active } = read(),
    { models } = await (await request('/models', { signal: AbortSignal.timeout(12e3) })).json();
  const list = models.filter((m) => m.visibility === 'list').map((m) => ({ slug: m.slug, name: m.display_name || m.slug })),
    first = (...slugs) => slugs.find((s) => list.some((m) => m.slug === s));
  await update((db) => {
    const a = db.accounts.find((x) => x.id === active);
    a.models = list;
    a.model = first(a.model, 'gpt-6.1-terra', list[0].slug);
    a.small = first(a.small, 'gpt-6-luna', a.model);
  });
}
// True once for each account, when it can use its plan.
async function welcome() {
  const due = (a) => usable(a) && !a.welcomed && blocked !== 'ineligible';
  if (!due(current(read()))) return false;
  return update((db) => {
    const a = current(db);
    if (!due(a)) return false;
    return (a.welcomed = true);
  });
}
const choose = (wanted) =>
  update((db) => {
    const a = current(db);
    for (const k of ['model', 'small']) if (a.models.some((m) => m.slug === wanted[k])) a[k] = wanted[k];
  });
const signOut = () =>
  update(async (db) => {
    const a = current(db),
      revoke = () =>
        post('revoke', { client_id: a.client, token: a.refresh, token_type_hint: 'refresh_token' }).then(
          (r) => r.ok,
          () => false,
        );
    const revoked = (await revoke()) || (await new Promise((r) => setTimeout(r, 500)).then(revoke));
    clear(a);
    blocked = null;
    return revoked;
  });
// Moves a sign-in that cannot be opened out of the way. False if it opens after all.
const forget = () =>
  locked(() => {
    try {
      read();
      return false;
    } catch {
      unseal(seal(Buffer.from('test'))); // throws if Windows encryption itself is down: then the file may be fine
      fs.renameSync(FILE, `${FILE}.unreadable-${crypto.randomUUID()}`);
      savedAt = attempt = blocked = null;
      return true;
    }
  });
module.exports = { view, begin, finish, request, failure, loadModels, welcome, choose, signOut, forget };
