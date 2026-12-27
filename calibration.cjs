'use strict';
// Setup only. No microphone frames, transcripts or prompts enter the call.
const fs = require('fs'), path = require('path'), F = require('./flow.cjs'), { core } = require('./print.cjs');
const prompts = [
  ['en', 'I went for a walk this morning.'],
  ['en', 'Can we talk about the weekend?'],
  ['ja', '今日はいい天気だね。'],
  ['ja', '明日は友達と映画を見るよ。'],
  ['mix', '今日はちょっと busy だったよ。']
];
const clean = s => F.smooth(s.normalize('NFKC')).toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '')
  .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
// Normalized character edits work with unspaced Japanese and code switching.
function match(expected, heard) {
  const a = [...clean(expected)], b = [...clean(heard)];
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]++;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(above + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = above;
    }
  }
  return a.length ? Math.round(100 * (1 - row[b.length] / Math.max(a.length, b.length))) : 0;
}
const round = n => Math.round(n * 100) / 100;
async function fit(rows, defaults, current) {
  const jp = rows.filter(r => r.kind === 'ja');
  const good = jp.filter(r => match(r.expected, r.first.text) >= 80 && Number.isFinite(r.first.sure));
  const useful = jp.filter(r => r.second && match(r.expected, r.second) > match(r.expected, r.first.text) + 10);
  // Don't wait longer for another model. Trust good first readings down to the
  // speaker's observed floor, keeping any range in which the second helped.
  const floor = good.length ? round(Math.min(...good.map(r => r.first.sure)) - .02) : 0;
  const review = Math.min(defaults.review, Math.max(-.35, floor, ...useful.map(r => Math.ceil(r.first.sure * 100) / 100)));
  const unsure = Math.min(defaults.unsure, Math.max(-.45, floor));
  const replay = async profile => {
    const results = [];
    for (const row of rows) {
      const { text } = await row.replay(profile);
      results.push({ text, score: match(row.expected, text) });
    }
    return { profile, results, score: results.reduce((sum, r) => sum + r.score, 0) };
  };
  const before = await replay(current);
  let best = before;
  // English fragments and full sentences share the existing acceptance bar.
  // Reuse local decodes while testing it. Avoid sacrificing one language for another.
  for (const prefer of useful.length ? [false, true] : [false]) {
    for (const english of [defaults.english, -.24, -.16, -.28, -.12, -.30, -.08]) {
      const candidate = await replay({ english, prefer, unsure, review });
      if (candidate.results.some((r, i) => r.score < before.results[i].score)) continue;
      if (candidate.score > best.score || (best === before && !prefer && english === defaults.english)) best = candidate;
    }
  }
  const percent = r => Math.round(r.score / rows.length);
  return {
    saved: { profile: best.profile, previous: current, before: percent(before), after: percent(best) },
    lines: rows.map((r, i) => ({ expected: r.expected, before: before.results[i].text, after: best.results[i].text,
      first: r.first.text, sure: round(r.first.sure), match: match(r.expected, r.first.text) }))
  };
}

class Calibration {
  constructor(dir, ears) {
    this.ears = ears;
    this.dir = path.join(dir, 'voice-samples');
    this.file = path.join(dir, 'hearing.json');
    this.seen = path.join(dir, 'voice-setup-seen');
    try { this.saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.saved = null; }
    this.profile = ears.tune(this.saved?.profile);
  }
  state() {
    return { prompts, first: !this.saved && !fs.existsSync(this.seen), saved: this.saved,
      english: this.ears.hasEn(), second: this.ears.hasTwo(), kept: this.files().some(f => fs.existsSync(f)) };
  }
  files() { return prompts.map((_, i) => path.join(this.dir, 'line-' + (i + 1) + '.wav')); }
  remove() {
    for (const file of this.files()) fs.rmSync(file, { force: true });
    try { fs.rmdirSync(this.dir); } catch (e) { if (!['ENOENT', 'ENOTEMPTY'].includes(e.code)) throw e; }
  }
  async run(body) {
    if (body.action === 'skip' || body.action === 'delete') {
      fs.writeFileSync(this.seen, '');
      if (body.action === 'delete') {
        this.remove();
        fs.rmSync(this.file, { force: true });
        fs.rmSync(this.file + '.tmp', { force: true });
        this.profile = this.ears.tune();
        this.saved = null;
      }
      return this.state();
    }
    if (body.action !== 'measure' || !Array.isArray(body.clips) || body.clips.length !== prompts.length) throw Error();
    const rows = [];
    for (const [i, clip] of body.clips.entries()) {
      const { expected, pcm } = clip;
      if (typeof expected !== 'string' || expected.length > 100 || clean(expected).length < 3 || typeof pcm !== 'string') throw Error();
      const b = Buffer.from(pcm, 'base64'), n = b.length / 2;
      if (!Number.isInteger(n) || n < this.ears.RATE / 2 || n > this.ears.RATE * 10) throw Error();
      const samples = new Float32Array(n);
      let sound = 0;
      for (let j = 0; j < n; j++) {
        samples[j] = b.readInt16LE(j * 2) / 32768;
        if (Math.abs(samples[j]) > .002) sound++;
      }
      if (sound < this.ears.RATE * .08) return { retry: i, error: '声が小さすぎました。マイクを見て、もう一度読んでください。' };
      // Keep the whole sentence with a little room at each end, like a call.
      const voice = core(samples, 10), start = (voice.byteOffset - samples.byteOffset) / 4;
      const pad = this.ears.RATE / 4;
      const heard = await this.ears.sample(samples.subarray(Math.max(0, start - pad), start + voice.length + pad));
      rows.push({ ...heard, kind: prompts[i][0], expected, samples });
    }
    if (!rows.some(r => Math.max(match(r.expected, r.first.text), match(r.expected, r.second)) >= 40)) {
      return { error: 'うまく聞き取れませんでした。静かな所でもう一度。設定は前のままです。' };
    }
    const { saved, lines } = await fit(rows, this.ears.defaults, this.profile);
    this.remove();
    try {
      if (body.keep === true) {
        fs.mkdirSync(this.dir, { recursive: true });
        this.files().forEach((f, i) => fs.writeFileSync(f, this.ears.wav(rows[i].samples)));
      }
      fs.writeFileSync(this.file + '.tmp', JSON.stringify(saved));
      fs.renameSync(this.file + '.tmp', this.file);
    } catch (e) { this.remove(); throw e; }
    this.saved = saved;
    this.profile = this.ears.tune(saved.profile);
    return { ...this.state(), lines };
  }
  async request(q, send, calling) {
    if (q.method !== 'POST' || !q.headers.origin || q.headers['content-type'] !== 'application/json') return send(403, '{}');
    if (this.busy) return send(409, JSON.stringify({ error: 'まだ比べています。' }));
    this.busy = true;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of q) {
        if ((size += chunk.length) > 2300000) return send(413, '{}');
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (body.action === 'measure' && calling()) return send(409, JSON.stringify({ error: '先に電話を切ってください。' }));
      send(200, JSON.stringify(await this.run(body)));
    } catch { send(400, JSON.stringify({ error: 'うまくいきませんでした。マイクを見てください。' })); }
    finally { this.busy = false; }
  }
}
module.exports = { Calibration, match, fit };
