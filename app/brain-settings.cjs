'use strict';
const diagnostics = require('./diagnostics.cjs');
const S = require('./services.cjs'), B = require('./brain.cjs'), { ApiLine } = require('./api.cjs'), Plan = require('./chatgpt.cjs');

// A fresh challenge with no screen capture, personal context, or answer in the prompt.
function stripes() {
  const { deflateSync, crc32 } = require('zlib'), { randomInt } = require('crypto');
  const colors = { red: [255,0,0], blue: [0,0,255], green: [0,200,0], yellow: [255,255,0], black: [0,0,0], white: [255,255,255] };
  const pool = Object.keys(colors), names = Array.from({ length: 3 }, () => pool.splice(randomInt(pool.length), 1)[0]);
  const int = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
  const chunk = (name, bytes) => {
    const block = Buffer.concat([Buffer.from(name), bytes]);
    return Buffer.concat([int(bytes.length), block, int(crc32(block))]);
  };
  const row = Buffer.concat([Buffer.from([0]), ...names.map(n => Buffer.alloc(96 * 3, Buffer.from(colors[n])))]);
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR', Buffer.concat([int(288), int(144), Buffer.from([8,2,0,0,0])])),
    chunk('IDAT', deflateSync(Buffer.concat(Array(144).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
  return { answer: names.join(' '), image: { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png.toString('base64') } } };
}
const errors = {
  auth: '入れませんでした。キーかサインインを見てください。',
  limit: '使える量か、支払いの設定を見てください。',
  model: '断られました。アドレスとモデルの ID を見てください。',
  net: 'つながりませんでした。アドレスと、サーバーが動いているかを見てください。',
  fail: '返事が最後まで来ませんでした。'
};
const planErrors = {
  signin: 'ChatGPT にサインインして、プランの利用を許可してください。',
  planLimit: 'ChatGPT プランの上限に達しました。設定の「もう一度使う」を押すまで、何も送りません。',
  ineligible: 'このアカウントでは ChatGPT プランを使えません。',
  storage: '保存した ChatGPT のサインインを開けません。もう一度サインインしてください。'
};
async function view() {
  const models = await Plan.models().catch(() => []);
  const v = S.view(), { missing, ...plan } = Plan.view();
  v.list.find(x => x.id === 'chatgpt').plan = { ...plan, models, paused: ['planLimit','ineligible'].includes(missing), problem: planErrors[missing] };
  return v;
}
async function signedIn(q, send, changed) {
  let text;
  try {
    if (await Plan.finish(new URL(q.url, 'http://x').searchParams)) {
      const list = await Plan.models().catch(() => []), now = S.view().list.find(x => x.id === 'chatgpt');
      const pick = id => !list.length || list.includes(id) ? id : list[0];
      B.switchTo(S.candidate({ id: 'chatgpt', model: pick(now.model), small: pick(now.small || now.model) }));
      changed();
      diagnostics.login('ready');
      text = 'ChatGPT プランにつながりました。会話、翻訳、記憶にプランの利用枠を使います。/ You’re using your ChatGPT plan. Conversations, translations and memory use your plan allowance or credits.<p><a href="https://chatgpt.com/settings/usage" style="color:inherit">利用状況 / Manage usage</a>';
    } else {
      diagnostics.login('consent');
      text = 'サインインしましたが、プランの利用が許可されていません。Kaiwa の設定からもう一度試してください。/ Signed in, but plan usage is not allowed yet. Try again from the Kaiwa settings.';
    }
  } catch (e) {
    diagnostics.login(e.reason === 'declined' ? 'declined' : 'unknown', e.status);
    text = e.reason === 'declined' ? 'サインインをやめました。何も変わっていません。/ Sign-in cancelled. Nothing has changed.'
      : 'サインインできませんでした。Kaiwa の設定からもう一度試してください。/ Sign-in did not finish. Try again from the Kaiwa settings.';
  }
  send(200, `<!doctype html><meta name="viewport" content="width=device-width"><title>Kaiwa</title><body style="background:#1e1e2e;color:#e9ebf8;font:18px/1.6 system-ui;margin:15vh auto;max-width:30em;padding:2em"><p>${text}<p>このタブは閉じてください。/ You can close this tab.`, 'text/html; charset=utf-8');
}
async function probe(s, role) {
  const start = Date.now(), sys = 'Answer each request briefly in English.';
  const line = s.id === 'claude' ? new B.ClaudeLine(sys, role) : new ApiLine(sys, role, { ...s, loud: ['custom','ollama','studio'].includes(s.id) });
  let first;
  try {
    const r = await line.send([{ type: 'text', text: 'Reply with just the word Hello.' }], t => {
      if (t.trim()) first ??= Date.now() - start;
    });
    if (!r.ok || !r.text?.trim()) return (errors[r.why] || planErrors[r.why] || errors.fail) + (r.code && errors[r.why] ? '［' + r.code + '］' : '');
    const speed = first == null ? '' : '最初の言葉まで ' + (first / 1000).toFixed(1) + ' 秒。';
    const { answer, image } = stripes();
    const pic = await line.send([image, { type: 'text', text: 'Name the three stripe colors from left to right. Use only three English color words.' }], null, { test: true }); /* made-up stripes, nothing of his */
    const matched = pic.ok && pic.text.toLowerCase().replace(/[^a-z]+/g,' ').trim() === answer;
    return '文字は大丈夫。' + speed + (matched ? '絵も分かる。' : pic.ok ? '絵は分からないみたい。' : '絵は送れなかった。');
  } finally { line.stop(); }
}
async function handle(q, send, changed) {
  const reply = o => send(200, JSON.stringify(o));
  if (q.method === 'GET') return reply(await view());
  if (q.method !== 'POST' || !q.headers.origin || q.headers['content-type'] !== 'application/json') return send(403, '{}');
  try {
    let bytes = 0, chunks = [];
    for await (const c of q) {
      if ((bytes += c.length) > 16384) return send(413, '{}');
      chunks.push(c);
    }
    const v = JSON.parse(Buffer.concat(chunks));
    if (v.action === 'diagnostics') return reply(diagnostics.snapshot(S.of().id, v.clear === true));
    if (v.action === 'signin') {
      let url;
      try { url = Plan.begin(`http://127.0.0.1:${q.socket.localPort}/auth/callback`); }
      catch { diagnostics.login('storage'); return reply({ message: planErrors.storage }); }
      diagnostics.login('start');
      return reply({ url, message: 'ブラウザで続けてください。' });
    }
    if (v.action === 'retry') { Plan.retry(); return reply({ view: await view(), message: 'また話せます。' }); }
    if (v.action === 'signout') {
      const revoked = await Plan.signOut();
      diagnostics.login('signout');
      if (S.of().id === 'chatgpt') { B.switchTo(S.of()); changed(); }
      return reply({ view: await view(), message: revoked ? 'サインアウトしました。' : 'このパソコンではサインアウトしました。ChatGPT の設定でも Kaiwa を外してください。' });
    }
    const probeActive = v.action === 'devProbe';
    if (probeActive && !require('./dev-monitor.cjs').active()) return send(403, '{}');
    const s = probeActive ? S.of() : S.candidate(v);
    if (s.error) return reply({ message: s.error });
    if (probeActive || v.action === 'test') {
      if (s.id === 'claude' && !B.locateClaude()) return reply({ message: 'Claude Code が見つかりません。入れてサインインするか、ほかのAIを選んでください。' });
      const main = await probe(s, 'sonnet');
      const light = s.id === 'claude' || s.model !== s.small ? await probe(s, 'haiku') : null;
      return reply({ message: light ? '話すモデル：' + main + '\n軽い仕事のモデル：' + light : main });
    }
    if (v.action !== 'save') return send(400, '{}');
    B.switchTo(s);
    changed();
    reply({ view: await view(), message: S.name() + ' に変えました。' });
  } catch { reply({ message: 'うまくいきませんでした。設定を見てください。' }); }
}
module.exports = { handle, signedIn, errors, planErrors };
