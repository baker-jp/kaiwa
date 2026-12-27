'use strict';
// What a personality consists of. Same keys and limits as card.cjs (FIELDS, LONG; test/setup.cjs compares them), so a finished one can go straight in.
const LOOKS = ['happy', 'laugh', 'tease', 'surprised', 'sad', 'angry', 'shy', 'think', 'neutral'];
const FIELDS = [ // key, label in the package, label on the page, Japanese label in the app, longest, must be there
  ['name', 'NAME', 'Name', '名前', 20, 1], ['life', 'LIFE', 'Everyday life', 'どんな人', 600, 1], ['heart', 'HEART', 'Personality', '性格', 600, 1],
  ['way', 'WAY', 'What they do when…', 'こんな時は、こうする', 1500, 1], ['talk', 'TALK', 'How they talk', '話し方', 600, 1], ['lines', 'LINES', 'Sample lines', '話し方の見本', 900, 1],
  ['likes', 'LIKES', 'Likes and dislikes', '好きなもの・苦手なもの', 600, 1], ['music', 'MUSIC', 'Music', '音楽の好み', 600, 0], ['past', 'PAST', 'Past and secrets', 'これまでのこと・秘密', 900, 1],
  ['tie', 'TIE', 'You two', '二人の関係', 600, 1], ['call', 'CALL', 'What they call you', 'あなたの呼び方', 20, 0],
].map(([key, tag, label, ja, max, need]) => ({ key, tag, label, ja, max, need: !!need }));
const MOMENTS = ['今、何してた？', 'また負けたの？弱いね', 'それ、そんなにおもしろい？', '見て、これ自分で作った', '今日、仕事ですごく怒られた', '……特に話すことないな', 'それ、ぜったい間違ってるよ', 'ねえ、明日ひま？'];
module.exports = { FIELDS, LOOKS, MOMENTS };
