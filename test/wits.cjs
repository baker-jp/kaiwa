// Which sentences she handles herself, and which must be left to Claude. node test/wits.cjs
const { wits, maybe } = require('../src/wits.cjs');
const Y = [
  ['アンキ開いて', 'open', 'アンキ'],
  ['ねえ、ディスコード開いてくれる？', 'open', 'ディスコード'],
  ['ハル、スポティファイ起動して', 'open', 'スポティファイ'],
  ['Open up Discord', 'open', 'Discord'],
  ['hey yo, can you open up Anki', 'open'],
  ['ダウンロードフォルダ開いて。', 'open', 'ダウンロード'],
  ['YouTubeで猫の動画探して', 'tube', '猫'],
  ['ユーチューブで夏目友人帳流して', 'tube', '夏目友人帳'],
  ['東京の天気を検索して', 'search', '東京の天気'],
  ['敬語の使い方ググって', 'search', '敬語の使い方'],
  ['今何時？', 'time'],
  ['いま何時だっけ', 'time'],
  ['今日何曜日？', 'date'],
  ['五分後に教えて', 'timer', 300],
  ['タイマー三分', 'timer', 180],
  ['10分のタイマーかけて', 'timer', 600],
  ['二十分後に洗濯物って教えて', 'timer', 1200],
  ['1時間半後に起こして', 'timer', 5400],
  ['1時間後に起こして', 'timer', 3600],
  ['明日の朝7時に起こして', 'alarm', 7],
  ['夜9時半に声かけて', 'alarm', 21],
  ['タイマー止めて', 'untimer'],
  ['タイマーあとどのくらい？', 'left'],
  ['音量下げて', 'volume'],
  ['音量30にして', 'volume'],
  ['ちょっと音大きくして', 'volume'],
  ['ミュートして', 'mute'],
  ['次の曲にして', 'media'],
  ['動画止めて', 'media'],
  ['一時停止', 'media'],
  ['デスクトップ見せて', 'desk'],
  ['もう少しゆっくり話して', 'pace'],
  ['画面見て、これ何て読むの？', 'look'],
  ['この画面、どう思う？', 'look'],
  ['今日何枚やった？', 'count'],
  ['あと何枚？', 'countleft'],
  ['ヒントちょうだい', 'hint'],
  ['さっきの単語何だっけ', 'lastword'],
  ['明日歯医者三時って覚えといて', 'memo', '明日歯医者三時'],
  ['それメモして', 'memo', ''],
  ['じゃんけんしよう', 'janken'],
  ['グー！', 'hand'],
  ['サイコロ振って', 'dice'],
  ['コイン投げて', 'coin'],
  ['ラーメンとカレー、どっちか決めて', 'pick'],
  ['正解率は？', 'rate'],
];
const N = [
  '昨日窓を開けて寝ちゃった。',
  'ドアを開けたら猫がいた。',
  '新しいお店が開いてた。',
  '電気つけっぱなしだった。',
  '今何してるの？',
  '今日は何してた？',
  '三時に友達と会うんだ。',
  '五分で終わった。',
  '十分おいしいよ。',
  '音楽が好きなんだ。',
  '音が大きくてびっくりした。',
  'この動画面白かった。',
  'それ覚えてる？',
  '僕の誕生日覚えてる？',
  '名前なんだっけ？',
  'ゲームやめて寝る。',
  '時間がない。',
  'グーグルで働きたい。',
  'スマホの画面が割れた。',
  'じゃんけんで負けた。',
  'タイマーが鳴ってうるさかった。',
  'アンキって大変だよね。',
  '意味教えて',
  '「執拗」ってどういう意味？',
  'やめて、笑っちゃう。',
  'ちょっと待って。',
  'もう一回言って。',
  'カラオケ行こうよ',
  '次いつ会える？',
  '昨日のテスト、何枚あった？',
  '忘れないでって言われたのに。',
  '頑張ってって言って',
];
let bad = 0;
for (const [t, k, v] of Y) {
  const r = wits(t, 'ハル'),
    got = r?.do || '-';
  const val = r && (typeof v === 'number' ? (r.sec ?? r.h) : (r.what ?? ''));
  if (got !== k || (v !== undefined && !(typeof v === 'string' ? String(val).includes(v) && (v || val === '') : val === v))) {
    bad++;
    console.log('WRONG', t, '→', JSON.stringify(r), 'wanted', k, v ?? '', 'maybe', maybe(t));
  }
}
for (const t of N) {
  const r = wits(t, 'ハル');
  if (r) {
    bad++;
    console.log('SHOULD GO TO CLAUDE', t, '→', JSON.stringify(r));
  }
}
console.log(`${Y.length + N.length - bad}/${Y.length + N.length} right; menu shown for ordinary talk: ${N.filter(maybe).join(' / ') || 'none'}`);
