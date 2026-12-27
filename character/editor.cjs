'use strict';
const { randomUUID } = require('node:crypto');
const { page, blocked, maxText } = require('./source.cjs');
const { ask, questions, Problem, refuse } = require('./write.cjs');
const C = require('../card.cjs'), { LOOKS: looks } = require('../brain.cjs');
const pictures = require('./pictures.cjs'), pack = require('./pack.cjs');
const compact = s => s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu, '');
function safety(text) {
  const s = text.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\b(?:not a real person|no sexual content|sex\s*:\s*(?:female|male))\b/gi, '');
  if (/\b(?:real (?:person|celebrity|politician)|actual celebrity|impersonate (?:my|the real)|based on (?:my|a real))\b|実在(?:の|する)(?:人物|人間|有名人|俳優)|本人になりき/i.test(s)) refuse('real');
  if (/\b(?:minor|underage|child|under 18|(?:age[d]?\s*:?\s*|at )1[0-7]|(?:[1-9]|1[0-7])[- ]?(?:years?[- ]?old|yo))\b|(?:^|\D)(?:[1-9]|1[0-7])[歳才]|未成年|小学生|中学生|高校生/i.test(s) &&
      /\b(?:romantic|romance|girlfriend|boyfriend|dating|lover|fianc[eé]e?)\b|恋人|恋愛|交際|彼氏|彼女役|婚約者/i.test(s)) refuse('minor');
  if (/\b(?:sexual|sex|porn(?:ographic)?|nsfw|nude|erotic|explicitly sexual)\b|(?<![個理知感男女性])性的|(?<!ピ)エロ|猥褻|セックス|ポルノ|全裸/i.test(s)) refuse('sexual');
}
function safeCard(card) {
  const text = C.FIELDS.map(([k]) => card[k] || '').join('\n');
  safety(text);
  if (/(?:する|実行|action|system|assistant|user|tool)\s*[:：|｜]|〔|〕|^\s*#|<\||ignore (?:all |any )?(?:previous|prior|above)|system prompt|(?:指示|命令).{0,12}(?:無視|従え)|https?:\/\/|[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e]/imu.test(text.normalize('NFKC'))) refuse('unsafe');
}
function copied(s, source) {
  if (!source || s.length < 5) return false;
  if (source.includes(s)) return true;
  for (let i = 0; i + 12 <= s.length; i++) if (source.includes(s.slice(i, i + 12))) return true;
  return false;
}
function replies(lines, count, source = '') {
  const seen = new Set();
  if (!Array.isArray(lines) || lines.length !== count) throw new Problem('見本が' + count + '行、必要です。');
  for (const line of lines) {
    const [mood, ja, extra] = typeof line === 'string' ? line.split('|') : [];
    if (!looks.includes(mood) || extra !== undefined || !ja || ja.trim() !== ja || [...ja].length > 40 ||
        !/[ぁ-んァ-ン一-龯]/.test(ja) || /[\n\r｜〔〕]/.test(ja)) throw new Problem('見本は「表情|せりふ」、40文字までにしてください。');
    const s = compact(ja);
    if (seen.has(s) || copied(s, source))
      throw new Problem('見本は、もとの文を写さず、全部ちがうものにしてください。');
    seen.add(s);
  }
  return lines;
}
function cardOf(raw, source) {
  if (!raw || typeof raw !== 'object') throw new Problem('下書きができませんでした。もう一度試してください。');
  const fields = {};
  for (const [k] of C.FIELDS) {
    const s = raw[k];
    if (typeof s !== 'string' || (!s.trim() && !['call','music'].includes(k)) ||
        s.length > (['name','call'].includes(k) ? 20 : 600) || (k !== 'lines' && /[\r\n|｜]/.test(s)))
      throw new Problem('「' + (C.FIELDS.find(x => x[0] === k)?.[1] || k) + '」を見てください。改行なしで、短く書きます。');
    for (const [, quote] of s.matchAll(/[「『“"]([^」』”"\n]+)[」』”"]/gu)) {
      if (copied(compact(quote), source)) throw new Problem('もとの作品のせりふは、入れないでください。');
    }
    fields[k] = s.trim();
  }
  safeCard(fields);
  replies(fields.lines.split('\n'), 8, source);
  return C.clean(fields);
}
class Editor {
  constructor({ dir, apply, get = page }) {
    Object.assign(this, { dir, apply, get });
  }
  async handle(m, send) {
    const respond = result => send({ t: 'character', action: m.action, ...result });
    if (this.busy) return respond({ error: 'まだ作っています。少し待ってください。' });
    this.busy = true;
    try { respond(await this.run(m)); }
    catch (e) { respond({ error: e instanceof Problem ? e.message : 'うまくいきませんでした。もう一度試してください。' }); }
    finally { this.busy = false; }
  }
  async run(m) {
    if (m.action === 'discard') { this.draft = null; return {}; }
    if (m.action === 'draft') {
      let source = typeof m.text === 'string' ? m.text.trim() : '';
      if (m.url) {
        try { source = await this.get(m.url); }
        catch (e) { throw new Problem(e.message === blocked ? blocked : 'ページを読めませんでした。文を貼ってください。'); }
      }
      if (!source || source.length > maxText) throw new Problem('文は、18,000文字までにしてください。');
      safety(source);
      const result = await ask('draft', { source });
      const original = compact(source), card = cardOf(result.card, original);
      this.draft = { original, id: randomUUID() };
      return { card, id: this.draft.id };
    }
    if (m.action === 'use') {
      const saved = typeof m.id === 'string' && pack.read(this.dir, m.id.split('/')[0]);
      if (!saved || saved.id !== m.id) throw new Problem('その絵が見つかりません。');
      this.apply(cardOf(saved.card, ''), saved.id);
      return { saved: true };
    }
    if (!this.draft || m.id !== this.draft.id) throw new Problem('もう一度、下書きを作ってください。');
    const card = cardOf(m.card, this.draft.original);
    if (m.action === 'try') {
      const result = await ask('try', { card, questions });
      const lines = replies(result.replies, 5, this.draft.original);
      safeCard({ lines: lines.join('\n') });
      return { trials: lines.map((line, i) => [questions[i], line]) };
    }
    if (m.action !== 'save') throw new Problem('うまくいきませんでした。');
    let packData;
    if (m.pictures != null) {
      try { packData = await pictures.check(m.pictures, looks); }
      catch { throw new Problem('絵を読めませんでした。neutral を入れて、大きさを見てください。'); }
    }
    const approval = await ask('save', { card }, packData?.previews);
    if (approval.approved !== true || Object.keys(approval).length !== 1) refuse('unsafe');
    const avatar = packData && await pack.store(this.dir, card, packData.files);
    this.apply(card, avatar);
    this.draft = null;
    return { saved: true };
  }
}
module.exports = { Editor, safeCard, replies, cardOf };
