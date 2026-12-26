'use strict';
// Sign in with ChatGPT for local open-source clients. Credentials stay in the Node process and the protected local store.
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  { execFileSync } = require('node:child_process'),
  lock = require('proper-lockfile');
const ISSUER = 'https://auth.openai.com',
  RESOURCE = 'https://api.openai.com/v1',
  REGISTER = 'dynamic_agent_client',
  DIRECT = 'chatgpt.tokens.use.direct',
  SCOPES = 'openid profile email offline_access resource.invoke ' + DIRECT;
const random = () => crypto.randomBytes(32).toString('base64url');
const problem = (reason, status = 401) => Object.assign(Error(reason), { reason, status });

// Windows DPAPI binds the encrypted file to the current Windows user. Only stdin carries the payload.
function protect(bytes, decode = false) {
  if (process.platform !== 'win32') return bytes;
  const exe = path.join(process.env.WINDIR, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const script = [
    "$ErrorActionPreference='Stop'",
    'Add-Type -AssemblyName System.Security',
    '$b=[Convert]::FromBase64String([Console]::In.ReadToEnd())',
    '$r=[Security.Cryptography.ProtectedData]::' +
      (decode ? 'Unprotect' : 'Protect') +
      '($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Write([Convert]::ToBase64String($r))',
  ].join(';');
  return Buffer.from(
    execFileSync(exe, ['-NoProfile', '-NonInteractive', '-Command', script], {
      input: bytes.toString('base64'),
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    }).toString(),
    'base64',
  );
}

function store(directory) {
  const file = path.join(directory, 'chatgpt.session');
  let cached, stamp;
  function read() {
    const time = fs.statSync(file, { throwIfNoEntry: false, bigint: true })?.mtimeNs;
    if (cached && time === stamp) return cached;
    cached = time == null ? { accounts: [] } : JSON.parse(protect(fs.readFileSync(file), true).toString());
    stamp = time;
    return cached;
  }
  async function update(fn) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const release = await lock.lock(file, { realpath: false, stale: 60000, retries: { retries: 55, minTimeout: 100, maxTimeout: 500 } });
    try {
      const db = structuredClone(read());
      const result = await fn(db);
      const temp = file + '.' + random() + '.tmp';
      try {
        fs.writeFileSync(temp, protect(Buffer.from(JSON.stringify(db))), { flag: 'wx', mode: 0o600 });
        fs.renameSync(temp, file);
        stamp = fs.statSync(file, { bigint: true }).mtimeNs;
        cached = db;
      } finally {
        fs.rmSync(temp, { force: true });
      }
      return result;
    } finally {
      await release();
    }
  }
  return { read, update };
}

