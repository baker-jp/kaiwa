'use strict';
// Running Anki by voice. Only whole, short phrases count, and only while a card is open; everything else is ordinary talk.
// sure: always means the card. soft: also an ordinary answer to her, so it does not count right after she has spoken.
// What the ears tend to make of these words. Only used while a card is open, and only for the whole phrase.
const MIS = { まずい: 'むずい', まずかった: 'むずかった', ふっと: 'グッド', フット: 'グッド', プット: 'グッド', ぐっと: 'グッド', イジー: '簡単', いじ: '簡単', 余裕は: '余裕', undue: 'undo', replaying: 'replay', 個体見せて: '答え見せて', 固体見せて: '答え見せて', againagain: 'again' };
const S = require('./sounds.cjs'), norm = (t) => { const s = raw(t); return MIS[s] || s.replace(/^(?:暗記|パンキ|あんき|anchi|ankey)(?=(?:を)?(?:始め|初め|はじめ|やろ|終わ|同期|の続き))/, 'アンキ').replace(/初め(?=て|よう)/, '始め').replace(/^start(?:an\w+|onkey|donkey)$/, 'startanki'); };
const raw = (t) => String(t || '').toLowerCase().replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[。、．，,.!！?？~〜\s'’…]+/g, '').replace(/[ー]+$/, '').replace(/([ァ-ヶぁ-ん])ー{2,}/g, '$1ー');
const HEAD = /^(?:えっと|えーと|えー|んー|うーん|あー|あ|うわ|えっ|いや|じゃあ|じゃ|はい|うん|よし|これは|これ|今のは|今の|そのカードは|このカードは|ハル|oh|ah|um|uh|well|okay|ok|thatonewas|thatwas|thisonewas|thisone|thatone|itwas|its|press|hit|mark(?:it|that)?(?:as)?|say)/;
const TAIL = /(?:を|に|で|って)?(?:押して|おして|して|しといて|しておいて|にして|お願い|つけて|で|だった|だったな|だったわ|だったね|だな|だね|だわ|です|かな|かも|ね|よ|な|わ|onthatone|onthat|onthisone|onthis|forthatone|forthat|onit|please|thatone|this|it)$/;
const G = [ // grade, sure words, soft words
  [1, /^(?:もう一回|もう1回|もういっかい|もう一度|もういちど|アゲイン|あげいん|again|だめ|ダメ|駄目|ばつ|バツ|×|ぺけ|不正解|間違い|間違えた|まちがえた|間違った|外れ|はずれ|外した|忘れた|忘れてた|わすれた|忘れちゃった|覚えてない|覚えてなかった|おぼえてない|出てこなかった|出てこない|知らなかった|わからなかった|分からなかった|wrong|missed|forgot|iforgot|imissed|fail|failed|didntknow|ididntknow|didntknowthat|ididntknowthat|nope|アゲン)$/, /^(?:いいえ|いや|ううん|ノー|no|無理|むり|わからない|分からない|わかんない|分かんない|知らない|dunno|idontknow)$/],
  [2, /^(?:難しい|むずかしい|難しかった|むずかしかった|むずい|むずかった|難い|ムズい|ムズかった|ハード|はーど|hard|difficult|tricky|きつい|きつかった|ぎりぎり|ギリギリ|ギリ|ぎり|かろうじて|危なかった|あぶなかった|惜しい|時間かかった|barely|barelygotit|barelygot|prettyhard|kindahard|kindofhard|reallyhard)$/, /^(?:微妙|びみょう|微妙だった|うーん微妙)$/],
  [3, /^(?:グッド|グット|ぐっど|good|正解|せいかい|まる|マル|丸|○|覚えてた|おぼえてた|覚えてる|おぼえてる|わかった|分かった|分かってた|わかってた|知ってた|しってた|できた|出来た|合ってた|あってた|当たり|当たった|オッケー|オーケー|オッケ|iknewit|iknewthat|knewit|knewthat|gotit|igotit|correct|right|普通|ふつう)$/, /^(?:はい|うん|うんうん|イエス|イェス|いえす|yes|yeah|yep|yup|ok|okay|いいよ|いいね|大丈夫|次|つぎ|次へ|つぎへ|次のカード|次いこう|next|nextone|nextcard)$/],
  [4, /^(?:簡単|かんたん|簡単だった|簡単すぎ|簡単すぎた|余裕|よゆう|余裕だった|楽勝|らくしょう|イージー?|いーじー?|easy|tooeasy|supereasy|soeasy|prettyeasy)$/, null],
];
const OTHER = [
  ['flip', /^(?:答え|こたえ|答え見せて|答えを見せて|答えは|答えは何|見せて|みせて|めくって|めくる|裏|裏返して|裏見せて|ひっくり返して|開けて|オープン|showanswer|showme|showmetheanswer|showtheanswer|showit|show|flip|flipit|answer|reveal)$/],
  ['undo', /^(?:戻して|もどして|戻る|ひとつ戻して|一つ戻して|一個戻して|一枚戻して|前のカードに戻して|前のカード|今のなし|今のはなし|いまのなし|取り消して|取り消し|とりけし|間違えて押した|押し間違えた|やり直し|アンドゥ|アンドゥー|undo|undothat|undoit|goback|takethatback|back)$/],
  ['audio', /^(?:(?:この|今の)?(?:カード|アンキ)?(?:の)?(?:音声|音|発音|声)?(?:の)?(?:を)?(?:再生|プレイ|リプレイ|音声|音|スピーカー)(?:の)?(?:ボタン|マーク|アイコン)(?:を)?(?:もう一回|もう一度)?(?:押して|おして|クリックして|タップして)(?:くれる|くれない|ください|ほしい)?|(?:この|今の)?(?:カード|アンキ)(?:の)?(?:音声|音|発音|声)?(?:を)?(?:もう一回|もう一度)?(?:聞かせて|きかせて|再生して|流して|鳴らして)|(?:もう一回|もう一度)?(?:音声|音|発音|声)(?:を)?(?:もう一回|もう一度)?(?:聞かせて|きかせて|再生して|流して|鳴らして)|(?:音声|音|発音)(?:を)?(?:もう一回|もう一度)|(?:もう一回|もう一度)(?:音声|音|発音|流して|鳴らして|きかせて)|(?:press|click|hit|push)(?:the)?(?:play|replay|audio)(?:button)?|replay(?:it|that|the(?:card|audio|sound))|playthe(?:card|sound)(?:again)?|playit)$/],
  ['audio', /^(?:もう一回聞かせて|もう一度聞かせて|聞かせて|もう一回再生|もう一度再生|再生して|音声|音|音声流して|音声再生して|発音聞かせて|発音|リプレイ|replay|playitagain|playthat(?:again)?|playagain|playaudio|playtheaudio|audio|sayitagain|onemoretime)$/],
  ['skip', /^(?:(?:この|今の)?カード(?:を)?(?:保留|停止|止めて|外して|休ませて)(?:に)?|保留(?:に)?|サスペンド|suspend|suspendthis|suspendit|suspendthiscard|suspendthecard)$/],
  ['stop', /^(?:アンキ(?:を)?(?:終わり|終わって|おわり|やめて|やめる|終了|閉じて|ストップ)|アンキ(?:は)?(?:もう)?(?:終わり|おしまい)|復習(?:は)?(?:終わり|おしまい|終了)|stopanki|finishanki|imdonewithanki|donewithanki)$/],
];
const START = /^(?:アンキ|anki)(?:を|の続き|の続きを|の復習|の復習を)?(?:始めて|はじめて|始めよう|はじめよう|始める|やろう|やる|しよう|スタート|再開|続けて|つづけて|start|開始)$|^(?:start|begin|resume|letsdo|doing)(?:my)?anki$/, SYNC = /^(?:アンキ|anki)(?:を)?(?:同期|シンク|sync)$|^syncanki$/;
function all(t) { // the phrase as it is, then without えっと in front and して behind
  const out = [norm(t)]; let s = out[0]; for (let i = 0; i < 3; i++) { const h = s.replace(HEAD, ''); if (h && h !== s) out.push(s = h); else break; }
  for (const x of [...out]) { let y = x; for (let i = 0; i < 3; i++) { const z = y.replace(TAIL, ''); if (!z || z === y) break; out.push(y = z); } } return [...new Set(out)];
}
// Help with the card in front of him: a hint, its sounds, reading it out, showing what it hides
const LINE = '(?:例文|文章|センテンス|文)', DEF = '(?:意味|定義|説明|解説)', AG = '(?:もう(?:一|1)(?:回|度))?', PLAY = '(?:(?:を)?(?:流して|再生して|再生|聞かせて|きかせて|かけて|鳴らして|お願い))', ASK = '(?:くれる|くれない|ください|みて|よ|ね)?';
const AID = [
  [{ do: 'hint' }, `^(?:何か|なんか|ちょっと)?(?:もう(?:一つ|ひとつ|1つ|一個|いっこ|ちょっと|少し)|もっと|他の|ほかの|別の|次の)?ヒント(?:を)?(?:もう(?:一つ|ひとつ|1つ|一個|いっこ|ちょっと|少し)|もっと)?(?:出して|教えて|ちょうだい|頂戴|ください|ある|くれ|欲しい|ほしい|お願い|プリーズ)?${ASK}$`],
  [{ do: 'hear', of: 'line' }, `^${AG}${LINE}(?:の(?:音声|音|声|発音))?${AG}${PLAY}${ASK}$|^${LINE}(?:の(?:音声|音|声))?もう(?:一|1)(?:回|度)$|^${LINE}の(?:音声|音|声)$`],
  [{ do: 'hear', of: 'def' }, `^${AG}${DEF}の(?:音声|音|声)${AG}${PLAY}?${ASK}$`],
  [{ do: 'hear', of: 'word' }, `^${AG}(?:単語|言葉|ことば)(?:の(?:音声|音|声|発音))?(?:だけ)?${AG}${PLAY}${ASK}$|^(?:単語|言葉)(?:だけ)?もう(?:一|1)(?:回|度)$`],
  [{ do: 'read', of: 'mean' }, `^(?:この|今の)?(?:カードの|単語の|言葉の)?${DEF}(?:を)?(?:読んで|よんで|読み上げて|音読して)${ASK}$`],
  [{ do: 'read', of: 'line' }, `^(?:この|今の)?(?:カードの)?${LINE}(?:を)?(?:読んで|よんで|読み上げて|音読して)${ASK}$`],
  [{ do: 'read', of: 'feel' }, `^(?:この|今の)?(?:カードの|単語の|言葉の)?ニュアンス(?:を|は|って)?(?:読んで|読み上げて|教えて|何|どんな感じ)?${ASK}$`],
  [{ do: 'open' }, `^(?:カードの)?(?:中身|文字|全部|隠れてる(?:の|やつ|ところ)|説明|続き)(?:を)?(?:見せて|みせて|開いて|ひらいて|表示して|出して)${ASK}$`],
].map(([o, s]) => [o, new RegExp(s)]);
function aid(t) { if (!t || t.length > 30) return null; const s = raw(t).replace(/^(?:えっと|えーと|うーん|んー|ねえ|じゃあ|ハル)/, ''); for (const [o, re] of AID) if (re.test(s)) return { ...o }; return null; }
function command(t, open = true, strict = false) { const w = exact(t, open); return w || !open ? w : near(t, strict); }
function exact(t, open = true) {
  if (!t || t.length > 46) return null; const l = all(t); for (const s of l) { if (START.test(s)) return { do: 'start', sure: true }; if (SYNC.test(s)) return { do: 'sync', sure: true }; } if (!open) return null;
  if (/[?？]\s*$/.test(t) && !/答え|answer/i.test(t) && !/^(?:簡単|正解|難しい|むずい|余裕|グッド|もう一回|だめ|good|gotit|hard|easy|again)$/.test(l[0])) return null; // a question is for her; one bare word is just his voice going up
  for (const s of l) { for (const [k, re] of OTHER) if (re.test(s)) return { do: k, sure: true }; for (const [g, re] of G) if (re.test(s)) return { do: 'grade', ease: g, sure: true }; }
  for (const s of l) for (const [g, , re] of G) if (re?.test(s)) return { do: 'grade', ease: g, sure: false, next: /次|つぎ|next/.test(s) }; return null;
}
// Said a little wrong, or heard a little wrong: せかい is 正解 while a card is open. Compared by sound, whole phrase only.
// strict = for practising the sounds: then she says what she heard instead of pressing the button.
const NEAR = [['せいかい', { do: 'grade', ease: 3 }], ['おぼえてた', { do: 'grade', ease: 3 }], ['こたえ', { do: 'flip' }], ['めくって', { do: 'flip' }], ['もういっかい', { do: 'grade', ease: 1 }], ['わすれた', { do: 'grade', ease: 1 }], ['まちがえた', { do: 'grade', ease: 1 }], ['むずかしい', { do: 'grade', ease: 2 }], ['むずかしかった', { do: 'grade', ease: 2 }], ['かんたん', { do: 'grade', ease: 4 }], ['よゆう', { do: 'grade', ease: 4 }], ['もどして', { do: 'undo' }], ['きかせて', { do: 'audio' }]];
function near(t, strict = false) {
  if (raw(t).length > 9 || /[?？]\s*$/.test(t)) return null; let b = null; for (const s of all(t)) { const x = S.closest(s, NEAR); if (x && (!b || x.s < b.s)) b = x; } if (!b) return null;
  return strict && b.heard !== b.k ? { do: 'sound', heard: b.heard, want: b.k, sure: true } : { ...b.v, sure: b.s < 0.1, near: true };
}
// Thinking aloud over a card. She hears it and leaves him alone.
const MUTTER = /^(?:(?:何|なん)(?:だっけ|だったっけ|だったかな|だろう|だろ)(?:これ|な|ね)?|これ(?:何|なん)(?:だっけ|だろう|だったっけ)|(?:えっと|えーと|うーん|んー|あー|えー|ええと|まって|待って|ちょっと待って|ちょっとまって|あれ|くそ|くっそ|やばい|なるほど|そっか|そうか|そうだ|そうそう|よし|よっしゃ|やった|ほら|まじか|マジか|うわ|おお?|はあ|ふう|hmm+|wait|waitwait|whatwasit|whatisit|whatwasthisone|whatsthisone|letmethink|ohyeah|ohright|nice|damn|shit|comeon|ohno|oh|ah|um|uh)+)$/;
const mutter = (t) => MUTTER.test(norm(t)) || (norm(t).length < 14 && MUTTER.test(all(t).at(-1)) && /だっけ|だろ/.test(t));
// The Japanese ears turn a short "hard" into はい. So a short word that is not clearly Japanese for the card is heard once more in English.
async function listen(t, u, english, rate = 16000, second = null) { const w = command(t); if (!w && second && u.length < rate * 2.2) { const s = await second(u).catch(() => ''); if (s && command(s)?.do) return s; } if (w?.sure || u.length > rate * 2.2) return t; const e = await english(u).catch(() => null), x = e && command(e.text); return x?.sure && e.sure > (t ? -0.5 : -0.3) ? e.text : t; }
module.exports = { aid, command, mutter, norm, listen };
