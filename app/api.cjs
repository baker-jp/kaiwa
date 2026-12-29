'use strict';
const Dev = require('./dev-monitor.cjs');
const { tokens } = require('./mind.cjs'), { daily } = require('./budget.cjs'), Sight = require('./sight.cjs'), Plan = require('./chatgpt.cjs');
const why = status => [401,403].includes(status) ? 'auth' : [402,429].includes(status) ? 'limit'
  : [400,404,422].includes(status) ? 'model' : status ? 'fail' : 'net';
const clean = t => t.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').replace(/<t?h?i?n?k?$/, '').trimStart();
const cache = { type: 'ephemeral' };
function payload(s, model, sys, past, search) {
  if (s.id === 'anthropic') {
    const messages = past.slice(), last = messages.at(-1), content = last.content.slice();
    content[content.length - 1] = { ...content.at(-1), cache_control: cache };
    messages[messages.length - 1] = { ...last, content };
    return { model, stream: true, max_tokens: 4096, messages,
      system: [{ type: 'text', text: sys, cache_control: cache }],
      ...(search && { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2 }] }) };
  }
  if (s.id === 'chatgpt') {
    const part = (role, c) => c.text != null ? { type: role === 'user' ? 'input_text' : 'output_text', text: c.text }
      : { type: 'input_image', image_url: 'data:' + c.source.media_type + ';base64,' + c.source.data };
    return { model, instructions: sys, stream: true, store: false, ...(search && { tools: [{ type: 'web_search' }] }),
      input: past.map(({ role, content }) => ({ role, content: content.map(c => part(role, c)) })) };
  }
  // Keep the prefix stable for automatic caches. Only Claude on OpenRouter needs explicit hints here.
  const messages = [{ role: 'system', content: sys }, ...past.map(({ role, content }) => ({
    role, content: content.every(c => c.text != null) ? content.map(c => c.text).join('\n') :
      content.map(c => c.text != null ? { type: 'text', text: c.text } :
        { type: 'image_url', image_url: { url: 'data:' + c.source.media_type + ';base64,' + c.source.data } })
  }))];
  if (s.id === 'openrouter' && /claude/i.test(model)) {
    for (const m of [messages[0], messages.at(-1)]) {
      if (typeof m.content === 'string') m.content = [{ type: 'text', text: m.content }];
      m.content.at(-1).cache_control = cache;
    }
  }
  return { model, messages, stream: true, ...(search && { plugins: [{ id: 'web' }] }),
    ...(['openai','openrouter','deepseek','groq'].includes(s.id) && { stream_options: { include_usage: true } }) };
}
// What went wrong, in a few letters: the HTTP status, or the network's own code such as ECONNREFUSED.
const detail = e => e.status ? 'HTTP ' + e.status : e.name === 'AbortError' ? 'TIMEOUT' : e.cause?.code || e.code || e.cause?.message || e.name;
function failure(status = 500) { return Object.assign(Error('Service failed'), { status }); }
async function stream(s, body, signal, hear) {
  const anthropic = s.id === 'anthropic', plan = s.id === 'chatgpt';
  const headers = { 'content-type': 'application/json', accept: 'text/event-stream' };
  if (anthropic) Object.assign(headers, { 'x-api-key': s.key, 'anthropic-version': '2023-06-01' });
  else if (s.key) headers.authorization = 'Bearer ' + s.key;
  const r = plan ? await Plan.request('/responses', { method: 'POST', signal, body: JSON.stringify(body) }) : await fetch(s.url + (anthropic ? '/messages' : '/chat/completions'), {
    method: 'POST', headers, signal, redirect: 'error', body: JSON.stringify(body)
  });
  // Never log or forward a service error body. It can contain the credential.
  // Only the connection test of a server of one's own (s.loud) writes its words down, without the key.
  if (!r.ok) {
    if (s.loud) {
      const said = (await r.text().catch(() => '')).slice(0, 2000);
      console.error('[AI] the server said:', (s.key ? said.replaceAll(s.key, '***') : said).slice(0, 300));
    } else await r.body?.cancel();
    throw failure(r.status);
  }
  let buf = '', finished = false;
  const decoder = new TextDecoder(), usage = {};
  for await (const chunk of r.body) {
    buf += decoder.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return usage;
      let m;
      try { m = JSON.parse(data); } catch { throw failure(); }
      if (plan) {
        if (m.type === 'response.output_text.delta') hear(m.delta);
        else if (['error', 'response.failed', 'response.incomplete'].includes(m.type)) throw Plan.failure(m.response?.error || m.error || m);
        else if (m.type === 'response.completed') {
          const u = m.response.usage || {};
          return { all: u.input_tokens, out: u.output_tokens, again: u.input_tokens_details?.cached_tokens };
        }
        continue;
      }
      if (m.error || m.type === 'error') throw failure(Number(m.error?.code) || 500);
      if (anthropic) {
        if (m.type === 'message_stop') return usage;
        const u = m.message?.usage || m.usage;
        if (u?.input_tokens != null) {
          usage.again = u.cache_read_input_tokens || 0;
          usage.stored = u.cache_creation_input_tokens || 0;
          usage.all = u.input_tokens + usage.stored + usage.again;
        }
        if (u?.output_tokens != null) usage.out = u.output_tokens;
        if (m.delta?.type === 'text_delta') hear(m.delta.text);
      } else {
        const c = m.choices?.[0], u = m.usage;
        if (u) Object.assign(usage, { all: u.prompt_tokens, out: u.completion_tokens, again: u.prompt_tokens_details?.cached_tokens });
        if (c?.finish_reason) finished = true;
        if (typeof c?.delta?.content === 'string') hear(c.delta.content);
      }
    }
  }
  if (!finished) throw failure();
  return usage;
}
class ApiLine {
  #service;
  constructor(sys, model, service, search = false, spent = null, note = null) {
    this.sys = sys;
    this.model = model;
    this.#service = service;
    this.search = search;
    this.spent = spent;
    this.note = note;
    this.past = [];
    this.turns = 0;
    this.job = null;
    this.dead = false;
    this.wait = Promise.resolve();
  }
  async send(content, on, who = {}) {
    if (!who.test) content = Sight.clean(content);
    const before = this.wait;
    let done;
    this.wait = new Promise(r => { done = r; });
    await before;
    const s = this.#service;
    if (this.dead || who.dead || s.error || (this.search && !['chatgpt','anthropic','openrouter'].includes(s.id))) {
      done();
      return { ok: false, why: who.dead ? 'cut' : 'fail' };
    }
    // The daily limit counts here as well: first the light model and no pictures unless he asked, then nothing.
    const level = daily.level;
    if (level === 2 || (level && !who.imageAsked && content.some(x => x.type === 'image'))) {
      done();
      return { ok: false, why: 'limit' };
    }
    const light = this.model === 'haiku' || level > 0;
    const report = require('./diagnostics.cjs').request(s.id, light);
    let inspected, cost;
    this.turns++;
    const at = Date.now(), stop = new AbortController(), j = this.job = who.job = { text: '', stop, cut: false };
    const late = setTimeout(() => stop.abort(), who.ms || 30000);
    try {
      const last = this.past.at(-1);
      if (last?.role === 'user') last.content = [...last.content, ...content];
      else this.past.push({ role: 'user', content });
      const body = payload(s, light ? s.small : s.model, this.sys, this.past, this.search);
      inspected=Dev.request(s.id,light?s.small:s.model,light,content,this.sys,s.key,who.id,body);
      const u = await stream(s, body, stop.signal, t => {
        j.text += t;
        if (s.key && j.text.includes(s.key)) { j.text = ''; throw failure(); }
        if (!j.cut && clean(j.text)) on?.(clean(j.text));
      });
      const text = clean(j.text);
      if (j.cut || !text) {
        inspected?.({why:j.cut?'cut':'empty'},j.start); report(j.cut ? 'cut' : 'empty', null, j.start);
        return { ok: false, why: j.cut ? 'cut' : 'fail', text };
      }
      const out = u.out ?? tokens(text), all = u.all ?? tokens(this.sys) +
        this.past.reduce((n,m) => n + m.content.reduce((k,c) => k + (c.text != null ? tokens(c.text) : 300), 0), 0);
      if (this.spent) {
        this.spent.n++;
        this.spent.again += u.again || 0;
        this.spent.fresh += all - (u.again || 0);
        this.spent.out += out;
        cost = this.note?.(this, [all - (u.again || 0) - (u.stored || 0), u.stored || 0, u.again || 0, out], s.id === 'anthropic' ? (light ? s.small : s.model) : '');
      }
      inspected?.({ok:true,text,total:all+out},j.start,cost); report('ok', null, j.start, all + out);
      return { ok: true, text, out, total: all + out, ms: Date.now() - at };
    } catch (e) {
      if (j.cut) { inspected?.({why:'cut'},j.start); report('cut', null, j.start); return { ok: false, why: 'cut', text: clean(j.text) }; }
      this.dead = true;
      const code = detail(e);
      if(!e.status && !e.reason)Dev.error(e,'Transport error');
      inspected?.({why:e.reason||why(e.status),code},j.start); report(e.reason || why(e.status), code, j.start);
      if (!e.reason) console.error(new Date().toISOString(), '[AI]', s.id, s.url, light ? s.small : s.model, code);
      return { ok: false, why: e.reason || why(e.status), code, text: clean(j.text) };
    } finally {
      clearTimeout(late);
      const text = clean(j.text);
      if (text) this.past.push({ role: 'assistant', content: [{ type: 'text', text }] });
      this.job = null;
      done();
    }
  }
  cancel() {
    if (!this.job) return;
    this.job.cut = true;
    this.job.stop.abort();
  }
  stop() { this.dead = true; this.cancel(); }
}
module.exports = { ApiLine };