const current = (db) => db.accounts.find((a) => a.id === db.active);
function session(directory, request = fetch) {
  const db = store(directory);
  let pending,
    jwks,
    generation = 0;
  const form = (route, fields) =>
    request(ISSUER + '/api/accounts/oauth/' + route, {
      method: 'POST',
      body: new URLSearchParams(fields),
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
  function view() {
    try {
      const data = db.read(),
        a = current(data);
      return {
        accounts: data.accounts.map(({ id, email }, i) => ({ id, label: (email || 'ChatGPT') + ' · ' + (i + 1) })),
        active: a?.id,
        signedIn: !!a?.access,
        enabled: !!a?.access && a.scopes.includes(DIRECT),
        models: a?.models || [],
        model: a?.model,
        small: a?.small,
        blocked: blocked.get(a?.id),
      };
    } catch {
      return { accounts: [], error: 'storage' };
    }
  }
  async function begin(redirect, id) {
    const attemptId = ++generation;
    const data = await db.update((d) => {
      d.host ||= 'urn:uuid:' + crypto.randomUUID();
      return d;
    });
    if (attemptId !== generation) throw problem('state');
    const a = id && data.accounts.find((x) => x.id === id);
    if (id && !a) throw problem('account');
    const state = random(),
      nonce = random(),
      verifier = random();
    pending = { state, nonce, verifier, redirect, account: a, until: Date.now() + 600000, attemptId };
    const p = new URLSearchParams({
      client_id: a?.client || REGISTER,
      ...(a ? {} : { agent_name_hint: 'Kaiwa' }),
      ...(a?.identity ? { id_token_hint: a.identity } : {}),
      ...(a?.access && !a.scopes.includes(DIRECT) ? { prompt: 'consent' } : {}),
      ext_agent_host_id: data.host,
      response_type: 'code',
      redirect_uri: redirect,
      scope: SCOPES,
      resource: RESOURCE,
      state,
      nonce,
      code_challenge_method: 'S256',
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
    });
    return ISSUER + '/api/accounts/authorize?' + p;
  }
  function tokens(a, t) {
    if (!t.access_token || !(Number(t.expires_in) > 0) || t.token_type?.toLowerCase() !== 'bearer') throw problem('grant');
    a.access = t.access_token;
    a.refresh = t.refresh_token || a.refresh;
    a.expires = Date.now() + Number(t.expires_in) * 1000;
    if (typeof t.scope === 'string') a.scopes = t.scope.split(/\s+/);
  }
  function clear(a) {
    delete a.access;
    delete a.refresh;
    delete a.identity;
    delete a.expires;
    a.scopes = [];
  }
  async function finish(params) {
    const attempt = pending;
    if (!attempt || attempt.until < Date.now() || params.get('state') !== attempt.state) throw problem('state');
    pending = null;
    if (params.has('error')) throw problem('declined');
    const { account, redirect, nonce, verifier } = attempt;
    const client = params.get('client_id') || account?.client,
      code = params.get('code');
    if (!code || !client || client === REGISTER || (account && client !== account.client)) throw problem('account');
    const reply = await form('token', {
      grant_type: 'authorization_code',
      client_id: client,
      code,
      code_verifier: verifier,
      redirect_uri: redirect,
      resource: RESOURCE,
    });
    if (!reply.ok) throw problem('exchange');
    const t = await reply.json();
    const { createRemoteJWKSet, jwtVerify, customFetch } = await import('jose');
    jwks ||= createRemoteJWKSet(new URL(ISSUER + '/.well-known/jwks.json'), { [customFetch]: request });
    const { payload } = await jwtVerify(t.id_token, jwks, {
      algorithms: ['RS256'],
      issuer: ISSUER,
      audience: client,
      requiredClaims: ['exp', 'sub', 'nonce', 'iat'],
    });
    if (!payload.sub || payload.nonce !== nonce || (payload.azp && payload.azp !== client) || (account && account.subject !== payload.sub))
      throw problem('identity');
    return db.update((data) => {
      if (attempt.attemptId !== generation || attempt.until < Date.now()) throw problem('state');
      const existing = data.accounts.find((x) => x.client === client);
      if (existing && existing.subject !== payload.sub) throw problem('identity');
      const a = existing || { id: crypto.randomUUID(), client, subject: payload.sub };
      clear(a);
      tokens(a, t);
      a.identity = t.id_token;
      a.email = payload.email;
      if (!existing) data.accounts.push(a);
      data.active = a.id;
      blocked.delete(a.id);
      const enabled = a.scopes.includes(DIRECT),
        welcome = enabled && !a.welcomed;
      if (enabled) a.welcomed = true;
      return { enabled, welcome, id: a.id };
    });
  }
  async function access(id, stale) {
    const a = current(db.read());
    if (!a || a.id !== id || !a.access || !a.scopes.includes(DIRECT)) throw problem('signin');
    const fresh = (x) => x.expires > Date.now() + 60000 && x.access !== stale;
    if (fresh(a)) return a.access;
    const value = await db.update(async (data) => {
      const x = current(data);
      if (!x || x.id !== id || !x.access || !x.scopes.includes(DIRECT)) return;
      if (fresh(x)) return x.access;
      if (!x.refresh) {
        clear(x);
        return;
      }
      const r = await form('token', { grant_type: 'refresh_token', client_id: x.client, refresh_token: x.refresh, resource: RESOURCE });
      const t = await r.json();
      if (!r.ok) {
        if (
          [
            'invalid_grant',
            'invalid_refresh_token',
            'token_expired',
            'refresh_token_expired',
            'refresh_token_invalidated',
            'refresh_token_reused',
          ].includes(t.error?.code || t.error)
        ) {
          clear(x);
          return;
        }
        throw problem('refresh', r.status);
      }
      tokens(x, t);
      if (x.scopes.includes(DIRECT)) return x.access;
    });
    if (!value) throw problem('signin');
    return value;
  }
  const blocked = new Map();
  async function api(id, route, options) {
    if (blocked.has(id) && route === '/responses') throw problem(blocked.get(id), 429);
    let token = await access(id);
    const send = () =>
      request(RESOURCE + route, { ...options, redirect: 'error', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } });
    let r = await send();
    if (r.status === 401) {
      await r.body?.cancel();
      token = await access(id, token);
      r = await send();
    }
    return r;
  }
  async function catalog(id) {
    const r = await api(id, '/models', { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw failure(id, r.status, (await r.json().catch(() => ({}))).error);
    const { models } = await r.json();
    const list = models.filter((m) => m.visibility === 'list' && m.slug).map((m) => ({ slug: m.slug, name: m.display_name || m.slug }));
    if (!list.length) throw problem('catalog', 400);
    await db.update((data) => {
      const a = current(data);
      if (!a || a.id !== id || !a.access) return;
      const has = (name) => list.some((m) => m.slug === name);
      a.models = list;
      if (!has(a.model)) a.model = has('gpt-6.1-terra') ? 'gpt-6.1-terra' : list[0].slug;
      if (!has(a.small)) a.small = has('gpt-6-luna') ? 'gpt-6-luna' : a.model;
    });
  }
  function failure(id, status, error) {
    const code = error?.code;
    const reason =
      code === 'subscription_sharing_usage_limit_exceeded' || status === 429
        ? 'planLimit'
        : code === 'subscription_sharing_user_not_eligible' || status === 403
          ? 'ineligible'
          : status === 401
            ? 'signin'
            : status === 400
              ? 'model'
              : 'unavailable';
    if (reason === 'planLimit' || reason === 'ineligible') blocked.set(id, reason);
    return problem(reason, status || 500);
  }
  async function choose(id, key, slug) {
    await db.update((data) => {
      const a = current(data);
      if (!a || a.id !== id || !['model', 'small'].includes(key) || !a.models.some((m) => m.slug === slug)) throw problem('model', 400);
      a[key] = slug;
    });
  }
  async function signOut(id) {
    generation++;
    pending = null;
    return db.update(async (data) => {
      const a = current(data);
      if (!a || a.id !== id) throw problem('account');
      let revoked = !a.refresh;
      for (let i = 0; !revoked && i < 2; i++) {
        if (i) await new Promise((done) => setTimeout(done, 500));
        const r = await form('revoke', { client_id: a.client, token: a.refresh, token_type_hint: 'refresh_token' }).catch(() => null);
        revoked = r?.status === 200;
        if (r && r.status < 500) break;
      }
      clear(a);
      blocked.delete(id);
      return revoked;
    });
  }
  return {
    view,
    begin,
    finish,
    signOut,
    catalog,
    choose,
    api,
    failure,
    blocked,
    cancel: () => {
      generation++;
      pending = null;
    },
  };
}

const directory = process.env.KAIWA_DATA || path.join(require('./root.cjs'), 'data');
module.exports = { session, ...session(directory) };
