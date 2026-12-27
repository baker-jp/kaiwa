'use strict';
const S = require('./services.cjs'), B = require('./brain.cjs'), { ApiLine } = require('./api.cjs');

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
async function probe(s, role) {
  const start = Date.now(), sys = 'Answer each request briefly in English.';
  const line = s.id === 'claude' ? new B.ClaudeLine(sys, role) : new ApiLine(sys, role, s);
  let first;
  try {
    const r = await line.send([{ type: 'text', text: 'Reply with just the word Hello.' }], t => {
      if (t.trim()) first ??= Date.now() - start;
    });
    if (!r.ok || !r.text?.trim()) return errors[r.why] || errors.fail;
    const speed = first == null ? '' : '最初の言葉まで ' + (first / 1000).toFixed(1) + ' 秒。';
    const { answer, image } = stripes();
    const pic = await line.send([image, { type: 'text', text: 'Name the three stripe colors from left to right. Use only three English color words.' }], null, { test: true }); /* made-up stripes, nothing of his */
    const matched = pic.ok && pic.text.toLowerCase().replace(/[^a-z]+/g,' ').trim() === answer;
    return '文字は大丈夫。' + speed + (matched ? '絵も分かる。' : pic.ok ? '絵は分からないみたい。' : '絵は送れなかった。');
  } finally { line.stop(); }
}
async function handle(q, send, changed) {
  const reply = o => send(200, JSON.stringify(o));
  if (q.method === 'GET') return reply(S.view());
  if (q.method !== 'POST' || !q.headers.origin || q.headers['content-type'] !== 'application/json') return send(403, '{}');
  try {
    let bytes = 0, chunks = [];
    for await (const c of q) {
      if ((bytes += c.length) > 16384) return send(413, '{}');
      chunks.push(c);
    }
    const v = JSON.parse(Buffer.concat(chunks)), s = S.candidate(v);
    if (s.error) return reply({ message: s.error });
    if (v.action === 'test') {
      if (s.id === 'claude' && !B.locateClaude()) return reply({ message: 'Claude Code が見つかりません。入れてサインインするか、ほかのAIを選んでください。' });
      const main = await probe(s, 'sonnet');
      const light = s.id === 'claude' || s.model !== s.small ? await probe(s, 'haiku') : null;
      return reply({ message: light ? '話すモデル：' + main + '\n軽い仕事のモデル：' + light : main });
    }
    if (v.action !== 'save') return send(400, '{}');
    B.switchTo(s);
    changed();
    reply({ view: S.view(), message: S.name() + ' に変えました。' });
  } catch { reply({ message: 'うまくいきませんでした。設定を見てください。' }); }
}
module.exports = { handle, errors };
