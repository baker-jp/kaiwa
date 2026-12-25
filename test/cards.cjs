// What counts as a word for Anki, and what does not. node test/cards.cjs
const { command, mutter } = require('../src/cards.cjs');
let ok = 0,
  bad = 0;
const is = (t, want) => {
  const w = command(t),
    g = w ? (w.do === 'grade' ? w.ease + (w.sure ? '' : '?') : w.do) : mutter(t) ? 'hm' : '-';
  if (String(g) === String(want)) ok++;
  else {
    bad++;
    console.log('WRONG', t, '→', g, 'wanted', want);
  }
};
for (const [w, l] of Object.entries({
  1: 'もう一回|もう一回。|あー、忘れた。|だめ。|これはだめだった|アゲイン|again|Again.|I forgot that one|wrong|ダメ押して|もう一回にして|覚えてなかったわ|バツ|press again',
  2: '難しい|難しかった。|むずい|あー、難しかったな|ハード|hard|Oh, that one was hard.|ギリギリだった|これは難しかった|惜しい',
  3: 'グッド|good|Good.|正解|覚えてた|わかった|オッケー|オッケー押して|マル|I knew that|got it|よし、できた|press good',
  4: '簡単|簡単だった。|余裕|イージー|easy|That one was easy.|これは簡単|楽勝だな',
  '1?': 'いいえ|no|No.|わからない|無理',
  '2?': '微妙|うーん、微妙',
  '3?': 'はい|うん。|yes|Yes.|次|次のカード|はい、次|next|いいよ',
  flip: '答え|答え見せて|めくって|show answer|Show me the answer.|見せて|flip it|答えは？',
  undo: '戻して|今のなし|間違えて押した|undo|Undo that.|一つ戻して',
  audio: 'もう一回聞かせて|音声|再生して|replay|play it again',
  skip: 'このカード保留|suspend this card|保留にして',
  stop: 'アンキ終わり|アンキ終わって|stop anki',
  start: 'アンキ始めて|アンキやろう|アンキの続きやろう|start Anki',
  sync: 'アンキ同期して|sync Anki',
  hm: '何だっけ|えっと、何だっけ。|うーん|やった|よっしゃ|まじか|ちょっと待って|これなんだっけ|hmm|wait',
  '-': '今日は難しい話をしたいんだけど|この単語、どういう意味？|難しいって英語で何て言うの|簡単なゲームない？|正解率は？|good morning|お腹すいた|簡単に説明して|これ、難しい？|昨日のテスト難しかったんだよね|あと何枚？|ヒント|わかった、じゃあ後でやるね|次の休みいつ？|もう一回言って|いい天気だね|忘れ物した|うん、そうだね|知ってた？|I had a hard day|タピオカ出して|やっぱり眠いわ',
}))
  for (const t of l.split('|')) is(t, w);
if (command('もう一回', false) || !command('アンキ始めて', false)) {
  bad++;
  console.log('WRONG with no card open');
} else ok++;
console.log(ok + ' ok, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
