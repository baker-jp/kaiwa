'use strict';
// Private to this process. Never include credentials in cfg, status, or a child environment.
const fs = require('fs'), path = require('path'), ip = require('ipaddr.js');
const file = path.join(process.env.KAIWA_DATA || require('./place.cjs')('data'), 'brain-service.json');
const list = {
  claude: { name: 'Claude Code（今のプラン）' },
  chatgpt: { name: 'ChatGPT（今のプラン）', url: 'https://api.openai.com/v1', model: 'gpt-6.1-terra', small: 'gpt-6-luna', optional: true },
  anthropic: { name: 'Anthropic API', url: 'https://api.anthropic.com/v1' },
  openai: { name: 'OpenAI API', url: 'https://api.openai.com/v1' },
  openrouter: { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1' },
  groq: { name: 'Groq', url: 'https://api.groq.com/openai/v1' },
  gemini: { name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  deepseek: { name: 'DeepSeek', url: 'https://api.deepseek.com/v1' },
  ollama: { name: 'Ollama（このパソコンの中）', url: 'http://127.0.0.1:11434/v1', optional: true },
  studio: { name: 'LM Studio（このパソコンの中）', url: 'http://127.0.0.1:1234/v1', optional: true },
  custom: { name: 'ほかのサーバー（OpenAI 形式）', optional: true }
};
const clean = x => typeof x === 'string' ? x.trim() : '';
// Plain http stays inside the home: this computer, the local network, or a private network such as Tailscale.
function near(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (ip.isValid(h)) return ['loopback','private','linkLocal','carrierGradeNat','uniqueLocal'].includes(ip.process(h).range());
  return !h.includes('.') || /\.(?:localhost|local|lan|home|internal|localdomain|home\.arpa|ts\.net)$/.test(h);
}
function address(raw) {
  let text = clean(raw).replace(/\/chat\/completions\/*$/, '');
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(text)) text = (near(new URL('http://' + text).hostname) ? 'http://' : 'https://') + text;
  const u = new URL(text);
  if (u.username || u.password || /[?#]/.test(u.href) ||
      !(u.protocol === 'https:' || (u.protocol === 'http:' && near(u.hostname)))) throw Error();
  return u.href.replace(/\/+$/, '');
}
function candidate(v) {
  const id = v?.id;
  if (typeof id !== 'string' || !Object.hasOwn(list, id)) return { error: '使うAIを選んでください。' };
  if (id === 'claude') return { id };
  let url = list[id].url;
  try { url ||= address(v.url); } catch { return { error: 'このアドレスは使えません。インターネットのサーバーは https、家の中（LAN）のサーバーは http でも大丈夫です。例：http://192.168.1.5:8080/v1' }; }
  const model = clean(v.model), small = clean(v.small) || model;
  if (!model || [model, small].some(x => x.length > 300 || /opus/i.test(x))) return { error: '話すモデルの ID を入れてください（Opus は使えません）。' };
  const prior = saved[id];
  const key = clean(v.key) || (prior?.url === url && !v.clear ? prior.key : '') || '';
  if ((!key && !list[id].optional) || (key && !/^[!-~]+$/.test(key))) return { error: 'API キーを入れてください。' };
  return { id, url, model, small, key };
}
let saved = {}, active = { id: 'claude' };
try {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  saved = data.saved || {};
  active = candidate({ ...saved[data.id], id: data.id });
} catch (e) {
  if (e.code !== 'ENOENT') active = { error: 'つなぐAIの設定を見てください。' };
}
function view() {
  return { id: active.id, list: Object.entries(list).map(([id, base]) => {
    const s = saved[id] || base;
    return { id, ...base, url: base.url || s.url || '', model: s.model || '', small: s.small === s.model ? '' : s.small || '', hasKey: !!s.key };
  }) };
}
function save(s) {
  const next = { ...saved, [s.id]: s };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify({ id: s.id, saved: next }), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
  saved = next;
  active = s;
}
module.exports = { of: () => active, name: () => list[active.id]?.name, view, candidate, save };
