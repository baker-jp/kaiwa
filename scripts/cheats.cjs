'use strict';
// The cheat sheet. Every phrase is checked against the real commands: npm run cheats → CHEATSHEET.md and public/help.html (the same list inside the app)
const fs = require('fs'),
  W = require('../src/wits.cjs'),
  K = require('../src/cards.cjs'),
  O = require('../src/orders.cjs'),
  { Closet } = require('../src/closet.cjs');
// [title, what it needs, how it is checked, rows of [what it does, Japanese, English]]. A phrase with * is ordinary talk for the AI, not a fixed command.
const S = [
  [
    'Talking',
    '',
    'w',
    [
      ['English for the last line', '英語で言って|訳して', 'translate that'],
      ['Talk slower or faster', 'もう少しゆっくり話して|もっと速く話して'],
      ['Remember or forget something', '鍵は青い箱ってメモして|今のは忘れて'],
      ['Ask about a word', '*「微妙」ってどんな時に使うの？'],
    ],
  ],
  [
    'Time, weather and lists',
    '',
    'w',
    [
      ['Clock', '今何時？|今日何曜日？', 'what time is it'],
      ['Timer', '3分後に教えて|10分タイマー|タイマーあとどのくらい？|タイマー止めて'],
      ['Alarm', '明日7時に起こして'],
      ['Focus time (25 min)', '集中タイム始めて|集中タイム終わり'],
      ['Weather', '今日の天気は？|傘いる？'],
      ['Shopping list', 'リストに牛乳入れて|リスト読んで|リストから牛乳消して'],
    ],
  ],
  [
    'Look it up',
    'Needs Claude Code, the Anthropic API or OpenRouter as the AI.',
    'w',
    [['Search and tell you', '富士山の高さ調べて', 'look up Mount Fuji']],
  ],
  [
    'Games',
    '',
    'w',
    [
      ['Rock paper scissors', 'じゃんけんしよう|グー'],
      ['Riddle or pun', 'なぞなぞ出して|だじゃれ言って'],
      ['Shiritori', '*しりとりしよう'],
      ['Coin or dice', 'コイン投げて|サイコロ振って'],
      ['Let your partner pick', 'ラーメンかカレーか決めて'],
    ],
  ],
  [
    'Your screen',
    'Needs an AI model that can see images. Share a tab or window first with the screen button.',
    'w',
    [
      ['Look at it', '画面見て|これ何て読む？|これ訳して'],
      ['Watch something together', '*Share a tab with its sound and just talk'],
    ],
  ],
  [
    'Anki cards',
    'Needs Anki with the AnkiConnect add-on. Works on a call, while a card is open. A card always flips before a grade counts, so you see the answer first.',
    'k',
    [
      ['Show the answer', '答え|めくって', 'show answer'],
      ['Again', 'もう一回|忘れた|だめ', 'again|I forgot that one'],
      ['Hard', '難しい|むずい|ギリギリ', 'that one was hard'],
      ['Good', '正解|覚えてた|オッケー|次のカード', 'good|got it'],
      ['Easy', '簡単|余裕', 'easy'],
      ['Undo', '戻して|今のなし', 'undo'],
      ['Hear the audio again', '聞かせて|もう一回聞かせて', 'replay'],
      ['Suspend this card', 'このカード保留', 'suspend this card'],
      ['Start or stop reviewing', 'アンキ始めて|アンキ終わり', 'start Anki|stop Anki'],
      ['Sync', 'アンキ同期して', 'sync Anki'],
    ],
  ],
  [
    'Anki questions',
    '',
    'w',
    [
      ['Cards done, cards left', '今日何枚やった？|あと何枚？'],
      ['Your accuracy', '正解率は？'],
      ['A hint (first sound)', 'ヒント'],
      ['The last word', 'さっきの単語何だっけ'],
      ['Ask about the card', '*この単語、どういう意味？|*覚え方ある？'],
    ],
  ],
  [
    'Programs and the web',
    'Windows only.',
    'w',
    [
      ['Open an app or site', 'ディスコード開いて|YouTube開いて', 'open Discord'],
      ['Bring a window forward', 'ディスコードに切り替えて'],
      ['Open a search page', 'ラーメン屋検索して', 'google ramen'],
      ['Find a video', 'ユーチューブで猫の動画流して'],
    ],
  ],
  [
    'Windows, tabs and typing',
    'Windows only.',
    'w',
    [
      ['Scroll', '下にスクロールして|一番上に戻って|もうちょっと'],
      ['Tabs', '次のタブ|新しいタブ開いて|このタブ閉じて|タブ戻して'],
      ['Page', '前のページに戻って|ページ更新して|全画面にして'],
      ['Text size', '文字大きくして|文字を元に戻して'],
      ['Windows', 'ウィンドウ最小化して|デスクトップ見せて'],
      ['Type for you', 'おはようございますって打って'],
      ['Screenshot', 'スクショ撮って'],
      ['Lock the PC', 'パソコンロックして'],
      ['Is my PC okay?', 'パソコン重い|メモリ足りてる？'],
    ],
  ],
  [
    'Sound and music',
    'Windows only.',
    'w',
    [
      ['Volume', '音量30にして|音下げて|ミュートして'],
      ['Play or pause', '音楽止めて|音楽再生して', 'pause'],
      ['Skip', '次の曲|前の曲', 'skip'],
    ],
  ],
  [
    'Spotify',
    'Windows only. Needs the Spotify desktop app.',
    'o',
    [
      ['Play a song or artist', 'マリーゴールドかけて|宇多田ヒカルかけて'],
      ['By mood', '落ち着く曲かけて'],
      ['Your playlists', 'お気に入りの曲かけて'],
      ['Play it next', '次にFirst Loveかけて'],
      ['Shuffle and repeat', 'シャッフルして|リピートして'],
      ['Talk about it', '*この曲どう思う？'],
    ],
  ],
  [
    'YouTube and buttons',
    'Windows only.',
    'o',
    [
      ['A video on the page', '*左上の動画開いて|*猫の動画クリックして'],
      ['Press a button', '*「設定」のボタン押して'],
    ],
  ],
  ['Modes', '', 'o', [['Change how much she talks', '集中モードにして|勉強モードにして|おやすみモードにして|普通のモードに戻して']]],
  [
    'Backgrounds',
    'Add pictures of your own in the settings. Say the file name, here 海.jpg.',
    'w',
    [
      ['Change it', '背景変えて|背景を海にして'],
      ['Back to normal', '背景を元に戻して'],
    ],
  ],
  [
    'Things and clothes',
    'Add your own in the settings, and call them by the names you gave them.',
    'd',
    [
      ['Put on or take off', '帽子つけて|帽子外して', 'put on the hat|take off the hat'],
      ['Hold or put away', 'コーヒー出して|コーヒーしまって'],
      ['Take everything off', '全部外して'],
      ['Change clothes', 'サンタの服に着替えて|いつもの服に着替えて'],
    ],
  ],
  [
    'Buttons and keys',
    '',
    'w',
    [
      ['電話する', '*Start or end a call'],
      ['Top right, from the left', '*Share your screen, small window, past talks, photo, settings'],
      ['T', '*English for the last line'],
      ['Esc', '*Close the side panel'],
    ],
  ],
];
const INTRO =
  'Say these on a call or type them. The wording is loose: most natural versions work, and if one is missed, the AI often works out what you meant. Your partner can press a button you name, but not ones that delete, send messages or buy anything.';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let bad = 0,
  n = 0;
