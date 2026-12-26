'use strict';
// Which AI, speech recognition and voice are used. Choices are in data/services.json, API keys in data/keys.json (or .env). Keys are never sent to the page.
const fs = require('fs'),
  path = require('path'),
  ROOT = require('./root.cjs');
const DATA = process.env.KAIWA_DATA || path.join(ROOT, 'data');
const OPENAI = 'https://api.openai.com/v1',
  GROQ = 'https://api.groq.com/openai/v1';
// model talks, small does the quiet jobs: corrections, memory, translation
const LIST = {
  brain: {
    openrouter: {
      name: 'OpenRouter',
      url: 'https://openrouter.ai/api/v1',
      model: 'anthropic/claude-sonnet-5.6',
      small: 'anthropic/claude-haiku-5.5',
    },
    anthropic: { name: 'Anthropic API (Claude)', model: 'claude-sonnet-5-6', small: 'claude-haiku-5-5' },
    claude: { name: 'Claude Code (your own sign-in)', keyless: true, fixed: true },
    chatgpt: { name: 'ChatGPT plan', keyless: true, fixed: true },
    openai: { name: 'OpenAI API (API key)', url: OPENAI, model: 'gpt-6.1-terra', small: 'gpt-6-luna' },
    gemini: { name: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: '', small: '' },
    groq: { name: 'Groq (free plan available)', url: GROQ, model: 'openai/gpt-oss-120b', small: 'openai/gpt-oss-20b' },
    ollama: { name: 'Ollama (on this computer)', url: 'http://127.0.0.1:11434/v1', model: '', small: '', keyless: true },
    custom: { name: 'Another OpenAI-compatible server', url: '', model: '', small: '', keyless: true, ownUrl: true },
  },
  ears: {
    none: { name: 'This computer only (free)', keyless: true, fixed: true },
    groq: { name: 'This computer + Groq (free plan available)', url: GROQ, model: 'whisper-large-v3-turbo' },
    openai: { name: 'This computer + OpenAI', url: OPENAI, model: 'whisper-1' },
    custom: { name: 'This computer + another OpenAI-compatible server', url: '', model: 'whisper-1', keyless: true, ownUrl: true },
  },
  voice: {
    auto: { name: 'Automatic: AivisSpeech or VOICEVOX, else the browser', keyless: true, fixed: true },
    engine: { name: 'AivisSpeech or VOICEVOX at an address', url: 'http://127.0.0.1:10101', keyless: true, ownUrl: true, fixed: true },
    browser: { name: 'Browser voice', keyless: true, fixed: true },
    openai: { name: 'OpenAI', url: OPENAI, model: 'gpt-4o-mini-tts', voice: 'alloy' },
    custom: { name: 'Another OpenAI-compatible server', url: '', model: 'tts-1', voice: 'alloy', keyless: true, ownUrl: true },
  },
};
const FIRST = { brain: 'openrouter', ears: 'none', voice: 'auto' },
  ENV = {
    openrouter: 'OPENROUTER_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY',
    openai: 'OPENAI_API_KEY',
    gemini: 'GEMINI_API_KEY',
    groq: 'GROQ_API_KEY',
  };
const read = (f) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
  } catch {
    return {};
  }
};
const write = (f, x) => {
  fs.mkdirSync(DATA, { recursive: true });
  const p = path.join(DATA, f);
  fs.writeFileSync(p + '.tmp', JSON.stringify(x, null, 1), { mode: 0o600 });
  fs.renameSync(p + '.tmp', p);
};
let picked = null,
  keys = null;
const load = () => {
  picked ||= read('services.json');
  keys ||= read('keys.json');
};
const keyName = (group, id) => (id === 'custom' ? 'custom.' + group : id); // a custom server has a key of its own; the known ones share theirs
function of(group) {
  load();
  const g = picked[group] || {},
    id = process.env.KAIWA_CLAUDE && group === 'brain' ? 'claude' : LIST[group][g.id] ? g.id : FIRST[group],
    base = LIST[group][id],
    own = g[id] || {};
  const v = (k) => own[k] || base[k] || '';
  if (id === 'chatgpt') {
    const plan = require('./chatgpt-session.cjs').view();
    return { id, name: base.name, model: plan.model || '', small: plan.small || '', plan };
  }
  return {
    id,
    name: base.name,
    url: (base.ownUrl ? v('url') : base.url || '').replace(/\/+$/, ''),
    model: v('model'),
    small: v('small') || v('model'),
    voice: v('voice'),
    only: !!own.only,
    key: keys[keyName(group, id)] || process.env[ENV[id]] || '',
  };
}
function missing() {
  // why the brain cannot be used yet, or null
  const s = of('brain'),
    b = LIST.brain[s.id];
  if (s.id === 'claude') return null;
  if (s.id === 'chatgpt') {
    if (!s.plan.enabled) return 'signin';
    if (s.plan.blocked) return s.plan.blocked;
    return s.model && s.small ? null : 'catalog';
  }
  if (!b.keyless && !s.key) return 'key';
  if (s.id !== 'anthropic' && !s.url) return 'url';
  return s.model ? null : 'model';
}
function set(group, v) {
  load();
  if (!LIST[group]) return;
  const g = (picked[group] ||= {});
  if (LIST[group][v.id]) g.id = v.id;
  const id = of(group).id,
    own = (g[id] ||= {});
  for (const k of ['url', 'model', 'small', 'voice']) if (typeof v[k] === 'string') own[k] = v[k].trim().slice(0, 300);
  if (typeof v.only === 'boolean') own.only = v.only;
  if (own.url && !/^https?:\/\//i.test(own.url)) own.url = '';
  if (typeof v.key === 'string') {
    keys[keyName(group, id)] = v.key.trim();
    write('keys.json', keys);
  }
  write('services.json', picked);
}
const auth = (s) => (s.key ? { authorization: 'Bearer ' + s.key } : {});
function view() {
  return Object.fromEntries(
    Object.keys(LIST).map((g) => {
      const { key, ...s } = of(g),
        b = LIST[g][s.id];
      return [
        g,
        {
          ...s,
          hasKey: !!key,
          keyless: !!b.keyless,
          ownUrl: !!b.ownUrl,
          fixed: !!b.fixed,
          list: Object.entries(LIST[g])
            .filter(([id]) => id !== 'claude' || s.id === 'claude' || require('./brain.cjs').locate())
            .map(([id, x]) => [id, x.name]),
        },
      ];
    }),
  );
}
async function models() {
  // names to choose from; an empty list only means that you have to type the name
  const s = of('brain');
  if (s.id === 'chatgpt') return [];
  if (s.id === 'claude' || (!s.key && !LIST.brain[s.id].keyless)) return [];
  if (s.id === 'anthropic') {
    const l = [];
    for await (const m of new (require('@anthropic-ai/sdk'))({ apiKey: s.key }).models.list()) l.push(m.id);
    return l;
  }
  if (!s.url) return [];
  const r = await fetch(s.url + '/models', { headers: auth(s), signal: AbortSignal.timeout(8000) });
  return r.ok ? ((await r.json()).data || []).map((m) => String(m.id).replace(/^models\//, '')).sort() : [];
}
module.exports = { of, set, missing, view, models, auth };
