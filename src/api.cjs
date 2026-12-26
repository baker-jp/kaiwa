'use strict';
// One conversation with an AI service, used exactly like a line to Claude Code (see Line in brain.cjs): send() streams the answer, cancel() cuts it off.
const S = require('./services.cjs'),
  { tokens } = require('./mind.cjs');
const why = (e) =>
  e.status === 401 || e.status === 403
    ? 'auth'
    : e.status === 402 || e.status === 429
      ? 'limit'
      : e.status === 404 || e.status === 400
        ? 'model'
        : e.status
          ? 'fail'
          : 'net';
// She has to answer at once, so thinking is turned off, or down as far as the model allows. What a model accepts is remembered.
const CALM = [{ reasoning_effort: 'none' }, { reasoning_effort: 'minimal' }, { reasoning_effort: 'low' }, {}],
  calm = new Map();
class ApiLine {
  constructor(sys, role, { search = false, spent = null } = {}) {
    this.sys = sys;
    this.model = role;
    this.search = search;
    this.spent = spent;
    this.service = S.of('brain');
    this.name = role === 'haiku' ? this.service.small : this.service.model;
    this.past = [];
    this.turns = 0;
    this.job = null;
    this.dead = false;
    this.wait = Promise.resolve();
  }
  async send(content, on, who = {}) {
    // one at a time, in order
    const before = this.wait;
    let done;
    this.wait = new Promise((r) => {
      done = r;
    });
    await before;
    if (this.dead || who.dead) {
      done();
      return { ok: false, why: this.dead ? 'fail' : 'cut' };
    }
    this.turns++;
    const at = Date.now(),
      stop = new AbortController(),
      j = { text: '', stop, cut: false };
    this.job = who.job = j;
    const last = this.past.at(-1);
    if (last?.role === 'user') last.content = [...last.content, ...content];
    else this.past.push({ role: 'user', content }); // two in a row happen when an answer was cut off before it began
    const late = setTimeout(() => stop.abort(), 30e3),
      hear = (t) => {
        j.text += t;
        if (!j.cut) on?.(clean(j.text));
      };
    let out;
    try {
      const u =
          this.service.id === 'chatgpt'
            ? await this.plan(stop.signal, hear)
            : this.service.id === 'anthropic'
              ? await this.claude(stop.signal, hear)
              : await this.open(stop.signal, hear),
        text = clean(j.text),
        o = u.out ?? tokens(text),
        all = u.all ?? tokens(this.sys) + this.past.reduce((n, m) => n + m.content.reduce((k, c) => k + (c.text ? tokens(c.text) : 300), 0), 0);
      if (this.spent) {
        this.spent.n++;
        this.spent.again += u.again || 0;
        this.spent.fresh += all - (u.again || 0);
        this.spent.out += o;
      }
      out = j.cut
        ? { ok: false, why: 'cut', text }
        : { ok: !!text, why: text ? undefined : 'fail', text, out: o, total: all + o, ms: Date.now() - at };
    } catch (e) {
      out = { ok: false, why: j.cut ? 'cut' : e.reason || why(e), text: clean(j.text) };
      if (!j.cut) {
        this.dead = true;
        if (process.env.KAIWA_TRACE) console.log('service', e.status || '', this.service.id === 'chatgpt' ? out.why : e.message);
      }
    }
    clearTimeout(late);
    if (clean(j.text)) this.past.push({ role: 'assistant', content: [{ type: 'text', text: clean(j.text) }] });
    this.job = null;
    done();
    return out;
  }
  async claude(signal, hear) {
    // Anthropic, through its own library
    const A = require('@anthropic-ai/sdk'),
      old = /haiku-4|sonnet-4-5/.test(this.name),
      messages = this.past.map((m, i) =>
        i === this.past.length - 1
          ? { ...m, content: m.content.map((c, k) => (k === m.content.length - 1 ? { ...c, cache_control: { type: 'ephemeral' } } : c)) }
          : m,
      );
    const s = new A({ apiKey: this.service.key }).messages.stream(
      {
        model: this.name,
        max_tokens: 4096,
        system: [{ type: 'text', text: this.sys, cache_control: { type: 'ephemeral' } }],
        messages,
        ...(old ? {} : { output_config: { effort: 'low' } }),
        ...(/haiku-5/.test(this.name) ? { thinking: { type: 'disabled' } } : {}),
        ...(this.search ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2 }] } : {}),
      },
      { signal },
    );
    s.on('text', hear);
    const u = (await s.finalMessage()).usage,
      again = u.cache_read_input_tokens || 0;
    return { again, all: u.input_tokens + (u.cache_creation_input_tokens || 0) + again, out: u.output_tokens };
  }
  async plan(signal, hear) {
    const session = require('./chatgpt-session.cjs'),
      { createParser } = require('eventsource-parser');
    const id = this.service.plan.active;
    const input = this.past.map(({ role, content }) => ({
      role,
      content:
        role === 'assistant'
          ? content.map((c) => c.text).join('\n')
          : content.map((c) =>
              c.text != null
                ? { type: 'input_text', text: c.text }
                : { type: 'input_image', image_url: 'data:' + c.source.media_type + ';base64,' + c.source.data },
            ),
    }));
    const r = await session.api(id, '/responses', {
      method: 'POST',
      signal,
      body: JSON.stringify({ model: this.name, instructions: this.sys, input, stream: true, store: false }),
    });
    if (!r.ok) throw session.failure(id, r.status, (await r.json().catch(() => ({}))).error);
    let usage;
    const parser = createParser({
      onEvent: ({ data }) => {
        if (data === '[DONE]') return;
        const event = JSON.parse(data);
        if (event.type === 'response.output_text.delta') hear(event.delta);
        if (['error', 'response.failed', 'response.incomplete'].includes(event.type))
          throw session.failure(id, 0, event.response?.error || event.error || event);
        if (event.type === 'response.completed') {
          const u = event.response.usage || {};
          usage = { all: u.input_tokens, out: u.output_tokens, again: u.input_tokens_details?.cached_tokens };
        }
      },
    });
    const decoder = new TextDecoder();
    for await (const chunk of r.body) {
      parser.feed(decoder.decode(chunk, { stream: true }));
      if (usage) return usage;
    }
    throw session.failure(id, 0);
  }
  async open(signal, hear) {
    // everything that speaks the OpenAI way
    const { url } = this.service,
      key = url + this.name,
      messages = [
        { role: 'system', content: this.sys },
        ...this.past.map((m) => ({
          role: m.role,
          content: m.content.every((c) => c.text != null)
            ? m.content.map((c) => c.text).join('\n')
            : m.content.map((c) =>
                c.text != null
                  ? { type: 'text', text: c.text }
                  : { type: 'image_url', image_url: { url: `data:${c.source.media_type};base64,${c.source.data}` } },
              ),
        })),
      ];
    if (this.service.id === 'openrouter' && /claude/.test(this.name))
      // the AI rereads old words for a tenth of the price, but has to be told what to keep
      for (const m of [messages[0], messages.at(-1)]) {
        if (typeof m.content === 'string') m.content = [{ type: 'text', text: m.content }];
        m.content.at(-1).cache_control = { type: 'ephemeral' };
      }
    let r;
    for (let i = calm.get(key) ?? 0; i < CALM.length; i++) {
      r = await fetch(url + '/chat/completions', {
        method: 'POST',
        signal,
        headers: { ...S.auth(this.service), 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.name,
          messages,
          stream: true,
          stream_options: { include_usage: true },
          ...CALM[i],
          ...(this.search ? { plugins: [{ id: 'web' }] } : {}),
        }),
      });
      if (r.ok) {
        calm.set(key, i);
        break;
      }
      if (r.status !== 400 && r.status !== 422) break;
    }
    if (!r.ok) throw Object.assign(Error((await r.text().catch(() => '')).slice(0, 300)), { status: r.status });
    const read = new TextDecoder();
    let b = '',
      u = {};
    for await (const d of r.body) {
      b += read.decode(d, { stream: true });
      let i;
      while ((i = b.indexOf('\n')) >= 0) {
        const l = b.slice(0, i).trim();
        b = b.slice(i + 1);
        if (!l.startsWith('data:') || l.endsWith('[DONE]')) continue;
        let m;
        try {
          m = JSON.parse(l.slice(5));
        } catch {
          continue;
        }
        if (m.error) throw Object.assign(Error(m.error.message), { status: +m.error.code || 500 });
        if (m.usage) u = { all: m.usage.prompt_tokens, out: m.usage.completion_tokens, again: m.usage.prompt_tokens_details?.cached_tokens };
        const t = m.choices?.[0]?.delta?.content;
        if (t) hear(t);
      }
    }
    return u;
  }
  cancel() {
    const j = this.job;
    if (!j || j.cut) return;
    j.cut = true;
    j.stop.abort();
  }
  stop() {
    this.cancel();
    this.dead = true;
  }
}
const clean = (t) => t.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trimStart(); // some open models think out loud
module.exports = { ApiLine };