const CTX = { music: true, songs: true, tube: true, video: true, playing: true, web: true };
const closet = new Closet({ load: (f, d) => d, save: () => {}, avatars: {}, dir: '' });
closet.things = () => [
  { id: 'a', names: ['帽子', 'hat'] },
  { id: 'b', names: ['コーヒー'] },
];
closet.outfits = () => [{ name: 'サンタの服' }];
closet.s.on = ['a', 'b'];
const chip = (kind, t, en) => {
  const free = t.startsWith('*') || t.endsWith('*'),
    s = t.replace(/^\*|\*$/g, '');
  if (!free) {
    n++;
    const r =
      kind === 'k'
        ? K.command(s)
        : kind === 'd'
          ? closet.order(s, () => '')
          : kind === 'o'
            ? O.parse(s, CTX) || W.wits(s, 'ハル')
            : W.wits(s, 'ハル');
    if (!r) {
      bad++;
      console.log('NOT UNDERSTOOD', s);
    } else if (process.env.V) console.log(s, JSON.stringify(r));
  }
  return `<span class="${/^[\x20-\x7e]+$/.test(s) && free ? 'note' : en ? 'en' : 'ja'}">${esc(s)}</span>`;
};
const list = (ja, en) =>
  [ja, en]
    .filter(Boolean)
    .join('|')
    .split('|')
    .map((t) => t.replace(/^\*/, ''));
