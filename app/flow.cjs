'use strict';
// Training wheels for the talk itself: has he finished his sentence, and what did he say once the ums and restarts are taken out?
const FILL = '(?:えー?っ?と(?:ね|ですね)?|えーと|ええと|あのー?(?:ね|さ)?(?=[、。…\\s])|あのー+|そのー+|その(?=、)|んー+|んんー*|うーん+|うー+ん*|えー+(?=[、。…])|あー+(?=[、。…])|なんかー*(?=、)|なんていうか|なんだろう?(?=、)|まあー*(?=、))';
const LEAD = new RegExp(`(^|[、。！？!?\\s])${FILL}[、。…ー\\s]*`, 'g');
function smooth(t) { // えっと、昨日、昨日ね、友達と、友達に会った → 昨日ね、友達に会った
  let s = t, p; do { p = s; s = s.replace(LEAD, '$1'); } while (s !== p);
  const a = s.split(/(?<=、)/), out = []; for (const x of a) { const w = x.replace(/[、。\s]/g, ''), q = (out.at(-1) || '').replace(/[、。\s]/g, ''); if (q && w && (w.startsWith(q) || (q.length >= 2 && w.length >= 2 && root(q) === root(w) && root(q).length >= 2 && q.length <= 8) || (root(q) !== q && root(q).length >= 2 && w.startsWith(root(q)) && /^(?:は|が|を|に|で|と|も|の|へ)/.test(w.slice(root(q).length))))) out.pop(); out.push(x); }
  s = out.join('').replace(/([ぁ-んァ-ヶ一-龯]{2,6}?)\1(?=[ぁ-んァ-ヶ一-龯])/g, (m, w) => (/^([ぁ-んァ-ヶ])\1+$/.test(w) || /^(?:[ぁ-ん]{2}|[ァ-ヶー]{2})$/.test(w) ? m : w)).replace(/^[、。\s]+/, '').replace(/、{2,}/g, '、').replace(/、([。！？])/g, '$1').trim(); return s || t;
}
// What he really asked, without the words he uses to get going: えっとじゃあ、右の動画えっとを持ち上げて → 右の動画を持ち上げて
const GO = /^(?:(?:えー?っ?と(?:ね)?|え[ーえ]*と|ええと|んー+と?|うー+ん+と?|えー+|じゃあ|じゃ(?=[、,\s])|それじゃあ?|あの(?:ー+|さ|ね)?(?=[、,\s]|えっと|じゃあ)|あ[ーあ]*(?=[、,\s]|ごめん|えっと|じゃあ|やっぱ)|え(?=[、,\s])|なんか(?=[、,\s])|まあ(?=[、,\s])|ごめん(?:ね|なさい)?(?=[、,\s。]|えっと|(?!な|っ|ね|と|も|は|を).{3,}[てで][。！!]?$)|(?:いや){1,4}(?=[、,\s]|えっと|じゃあ)|(?:いや){2,4}(?!で|だ|な|よ|ね|と|も|に|や)|(?:よし|さて|ほら|ねえ|ねぇ)(?=[、,\s]|えっと|じゃあ))[、。,.…\s]*)+/;
const lean = (t) => { const s = String(t || ''); return s.replace(GO, '').replace(/[、\s]*(?:えー?っと(?:ね)?|えーと|ええと)[、\s]*/g, (m, i, x) => (i && i + m.length < x.length && /[、\s]/.test(m) ? '、' : '')).replace(/(?<=[をはがにでのへ])、/g, '').replace(/^[、。\s]+/, '').trim(); };
const empty = (t) => !!String(t || '').trim() && !lean(String(t).replace(/[。、….\s]+$/, '') + '、').replace(/[、。….\s]/g, '');
const root = (w) => w.replace(/(?:は|が|を|に|で|と|も|の|へ|ね|さ|から|まで)+$/, '');
const plain = (s) => s.replace(/[^ぁ-んァ-ヶー一-龯々A-Za-z0-9]/g, '');
// 'open' = he is in the middle of it, 'done' = a whole thought, 'maybe' = could be either
function ending(text) {
  const t = text.replace(/[\s…]+$/, ''), e = t.replace(/[、。！？!?ー]+$/, ''), last = e.split(/[、。！？!?\s]/).pop() || ''; if (!e || empty(e)) return 'open';
  if (new RegExp(`(?:^|[、。\\s])(?:えー?っ?と(?:ね)?|えーと|あのー?(?:ね|さ)?|そのー?|なんか|んー*|うー+ん*|えー*|まあ|なんだろう?|なんていうか)$`).test(e) || /(?:えー?っと|えーと|あのー|なんか|なんていうか|やっぱり?|たぶん|多分|例えば|たとえば|もし|そういえば)$/.test(e)) return 'open'; if (/(?:て|で|けど|から|し|たら|のに)さあ?$/.test(e)) return 'open';
  if (/^(?:昨日|今日|明日|さっき|この前|先週|来週|今朝|昨夜|最近|じゃあ|いや|ねえ|それで|だから|あと|実は|なんか|そしたら|それから|でも|僕|私|俺|友達|彼|彼女)(?:ね|さ|は|が|も|と)?$/.test(last)) return 'open';
  if (/[？?]$/.test(t)) return 'done'; if (/(?:なんて言うんだっけ|なんだっけ|何だっけ|なんていうの|何て言うの)$/.test(e)) return 'done';
  if (/(?:なんだ|んだ|のだ)けど$/.test(e)) return 'soft'; // he often goes on: 行こうと思ってるんだけど、どう思う？
  if (/(?:ありがとう|ごめん|おはよう|こんにちは|こんばんは|おやすみ|またね|じゃあね|もしもし|うん|ううん|はい|いいえ|そう|なるほど|確かに|たしかに|へえ|本当|ほんと|まじ|まじで|やばい|すごい|いいね|だめ|無理)$/.test(e)) return 'done';
  if (/(?:ください|ちょうだい|お願い|して|見て|教えて|待って|聞いて|言って|やめて|来て|行って|開いて|開けて|止めて|いって|くれて|覚えて|忘れて)$/.test(e)) return 'maybe';
  if (/(?:けど|から|ので|のに|って|とか|たら|なら|れば|ながら|たり|し|そして|それで|でも|という|みたいな|ような|そういう|こういう|すごく|とても|ちょっと|もっと|一番)$/.test(e)) return /(?:から|けど|し|たら|って)$/.test(e) && /。$/.test(t) && e.length > 9 ? 'maybe' : 'open';
  if (/[がをにへともはでの]$/.test(e)) return /(?:なの|るの|たの|ないの|いの|だもの|かも|よりも|るよ)$/.test(e) || /[いくすつぬむるたうだ]の$/.test(e) ? 'done' : 'open'; if (/[^っ]て$|んで$|いで$/.test(e)) return 'open';
  if (/(?:です|ます|でした|ました|ません|ですね|ますね|ですよ|ますよ|だよ|だね|よ|ね|よな|か|ぞ|ぜ|わ|じゃん|でしょう?|かな|かも|っけ|もん|んだ|の)$/.test(e)) return 'done'; if (/(?:だ|だった|な|さ|たい|ない|なかった|[^な]た|る|う|く|す|つ|む|ぶ|ぬ|ぐ|い)$/.test(e)) return 'soft'; return 'maybe';
}
// How long to stay quiet after he stops. Claude is already thinking meanwhile, so a finished sentence costs no extra time.
// pause: how long he usually stops in the middle of a sentence, in ms, learnt while they talk. Plain forms (行こう, 話す, 眠い) may still go on.
const hold = (kind, patience, pause = 650) => { const p = Math.max(400, Math.min(1500, pause)); return Math.round({ done: 450 + patience * 500, soft: Math.max(650 + patience * 700, p + 150), maybe: Math.max(900 + patience * 900, p + 400), open: Math.max(2300 + patience * 1700, p + 1500) }[kind]); };
class Pace { constructor(l = []) { this.l = l.filter(Number.isFinite).slice(-40); } add(ms) { if (ms > 250 && ms < 2600) this.l = [...this.l, Math.round(ms)].slice(-40); } get usual() { if (this.l.length < 6) return 650; const s = [...this.l].sort((a, b) => a - b); return s[Math.floor(s.length * .8)]; } }
// 〜といて, なしで, 音量をちょっと下がって: a request is finished with て, a story is not (昨日映画見て…)
const request = (t) => { const e = plain(t); return /(?:といて|どいて|ておいて|なしで|これで|それで(?:いい|お願い)|ちょうだい|てくれ|てほしい|てみて)$/.test(e) || (/[てで]$/.test(e) && /音量|音楽|曲|画面|メモ|デッキ|カード|アンキ|タイマー|アラーム|ディスコード|スポティファイ|ブラウザ|ユーチューブ|背景|リスト|ウィンドウ|モード/.test(e) && !/(?:昨日|きのう|さっき|この前|先週|去年|今朝)/.test(e)); };
// The polite end of an order that is already being done: 音楽かけて … くれる？
const POLITE = /^(?:(?:くれる|くれない|くれん|もらえる|もらえない|ください|下さい|お願い(?:します)?|おねがい(?:します)?|頼む|たのむ|ね|よ|な)[、。！？!?ー\s]*)+$/;
// Ends on a bare noun (来週の土曜日大阪に移行): may be the middle of a sentence, so Claude is asked as well. A single word is an answer.
const loose = (text) => ending(text) === 'maybe' && !request(text) && /[一-龯々ァ-ヶー]$/.test(text.replace(/[、。！!…\s]+$/, '')) && plain(text).length > 6;
module.exports = { lean, empty, loose, POLITE, request, smooth, ending, hold, plain, Pace };
