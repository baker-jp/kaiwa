'use strict';
// A bounded, in-memory support report. Never accept a prompt, URL, model name or error message.
const rows = [], max = 32;
const providers = new Set('claude chatgpt openai anthropic openrouter deepseek gemini groq home ollama studio custom'.split(' '));
const outcomes = new Set('ok empty cut fail net limit auth model signin planLimit ineligible storage TIMEOUT ECONNREFUSED ENOTFOUND ECONNRESET ETIMEDOUT'.split(' '));
const stages = new Set('start state authorize declined code account network timeout grant exchange response library expired keys verify identity storage activate unknown consent ready signout'.split(' '));
const provider = id => providers.has(id) ? id : 'unknown';
let enabled = false;
function enable(on) { enabled = on; if (!on) rows.length = 0; }
function add(event, detail) {
  if (!enabled) return {};
  const row = { at: Math.round(process.uptime() * 1000), event, detail };
  rows.unshift(row);
  if (rows.length > max) rows.pop();
  return row;
}
function login(stage, status) {
  const code = Number.isInteger(status) && status >= 400 && status <= 599 ? ' HTTP ' + status : '';
  require('./dev-monitor.cjs').event(['start','ready','signout'].includes(stage)?'brain':'errors','ChatGPT sign-in',{stage:stages.has(stage)?stage:'unknown',code});
  add('ChatGPT', (stages.has(stage) ? stage : 'unknown') + code);
}
function request(id, light) {
  const row = add(provider(id) + (light ? ' / light' : ' / main'), 'pending');
  const start = performance.now();
  return (why, code, first, tokens) => {
    row.detail = outcomes.has(why) ? why : 'fail';
    if (outcomes.has(code) || (typeof code === 'string' && /^HTTP [45]\d\d$/.test(code))) row.detail += ' ' + code;
    row.ms = Math.round(performance.now() - start);
    if (Number.isFinite(first)) row.first = Math.round(first);
    if (Number.isSafeInteger(tokens)) row.tokens = tokens;
  };
}
function snapshot(id, clear) {
  if (clear) rows.length = 0;
  return { provider: provider(id), node: process.version, uptime: Math.round(process.uptime() * 1000),
    memory: Math.round(process.memoryUsage.rss() / 1048576), rows: rows.slice() };
}
module.exports = { enable, login, request, snapshot };
