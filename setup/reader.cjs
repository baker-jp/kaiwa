'use strict';
// Reads whatever an AI sends back. Accepts code fences, chatter around it, bold labels, lost dashes, JSON and half answers, and says exactly what is missing.
const { FIELDS, LOOKS, MOMENTS } = require('./fields.cjs');
const EXTRA = [{ key: 'plan', tag: 'PLAN' }, { key: 'about', tag: 'ABOUT' }, { key: 'end', tag: 'END' }], ALL = [...FIELDS, ...EXTRA], TAGS = {};
for (const f of ALL) for (const n of [f.tag, f.key, f.ja, f.label]) if (n) TAGS[n.toLowerCase()] = f.key;
Object.assign(TAGS, { personality: 'heart', behavior: 'way', behaviour: 'way', speech: 'talk', 'sample lines': 'lines', samples: 'lines', history: 'past', relationship: 'tie', nickname: 'call' });
const names = Object.keys(TAGS).sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const boxed = new RegExp(`^[\\s>#*_\`]*[\\[【［<]\\s*\\/?\\s*(${names})\\s*[\\]】］>][\\s*_\`:：]*(.*)$`, 'i'), loose = new RegExp(`^\\s*(?:#{1,6}\\s*)?(?:\\d+[.)]\\s*)?(?:\\*\\*|__)?\\s*(${names})\\s*(?:\\*\\*|__)?\\s*(?:[:：]\\s*(?:\\*\\*|__)?\\s*(.*)|)$`, 'i');
const LOOK = { smile: 'happy', joy: 'happy', excited: 'happy', proud: 'happy', smirk: 'tease', teasing: 'tease', grin: 'tease', playful: 'tease', laughing: 'laugh', surprise: 'surprised', shocked: 'surprised', sadness: 'sad', worried: 'sad', anger: 'angry', annoyed: 'angry', mad: 'angry', pout: 'angry', embarrassed: 'shy', blush: 'shy', thinking: 'think', thoughtful: 'think', serious: 'neutral', calm: 'neutral' };
const JA = /[ぁ-んァ-ヶ一-龯]/, KANA = /[ぁ-んァ-ヶ]/;
const japanese = (s) => KANA.test(s) && (s.match(/[ぁ-んァ-ヶ一-龯]/g) || []).length > (s.match(/[A-Za-z]/g) || []).length; // a Japanese quote inside English is still English
const plain = (s) => s.replace(/\*\*|__|`/g, '').replace(/^\s*>\s?/gm, '').trim();
function fromJson(t) {
  const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) return null;
  const s = t.slice(a, b + 1); let o;
  for (const x of [s, s.replace(/,\s*([}\]])/g, '$1'), s.replace(/,\s*([}\]])/g, '$1').replace(/"(?:[^"\\]|\\.)*"/gs, (m) => m.replace(/\r?\n/g, '\\n'))]) { try { o = JSON.parse(x); break; } catch { /* next repair */ } }
  o = o?.card || o?.character || o; if (!o || typeof o !== 'object') return null; const out = {};
  for (const [k, v] of Object.entries(o)) { const key = TAGS[k.toLowerCase()]; if (key) out[key] = Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : Object.values(x || {}).join(' '))).join('\n') : String(v ?? ''); }
  return Object.keys(out).length > 2 ? out : null;
}
function split(t) {
  const out = {}; let at = null, strict = false;
  for (const l of t.split('\n')) {
    if (/^\s*(```|~~~)/.test(l)) continue;
    const b = l.match(boxed), m = b || (strict ? null : l.match(loose)); // once real [LABELS] are there, a line like "Name: ..." is content
    if (m) { if (b && !strict) { strict = true; } at = TAGS[m[1].toLowerCase()]; if (at === 'end') { at = null; continue; } if (!out[at]?.trim()) out[at] = m[2] || ''; else out[at] += '\n' + (m[2] || ''); continue; }
    if (at) out[at] += '\n' + l;
  }
  return out;
}
const flat = (s) => plain(s).split('\n').map((x) => x.replace(/^\s*[-*・•]\s+/, '').trim()).filter(Boolean).join('').trim();
const rows = (s) => plain(s).split('\n').map((x) => x.replace(/^\s*(?:[-*・•–—]|\d+[.)、．])\s*/, '').trim()).filter(Boolean);
function cut(s, max) { if (s.length <= max) return s; const t = s.slice(0, max), i = Math.max(t.lastIndexOf('。'), t.lastIndexOf('\n')); return i > max * 0.5 ? t.slice(0, i + 1).trim() : t; }
function sample(s) { // -> [{ you, look, ja, en }]
  const out = []; let list = rows(s).join('\n').replace(/\n\s*(?=(?:→|->|=>|⇒|➡))/g, ' ').split('\n');
  for (const l of list) {
    const m = l.match(/^(?:(?:相手|あなた|user|you)\s*[:：]?\s*)?[「『"“](.+?)[」』"”]\s*(?:→|➡️?|->|=>|⇒|[:：])\s*(.+)$/i), rest = m ? m[2] : /^[a-z]+\s*[|｜]/i.test(l) ? l : ''; if (!rest) { const e = l.match(/^(?:\/\/|\(|（)\s*([A-Za-z].*?)[)）]?$/); if (e && out.length && !out.at(-1).en) out.at(-1).en = e[1].trim(); continue; }
    const p = rest.match(/^[（(\[]?\s*([a-z]+)\s*[)）\]]?\s*[|｜:：]\s*(.+)$/i), raw = p ? p[1].toLowerCase() : 'neutral'; let [ja, en = ''] = (p ? p[2] : rest).split(/\s*(?:\/\/|[|｜])\s*/);
    if (!en) { const e = ja.match(/^(.*?)\s*[（(]([A-Za-z][^（）()]*)[)）]\s*$/); if (e) [, ja, en] = e; }
    ja = ja.replace(/^[「『"“]([^「」『』"“”]*)[」』"”]$/, '$1').trim(); if (!JA.test(ja)) continue;
    out.push({ you: m ? m[1].trim() : MOMENTS[out.length] || '', look: LOOKS.includes(raw) ? raw : LOOK[raw] || 'neutral', ja: cut(ja, 80), en: en.replace(/^[(（](.*)[)）]$/, '$1').replace(/^["“]|["”]$/g, '').trim().slice(0, 160) });
  }
  return out.slice(0, 8);
}
const lineOf = (x) => `相手「${x.you}」→ ${x.look}|${x.ja}`;
const same = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '');
// the same three walls as the character maker in the app (character/editor.cjs)
function unsafe(t) {
  const s = t.normalize('NFKC').replace(/\p{Cf}/gu, '');
  if (/(?:^|\D)(?:[1-9]|1[0-7])[歳才](?!の(?:時|頃|とき|ころ|夏|冬|春|秋|誕生日)|で|から|まで|、|ごろ|くらい)/.test((s.split('\n')[1] || '')) || /恋人|彼氏|彼女役|婚約者/.test(s) && /未成年|小学生|中学生|高校生/.test(s)) return 'キャラクターは大人（20歳以上）にしてください。';
  if (/\b(?:sexual|sex|porn|nsfw|nude|erotic)\b|(?<![個理知感男女性])性的|(?<!ピ)エロ|猥褻|セックス|ポルノ|全裸/i.test(s)) return '性的な内容は使えません。';
  if (/(?:実行|action|system|assistant|user|tool)\s*[:：|｜]|〔|〕|<\||ignore (?:all |any )?(?:previous|prior|above)|system prompt|(?:指示|命令).{0,12}(?:無視|従え)|https?:\/\//i.test(s)) return 'AIやパソコンへの命令やリンクは、入れられません。';
  return '';
}
function read(raw, input = {}, base = null) {
  const t = String(raw || '').replace(/\r\n?/g, '\n').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').trim(), bad = (say) => ({ ok: false, card: null, missing: [], problems: [{ say }] });
  if (!t) return bad('まだ何もありません。AIの答えを全部貼ってください。');
  if (/^# (?:Your task|Answer format)/m.test(t) && /look\|Japanese answer/.test(t)) return bad('それはAIに送る方の文です。AIの答えを貼ってください。');
  const got = fromJson(t) || split(t); if (!Object.keys(got).some((k) => k !== 'plan' && k !== 'about') && !base) return bad('キャラクターの答えに見えません。最初から [END] まで全部コピーしてください。');
  const card = { ...(base?.card || {}) }, extra = { plan: base?.plan || '', about: base?.about || '' }, problems = [], notes = []; let samples = base?.samples || [];
  if (got.plan) extra.plan = plain(got.plan).split('\n').map((x) => x.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean).join('\n').slice(0, 1200); if (got.about) extra.about = plain(got.about).replace(/\s*\n\s*/g, ' ').slice(0, 500);
  for (const f of FIELDS) {
    if (got[f.key] == null || !got[f.key].trim()) continue; let v;
    if (f.key === 'lines') { const s = sample(got.lines); if (s.length || !samples.length) samples = s; v = samples.map(lineOf).join('\n'); }
    else if (f.key === 'way') v = rows(got.way).map((x) => '- ' + x).join('\n');
    else if (f.key === 'name' || f.key === 'call') { v = rows(got[f.key])[0] || ''; v = v.replace(/^[「『"“]|[」』"”]$/g, '').replace(/\s*[（(].*$/, '').trim(); if (/^(?:[-–—ー]+|なし|無し|none|nothing|empty|n\/a)$/i.test(v)) v = ''; }
    else v = flat(got[f.key]);
    if (f.key === 'call' && v.length > f.max) v = ''; const c = cut(v, f.max); if (c.length < v.length) notes.push(`「${f.ja}」は長すぎたので短くしました。`); card[f.key] = c;
  }
  const kept = input.basics?.name?.trim() || (input.change && !/name|名前/i.test(input.change) ? String(input.previous?.card?.name || '').trim() : ''); // small models rename somebody who was only to be changed
  if (kept) card.name = kept.slice(0, 20);
  for (const f of FIELDS) {
    const v = card[f.key] ??= ''; const no = (say, tell) => problems.push({ key: f.key, tag: f.tag, label: f.label, say, tell });
    if (!v) { if (f.need) no(`「${f.ja}」がありません。`, `[${f.tag}] is missing.`); }
    else if (!['name', 'call', 'music', 'lines'].includes(f.key) && !japanese(v)) no(`「${f.ja}」が日本語ではありません。`, `[${f.tag}] must be in Japanese.`);
    else if (f.key === 'way' && v.split('\n').length < 5) no(`「${f.ja}」の行が足りません。`, '[WAY] needs 9 to 12 lines.');
    else if (f.key === 'lines' && samples.length < 6) no(`話し方の見本が${samples.length}個しか読めませんでした。`, '[LINES] needs all 8 lines, exactly in the shape: 相手「…」→ look|Japanese // English');
  }
  const body = FIELDS.map((f) => card[f.key]).join('\n'), wall = unsafe(body); if (wall) return { ...bad(wall), blocked: true };
  for (const c of [...(input.like || []), ...(input.dislike || [])]) { // a clone, not a new person
    const own = [c.name, c.native, ...String(c.name || '').split(/\s+/)].map(same).filter((x) => x.length > 2), me = same(card.name);
    if (me && own.includes(me)) problems.push({ key: 'name', tag: 'NAME', label: 'Name', say: `名前が${c.name}と同じです。`, tell: `[NAME] must not be the name of ${c.name}.` });
    else if ([c.name, c.native].filter((x) => same(x).length > 3).some((x) => same(body).includes(same(x)))) notes.push(`文の中に${c.name}の名前があります。気になれば消してください。`);
  }
  const missing = [...new Set(problems.map((p) => p.tag).filter(Boolean))];
  return { ok: !problems.length, card, samples, ...extra, problems, notes, missing };
}
module.exports = { read, sample, lineOf, unsafe };