fs.writeFileSync(
  __dirname + '/../CHEATSHEET.md',
  `<!-- Made by "npm run cheats". Change scripts/cheats.cjs, not this file. -->\n\n# What you can say\n\n${INTRO}\n\n${S.map(
    ([h, note, , rows]) =>
      `## ${h}\n\n${note ? note + '\n\n' : ''}| To do this | Say this |\n| --- | --- |\n${rows.map(([what, ja, en]) => `| ${what} | ${list(ja, en).join(' ／ ')} |`).join('\n')}`,
  )
    .join('\n\n')
    .replace(/(## Buttons and keys\n\n)\| To do this \| Say this \|/, '$1| Press | It does this |')}\n`,
);
const body = S.map(
  ([h, note, kind, rows]) =>
    `<section><h2>${h}</h2>${note ? `<p>${note}</p>` : ''}<dl>${rows
      .map(
        ([what, ja, en]) =>
          `<dt>${what}</dt><dd>${ja
            .split('|')
            .map((t) => chip(kind, t))
            .join('')}${
            en
              ? en
                  .split('|')
                  .map((t) => chip(kind, t, true))
                  .join('')
              : ''
          }</dd>`,
      )
      .join('')}</dl></section>`,
).join('\n');
fs.writeFileSync(
  __dirname + '/../public/help.html',
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>What you can say</title><style>
:root{color-scheme:light dark;--bg:light-dark(#fdf3f7,#191a2b);--card:light-dark(#fff,#24263b);--ink:light-dark(#2a2438,#f1eff8);--dim:light-dark(#6d6580,#aeacc6);--line:light-dark(#f0e3ea,#343750);--pink:light-dark(#b8386f,#f7a8cb);--chip:light-dark(#fbe6ef,#3a2f4a)}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 "Yu Gothic UI","Hiragino Sans",system-ui,sans-serif}main{max-width:1240px;margin:auto;padding:44px 28px 56px}h1{font-size:36px;line-height:1.2;margin:0 0 10px;color:var(--pink)}header p{max-width:78ch;color:var(--dim);margin:0 0 28px}
.cols{columns:2 480px;column-gap:20px}section{break-inside:avoid;background:var(--card);border-radius:16px;padding:20px 22px 12px;margin:0 0 20px}h2{font-size:20px;margin:0 0 6px;color:var(--pink)}section>p{margin:0 0 8px;color:var(--dim);font-size:14px}dl{margin:0;display:grid;grid-template-columns:minmax(120px,160px) 1fr}dt,dd{margin:0;padding:9px 0;border-top:1px solid var(--line)}dt{color:var(--dim);font-size:14px;line-height:1.9;padding-right:14px}
dd span{display:inline-block;margin:1px 6px 3px 0;padding:1px 10px;border-radius:9px;background:var(--chip)}dd .en{background:none;padding:1px 4px;color:var(--dim);font-size:14px}dd .note{background:none;padding:0;color:var(--dim);font-size:14px}@media(max-width:560px){dl{grid-template-columns:1fr}dd{border:0;padding-top:0}dt{padding-bottom:0}}@media print{main{padding:0}body{font-size:12px}}</style>
<main><header><h1>What you can say</h1><p>${INTRO}</p></header><div class="cols">${body}</div></main></html>`,
);
console.log(n + ' phrases, ' + bad + ' not understood');
process.exit(bad ? 1 : 0);
