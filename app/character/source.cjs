'use strict';
const dns = require('node:dns').promises, https = require('node:https'), net = require('node:net');
const ip = require('ipaddr.js'), robots = require('robots-parser');
const { Parser } = require('htmlparser2');
const agent = 'KaiwaCharacter', maxText = 18000;
const blocked = 'このサイトは、読みこみを許していません。文を貼ってください。';
const decline = () => { throw Error(blocked); };
const limits = /\b(?:noai|noarchive|nosnippet|none|noindex)\b/i;
function article(html) {
  const skip = new Set(['head','nav','footer','script','style','template','form','svg','canvas','iframe','noscript','aside','button']);
  const blocks = /^(p|li|div|br|h[1-6]|section|td|tr|article|main)$/;
  let hidden = 0, text = '', denied = false;
  const parser = new Parser({
    onopentag(name, a) {
      if (name === 'meta' && /^(robots|kaiwacharacter|googlebot)$/i.test(a.name) && limits.test(a.content)) denied = true;
      if (hidden || skip.has(name) || a.hidden != null || a['aria-hidden'] === 'true' || 'data-nosnippet' in a) hidden++;
      else if (blocks.test(name)) text += '\n';
    },
    onclosetag(name) { if (hidden) hidden--; else if (blocks.test(name)) text += '\n'; },
    ontext(s) { if (!hidden) text += s; }
  });
  parser.end(html);
  if (denied) decline();
  return text.split('\n').map(s => s.trim().replace(/[ \t]+/g, ' ')).filter(Boolean).join('\n');
}
// Both requests use the same validated address. Keep the hostname for TLS and
// the Host header. No credentials, redirects, cached connections or subresources.
function request(url, address, signal, max) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      signal, family: 4, agent: false, lookup: (_, opts, done) => done(null, address, 4),
      headers: { 'User-Agent': agent + '/1.0', Accept: 'text/plain, text/html', 'Accept-Encoding': 'identity' }
    }, res => {
      const parts = [];
      let n = 0;
      res.on('error', reject).on('data', chunk => {
        n += chunk.length;
        if (n > max) res.destroy(Error('Page too large'));
        else parts.push(chunk);
      }).on('end', () => resolve({ code: res.statusCode, headers: res.headers, body: Buffer.concat(parts).toString('utf8') }));
    });
    req.on('error', reject);
  });
}
async function page(link, resolve = name => dns.resolve4(name), get = request) {
  const url = new URL(link);
  const host = url.hostname;
  if (link.length > 2048 || url.protocol !== 'https:' || url.username || url.password || url.port ||
      !host.includes('.') || net.isIP(host) || /(?:^|\.)(?:localhost|internal|local|home|lan)\.?$/i.test(host)) decline();
  url.hash = '';
  const rule = new URL('/robots.txt', url);
  if (url.pathname === rule.pathname) decline();
  const addresses = await resolve(host);
  if (!addresses.length || addresses.some(a => !net.isIPv4(a) || ip.parse(a).range() !== 'unicast')) decline();
  const signal = AbortSignal.timeout(12000);
  const read = (u, max) => get(u, addresses[0], signal, max);
  const policy = await read(rule, 512000);
  if (policy.code === 200) {
    if (!/^text\/plain\b/i.test(policy.headers['content-type']) || policy.body.includes('\uFFFD')) decline();
    const rules = robots(rule.href, policy.body);
    if (!rules.isAllowed(url.href, agent)) decline();
    const delay = rules.getCrawlDelay(agent);
    if (delay > 5) decline();
    if (delay > 0) await require('node:timers/promises').setTimeout(delay * 1000);
  } else if (![404, 410].includes(policy.code)) decline();
  const { code, headers, body } = await read(url, 1500000);
  const type = headers['content-type'] || '';
  if (code !== 200 || limits.test(headers['x-robots-tag']) || !/^text\/(?:plain|html)\b/i.test(type) ||
      /charset=(?!["']?utf-?8)/i.test(type) || body.includes('\uFFFD')) decline();
  return (/^text\/html/i.test(type) ? article(body) : body.trim()).slice(0, maxText);
}
module.exports = { page, maxText, blocked };
