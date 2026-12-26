'use strict';
const session = require('./chatgpt-session.cjs');
const S = require('./services.cjs');

function page(res, text, success = false) {
  res.writeHead(success ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(
    '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Kaiwa</title>' +
      '<style>body{background:#1e1e2e;color:#e9ebf8;font:18px/1.6 system-ui;margin:15vh auto;max-width:30em;padding:2em}h1{color:#f5a3c7;font-size:24px}</style>' +
      '<h1>Kaiwa</h1><p>' +
      text +
      '</p><p>Close this tab and return to Kaiwa.</p></html>',
  );
}

// Only a same-origin form may begin a sign-in. Only the state-bound callback may finish one.
async function handle(req, res, url, port, changed) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  const host = '127.0.0.1:' + port;
  const setup = S.of('brain').id === 'openai' && S.missing() === 'key';
  if (!setup && S.of('brain').id !== 'chatgpt') return page(res, 'Select ChatGPT plan in Kaiwa first.');
  try {
    if (url.pathname === '/auth/start') {
      if (req.method !== 'POST' || req.headers.origin !== 'http://' + req.headers.host) return page(res, 'Start sign-in from Kaiwa settings.');
      const location = await session.begin('http://' + host + '/auth/callback', setup ? session.view().active : url.searchParams.get('account'));
      res.writeHead(303, { Location: location });
      return res.end();
    }
    if (req.method !== 'GET' || req.headers.host !== host) return page(res, 'Unexpected callback address.');
    const { id, welcome, enabled } = await session.finish(url.searchParams);
    if (!enabled) {
      changed('permission');
      return page(res, 'Signed in. Allow plan usage in Kaiwa settings to start talking.');
    }
    if (setup) S.set('brain', { id: 'chatgpt' });
    try {
      await session.catalog(id);
    } catch (e) {
      changed(e.reason || 'catalog', welcome);
      return page(res, 'Signed in. Check the model list or your plan access in Kaiwa settings.');
    }
    changed('connected', welcome);
    page(res, 'Your ChatGPT plan is connected.', true);
  } catch (e) {
    page(res, e.reason === 'declined' ? 'Sign-in cancelled.' : 'Sign-in did not finish. Please try again from Kaiwa settings.');
  }
}

async function action(m) {
  const { active, enabled } = session.view();
  if (!active || active !== m.account) throw Error('account');
  if (m.action === 'signout') return (await session.signOut(active)) ? 'signedOut' : 'localOnly';
  if (!enabled) return 'signin';
  if (m.action === 'reload') {
    await session.catalog(active);
    session.blocked.delete(active);
    return 'loaded';
  }
  if (m.action === 'choose') await session.choose(active, m.key, m.slug);
}
module.exports = { handle, action };
