'use strict';
// Things she can say without asking the AI. {x} is filled in on the spot. If the character card changes, Haiku rewrites them once in her new way of talking.
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto');
const BANK = {
  // id: [face, ...ways to say it]
  mthat: ['happy', 'はいよ、それね。', 'オッケー、それかける。'],
  mlist: ['happy', 'プレイリストの{x}ね。', '{x}ね、流すよ。'],
  mhearts: ['happy', 'お気に入りの曲ね。趣味チェックの時間だ。', 'お気に入り、流すね。'],
  mnolist: ['think', '{x}ってプレイリスト、見つからなかった。'],
  mqueue: ['happy', '次に{x}ね、入れとく。', 'はいよ、次は{x}。'],
  mmore: ['happy', '{x}ね、ほかのもかけるよ。'],
  mheart: ['happy', 'スポティファイのお気に入りに入れたよ。'],
  novideo: ['think', '動画が見つからない。ユーチューブ、開いてる？'],
  mplay: ['happy', '{x}ね、かけるよ。', 'はーい、{x}。', 'いいね、{x}。'],
  mfav: ['tease', '私に選ばせたね？じゃあ、{x}。', 'いいの？じゃあ、{x}。文句は受けつけません。', 'はい、{x}。これは譲れない。'],
  mpick: ['happy', 'じゃあ、{x}とか。', '{x}、どう？', '今の気分は、{x}かな。'],
  mtake: ['happy', '{x}。', 'これね、{x}。'],
  mnow: ['neutral', 'これは、{x}。', '{x}だよ。'],
  mnone: ['think', '{x}って曲、見つからなかった。', '{x}？それ、本当にある曲？'],
  mfail: ['think', 'ごめん、うまく再生できなかった。検索だけ開いといたから、選んで。'],
  mshow: ['happy', '{x}、出しといたよ。', 'はい、{x}。好きなの選んで。'],
  mnothing: ['think', '今、何も流れてないよ。'],
  mlike: ['happy', 'お、いい趣味。覚えとく。', '覚えたよ。今度、勝手にかけるね。'],
  mliked: ['happy', '好きって言ってたのは、{x}とか。', '{x}。だいぶ聴いてるよね。'],
  avolno: ['think', '{x}、今は音出してないみたい。'],
  quieter: ['shy', 'このくらい？', 'じゃあ、ちょっと小声で。'],
  louder: ['happy', 'これで聞こえる？', 'はーい、元気めで。'],
  duckon: ['happy', 'わかった。話す時だけ、音楽を下げるね。'],
  duckoff: ['neutral', 'わかった、音楽はそのままにしとくね。'],
  vsaid: ['neutral', '「{x}」って言ってたよ。', '「{x}」だって。'],
  nocap: ['think', 'ごめん、今の聞き取れなかった。字幕がないみたい。', 'うーん、私も聞き逃した。画面を見せてくれたら、いけるかも。'],
  shopen: [
    'happy',
    'いいね、見よう。つまんなかったら「次」って言って。',
    '来た。時間が溶けるやつ。',
    'よし、一本だけね。うそ、絶対一本じゃ済まない。',
  ],
  shend: ['happy', 'はーい。何分たったかは、見ないでおこう。', 'おしまい。けっこう見たね。'],
  cardmake: ['happy', '{x}ね、カードにするね。', 'はーい、{x}。ちょっと待ってて。'],
  cardpick: ['think', '{x}でいい？作り始めちゃうね。', 'たぶん{x}だよね。作るね。'],
  carddone: ['happy', '{x}、入れといたよ。', '{x}のカード、できた。'],
  cardhave: ['tease', '{x}、もう入ってるよ。忘れてたでしょ。', 'あれ、{x}はもうあるよ。'],
  cardno: ['think', 'ごめん、カードがうまく作れなかった。'],
  cardgone: ['neutral', '{x}のカード、消したよ。'],
  noword: ['think', '今の文、もう知ってる言葉ばっかりだと思うけど。どの言葉？'],
  nosent: ['think', 'どの文のこと？もう一回教えて。'],
  noanki2: ['think', 'アンキが開いてないみたい。'],
  cardsmake: ['happy', '{x}個あるから、順番に作っとくね。'],
  cardsdone: ['happy', '{x}枚、入れといたよ。', '終わったよ。新しいの、{x}枚。'],
  cardshad: ['tease', 'ぜんぶ、もうアンキに入ってた。'],
  words: ['happy', '今日は、{x}。カードにする？', '今日出てきたのは、{x}。'],
  wordsok: ['happy', '今日は、{x}。もうカードにしてあるよ。'],
  nowords: ['think', '今日はまだ、何も聞かれてないよ。'],
  decks: ['neutral', '今日残ってるのは、{x}。', '{x}。さあ、どれからいく？'],
  deckclear: ['laugh', '残りゼロ。全部終わってるよ。すごくない？'],
  deckgo: ['happy', '{x}ね。いこう。', 'はい、{x}。始めるよ。'],
  deckempty: ['happy', '{x}、今日はもう終わってるよ。'],
  decknone: ['think', 'そのデッキはないかも。あるのは、{x}。'],
  deckmine: ['happy', 'わかった。新しいカードは、これから{x}に入れるね。'],
  hasyes: ['happy', '{x}'],
  hasno: ['think', '{x}は、まだ入ってないよ。カードにする？', '{x}、まだないね。作ろうか？'],
  weak: ['tease', '最近よく負けてるのは、{x}。', '{x}。このへん、苦手でしょ。'],
  weaknone: ['happy', '今週は、ほとんど間違えてないよ。'],
  quiz1: ['tease', 'よし、いくよ。{x}。さて、何でしょう。'],
  quizok: ['laugh', '正解！{x}', 'さすが。{x}', 'お、早い。{x}'],
  quizgive: ['tease', '答えは、{x}', '残念、{x}'],
  quizno: ['tease', 'ちがーう。もう一回。', 'おしい。のかな？もう一回。'],
  quizstop: ['neutral', 'はーい、クイズはここまで。'],
  ankirun: ['surprised', '{x}連続だよ。ちょっと引くくらい、えらい。', '{x}続いてる。私のダイエットより長い。'],
  tomorrow: ['neutral', '明日は、今のところ{x}。'],
  newcards: ['happy', '最近入れたのは、{x}とか。画面にも出しといたよ。'],
  newnone: ['think', '最近は、新しいカードないね。'],
  cardshow: ['happy', 'はい、出しといたよ。'],
  cardedit: ['happy', '編集の画面、出したよ。'],
  cardlater: ['neutral', 'わかった、{x}に出すね。'],
  noteopen: ['happy', 'はい、Notepad++。', 'メモ帳、出したよ。', 'どうぞ、書いて書いて。'],
  dstatus: ['happy', '{x}にしといたよ。', 'はい、{x}。'],
  dsaying: ['happy', 'ひとこと、変えといたよ。', '書き換えた。いい感じ。'],
  dsayoff: ['happy', 'ひとこと、消しといた。'],
  dchat: ['happy', 'はい、開いたよ。', 'ここだよね。'],
  nochat3: ['think', '{x}、Discordで見つからなかった。', '{x}が見当たらないなあ。'],
  dvoice: ['happy', 'はい、{x}。', '{x}ね、できた。'],
  nocall: ['tease', '通話、入ってないみたいだけど。'],
  dmready: ['happy', '書いといたよ。送るのは自分でね。', 'はい、打っといた。確認してからEnter押して。', '書けたよ。送信はそっちに任せた。'],
  nochat: ['think', 'ディスコードの会話、先に開いてくれる？', '書く所が見つからないや。会話を開いといて。'],
  nowin: ['think', '{x}、開いてないみたい。'],
  openlist: ['neutral', '今開いてるのは、{x}。'],
  noopen: ['neutral', '何も開いてないよ。'],
  pushno: ['think', '{x}っていうの、見つからなかった。'],
  pushnever: ['think', 'それは怖いから、自分で押して。'],
  notenew: ['happy', '新しいメモ、開いたよ。', 'はい、まっさらなやつ。何書く？'],
  notestart: ['happy', 'どうぞ。終わったら「以上」って言って。'],
  noteend: ['happy', 'はい、{x}行書いといたよ。'],
  notezero: ['think', '何も書かなかったけど、いいの？'],
  noted: ['happy', '書いといたよ。', 'メモした。'],
  nonote: ['think', 'ごめん、メモ帳に書けなかった。'],
  nonote2: ['think', 'メモ帳、開いてないみたい。'],
  noteempty: ['tease', 'まっしろだよ。'],
  fileopen: ['happy', '{x}、開いたよ。', 'これかな、{x}。'],
  fileshow: ['happy', 'あったよ、{x}。場所を出しとくね。'],
  nofile: ['think', '{x}、見つからなかった。'],
  modefocus: ['happy', '了解。静かにしてるから、がんばって。', '集中モードね。用があったら呼んで。'],
  modeon: ['happy', '{x}モードね。', 'はい、{x}モード。'],
  modeoff: ['happy', '{x}モード、おしまい。おつかれ。', 'はい、いつもの私に戻るね。{x}モード、終わり。'],
  modenone: ['think', '今は、ふつうのままだよ。'],
  modeset: ['happy', '覚えた。次から{x}モードで、それもやるね。'],
  source: ['happy', 'これ見て言ってた。', 'はい、このページ。'],
  nosource: ['think', 'ごめん、どのページか分からなくなっちゃった。'],
  reading: ['think', 'ちょっと読むね。', 'どれどれ。'],
  newsopen: ['think', 'ちょっと見てくるね。', '待ってね、今見てる。'],
  comparing: ['think', '比べてみるね。ちょっと待って。'],
  morning: ['happy', 'おはよう。{x}', 'おはよ。私、まだ半分寝てる。{x}'],
  morninglate: ['tease', 'おはよう、っていう時間？{x}', 'やっと起きた。{x}'],
  night: ['happy', 'おやすみ。いい夢見てね。私の出演料は、あとで請求する。', 'おやすみ。ちゃんと布団かけなよ。', 'おやすみ。また明日ね。'],
  nightanki: ['happy', 'おやすみ。今日はカード{x}もやったんだから、堂々と寝ていいよ。', 'おやすみ。{x}やった人は、よく眠れます。'],
  open: ['happy', 'はーい、{x}ね。', '{x}、開いたよ。', 'りょうかい、{x}ね。'],
  search: ['happy', '{x}、調べるね。', 'はーい、これかな。'],
  tube: ['happy', '{x}ね、探してみる。', 'いいね、{x}。'],
  timer: ['happy', '{x}ね。時間になったら言うよ。', 'わかった、{x}ね。'],
  alarm: ['happy', '{x}ね。ちゃんと声かけるから。', 'わかった、{x}に言うね。'],
  ring: ['surprised', 'ねえ、時間だよ。', 'はい、時間になったよ。'],
  ringfor: ['surprised', 'ねえ、時間だよ。{x}。', 'はい、時間。{x}だって。'],
  late: ['shy', 'ごめん、{x}の時間、もう過ぎちゃってた。'],
  left: ['neutral', 'あと{x}だよ。'],
  notimer: ['think', 'タイマー、何も動いてないよ。'],
  untimer: ['neutral', 'タイマー、消しといたよ。', 'わかった、なしにするね。'],
  time: ['neutral', '今、{x}だよ。', '{x}だよ。'],
  timelate: ['tease', '{x}だよ。まだ起きてるの？', 'もう{x}だよ。寝なくていいの？'],
  date: ['neutral', '今日は{x}だよ。'],
  volume: ['neutral', 'このくらいでどう？', 'はい、変えたよ。'],
  mute: ['neutral', '音、消したよ。'],
  media: ['neutral', 'はーい。', 'はい、どうぞ。'],
  desk: ['neutral', 'はい、片づけたよ。'],
  slow: ['happy', 'わかった、このくらいで話すね。'],
  fast: ['happy', 'りょうかい、ちょっと速くするね。'],
  memo: ['happy', 'うん、覚えとく。', 'わかった、忘れないようにするね。', 'メモしといたよ。'],
  unmemo: ['neutral', 'わかった、今のは忘れるね。'],
  cant: ['think', 'ごめん、それは今うまくできなかった。'],
  kstart: ['happy', 'よし、始めよっか。', 'はーい、開いたよ。'],
  kalready: ['tease', 'もう開いてるよ。'],
  knodeck: ['think', 'どのデッキか分かんないや。最初だけ、開いてくれる？'],
  kundo: ['neutral', 'はい、戻したよ。', '戻しといた。'],
  knothing: ['think', '戻すカード、ないみたい。'],
  kskip: ['neutral', 'これは、しばらくお休みね。'],
  kstop: ['happy', 'おつかれ。今日はここまでね。', 'はーい、おしまい。'],
  ksync: ['neutral', '同期しといたよ。'],
  kno: ['think', 'あれ、アンキが聞いてくれない。'],
  bg: ['happy', 'じゃーん、{x}に来たよ。', 'はい、{x}に到着！', '{x}に引っ越したよ。どう？'],
  puton: ['tease', '{x}、つけてみた。どう？', 'はい、{x}。ほめていいよ。', 'じゃーん、{x}。'],
  takeoff: ['neutral', '{x}、外したよ。', 'はい、{x}はここまでね。'],
  alloff: ['neutral', 'はい、全部外したよ。', 'すっきりした。'],
  wear: ['happy', 'じゃーん、{x}！どう？', 'はい、着替え完了。{x}だよ。', '{x}にしてみた。似合ってるでしょ。'],
  find: ['think', 'ちょっと待ってね、調べる。', '調べるね。その間、しゃべってていいよ。', 'お、任せて。探してくる。'],
  say: ['tease', '{x}'],
  press: ['neutral', 'はーい。', 'はい。', 'ほい。'],
  go: ['neutral', 'はい、{x}。'],
  saved: ['happy', 'パシャ。ピクチャに入れといたよ。', '撮ったよ。ピクチャの中ね。'],
  typed: ['neutral', 'はい、打ったよ。', '書いといたよ。送るのは自分でね。'],
  secret: ['surprised', 'それ、パスワードっぽいから見ないでおくね。'],
  noclip: ['think', 'コピーした文字、何もないみたい。'],
  listadd: ['happy', '{x}ね、リストに入れたよ。', 'はい、{x}、追加。'],
  listread: ['neutral', 'リストはね、{x}。', '{x}、だよ。'],
  nolist: ['neutral', 'リスト、今は空っぽだよ。'],
  listcut: ['happy', '{x}、消しといたよ。', '{x}、終わりね。えらい。'],
  listclear: ['happy', 'リスト、きれいにしたよ。'],
  pomo: ['happy', 'よし、二十五分集中ね。私も静かにしてる。', '集中タイム、スタート。終わったら呼ぶね。'],
  prest: ['laugh', 'はい、二十五分！五分休も。立って伸びて。', 'おつかれ。五分休憩ね。目、休めなよ。'],
  pwork: ['happy', '休憩おわり。もう一回、二十五分いくよ。', 'はい、戻っておいで。次の二十五分。'],
  unpomo: ['happy', '集中タイム、おしまい。おつかれさま。'],
  stat: ['think', '{x}'],
  dgame: ['happy', 'お、{x}？いいなあ、私もやりたい。', '{x}だ。負けたら教えてね、笑うから。'],
  dart: ['surprised', 'お、絵描いてるの？できたら見せて。', '絵の時間だ。じゃましないでおくね。'],
  dcode: ['tease', 'お、何か作ってる。バグったら聞くだけ聞くよ。', '出た、仕事モード。'],
  dlong: ['think', 'ねえ、もう{x}分だよ。ちょっと立って伸びたら？', '{x}分ぶっ通しだよ。水飲んだ？'],
  pun: [
    'laugh',
    'アルミ缶の上に、あるみかん。……どう、さむい？',
    '電話に、だれも出んわ。……ふふ。',
    'トイレに行っといれ。……はい、笑って。',
    'このイクラ、いくら？……ね、天才でしょ。',
    'カレーは、かれえ。……だめ？',
    '猫が、寝込んだ。……かわいいでしょ。',
    'ニューヨークで、入浴。……おしゃれでしょ。',
    '内容が、ないよう。……今の私の話だよ。',
    'スキーが、好きー。……ゲレンデで言って。',
    'その傘、貸さない。……雨の日用ね。',
    '紅茶が、凍っちゃった。……さむいでしょ。',
    'ラクダに乗ると、楽だ。……一回言ってみたかった。',
    'イルカは、いるか？……いたら返事して。',
    '下手なしゃれは、やめなしゃれ。……はい、私のことね。',
    'サイが、うるさい。……動物園で言うやつ。',
    '草が、くさっ。……これが一番くだらない。',
    'ワニが、輪になって踊る。……想像したら負け。',
    'タイが食べたい、ってタイ人が。……二段重ねだよ。',
  ],
  coin: ['happy', 'えいっ。……{x}！', 'はい、{x}が出たよ。'],
  dice: ['happy', 'ころころ……{x}！'],
  pick: ['think', 'うーん、{x}！', '{x}かな。なんとなくだけど。'],
  janken: ['tease', 'いいよ。最初はグー、じゃんけん、ぽん。', 'お、勝負する？じゃんけん、ぽん。'],
  jwin: ['laugh', '{x}！やった、私の勝ち。', '{x}。ふふ、弱いなあ。'],
  jlose: ['angry', '{x}。えー、負けた。もう一回！', '{x}……くやしい。'],
  jdraw: ['surprised', '{x}。あいこだ。もう一回、ぽん。'],
  /* Anki */
  start: ['happy', 'お、アンキの時間だね。となりで見てるよ。', 'アンキ始めるんだ。よし、やろう。', 'お、えらい。今日もやるんだ。'],
  startn: ['happy', 'アンキだね。あと{x}枚、いけるいける。', '今日は{x}枚か。となりにいるね。'],
  back: ['happy', 'おかえり。続き、やろっか。'],
  run10: ['happy', '十枚連続！いい調子じゃん。', 'お、止まらないね。', 'さっきから全部合ってる。'],
  run25: ['surprised', 'え、二十五枚連続？すごくない？', '今日、冴えてるね。'],
  run50: ['laugh', '五十枚連続って、もう先生じゃん。'],
  broke: ['tease', 'あー、連続記録、止まっちゃった。', '惜しい。いいところまでいってたのに。'],
  again2: ['tease', '「{x}」、また来たね。', '「{x}」、手ごわいなあ。'],
  again3: ['sad', '「{x}」、今日はずっとこれだね。', '「{x}」って、ほんとに意地悪。'],
  got: ['laugh', '「{x}」、やっと勝ったね！', 'お、「{x}」いけた。よかったあ。'],
  lost: ['sad', 'あー、「{x}」。前は覚えてたのにね。', '「{x}」、久しぶりすぎたかな。'],
  slow1: ['think', 'まだ考えてる？ゆっくりでいいよ。', 'うーん、出てきそう？', '分かんなかったら、めくっちゃえ。'],
  stop1: ['tease', 'おーい、手が止まってるよ。', 'ねえ、スマホ見てるでしょ。'],
  quick: ['surprised', 'はやっ。今の、見た瞬間でしょ。', '一秒もかかってないじゃん。'],
  n50: ['happy', '今日はもう{x}枚だって。', '{x}枚いったよ。いいペース。'],
  n100: ['laugh', '{x}枚！すごい、ちょっと休む？', 'もう{x}枚だよ。私なら寝てる。'],
  half: ['happy', '半分終わったよ。残り{x}枚。'],
  last10: ['happy', 'あと{x}枚！もうちょっと。', '残り{x}枚だよ、がんばれ。'],
  done: ['laugh', '終わったー！今日は{x}枚。おつかれさま。', 'おつかれ！{x}枚、ちゃんとやりきったね。'],
  rough: ['sad', '今日はちょっと難しいね。こういう日もあるよ。', '間違えた分だけ、あとで残るから大丈夫。'],
  rest: ['think', 'もう{x}分やってるよ。水飲んだ？', '{x}分たったよ。ちょっと目、休めよ。'],
  late2: ['tease', 'こんな時間までアンキ？明日にすればいいのに。'],
  count: ['happy', '今日は{x}枚やったよ。', '{x}枚だね。'],
  countleft: ['neutral', 'あと{x}枚残ってるよ。', '残り{x}枚だよ。'],
  rate: ['think', 'さっきからの正解率は{x}パーセントだよ。'],
  hint: ['tease', 'しょうがないなあ。最初の音は「{x}」。', '「{x}」で始まるよ。'],
  lastword: ['neutral', 'さっきのは「{x}」だよ。'],
  noanki: ['think', 'アンキ、今は開いてないみたい。'],
  nohint: ['think', 'うーん、これはヒント出せないや。'],
};
const RIDDLES = [
  ['パンはパンでも、食べられないパンは？', 'フライパン'],
  ['いつも怒られてる、虫は？', 'コオロギ（こら、起き！ではなく、しかられ役の「コラ」とも）'],
  ['冷蔵庫の中にいる、動物は？', 'ゾウ（れいぞうこ）'],
  ['逆立ちすると、軽くなる動物は？', 'イルカ（反対から読むと、かるい）'],
  ['切っても切っても、切れないものは？', '水'],
  ['使う時に投げて、使わない時に引きあげるものは？', 'いかり（船の錨）'],
  ['九つ集まると、苦しくなる場所は？', '（なし）'],
  ['上は大水、下は大火事。なーんだ？', 'お風呂'],
  ['十人のお坊さんが乗った船が沈みそう。どうして助かった？', '（なし）'],
  ['新聞紙の上に乗ってる、鳥は？', '（なし）'],
  ['入る時は一つなのに、出る時は二つ。なーんだ？', 'ズボン'],
  ['朝は四本、昼は二本、夜は三本足。なーんだ？', '人間（赤ちゃんは四つんばい、年をとるとつえ）'],
  ['とっても、とっても、減らないものは？', '写真、または年'],
  ['自分のものなのに、ほかの人のほうがよく使うものは？', '名前'],
  ['世界の真ん中にいる虫は？', '蚊（せ、か、い）'],
  ['お父さんが嫌いな果物は？', 'パパイヤ'],
  ['かけたり割ったりするのに、こわれないものは？', '計算'],
  ['食べると安心する、ケーキは？', 'ホットケーキ（ほっとする）'],
].filter(([, a]) => !/なし|コオロギ/.test(a));
const all = (b) => Object.entries(b).flatMap(([k, [look, ...l]]) => l.filter((t) => !t.includes('{x}')).map((t) => [t, look]));
class Lines {
  constructor(dir) {
    this.file = path.join(dir, 'lines.json');
    this.bank = BANK;
    this.past = [];
    try {
      const s = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.key = s.key;
      this.bank = { ...BANK, ...s.bank };
    } catch {
      this.key = null;
    }
  }
  get(id, x = '', y = '') {
    const [look, ...l] = this.bank[id] || BANK[id],
      f = l.filter((t) => !this.past.includes(t)),
      p = f.length ? f : l,
      t = p[Math.floor(Math.random() * p.length)];
    this.past = [t, ...this.past].slice(0, 30);
    return { say: t.replace('{x}', x), voice: t.replace('{x}', y || x), look };
  }
  static keyOf(card, start) {
    const s = JSON.stringify([card.life, card.heart, card.talk, card.tie, card.call]);
    return s === JSON.stringify([start.life, start.heart, start.talk, start.tie, start.call])
      ? null
      : crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
  }
  async restyle(card, start, ask) {
    // ask(system, text) → Haiku's answer
    const key = Lines.keyOf(card, start);
    if (key === (this.key || null)) return false;
    if (!key) {
      this.key = null;
      this.bank = BANK;
      try {
        fs.unlinkSync(this.file);
      } catch {
        /* none */
      }
      return true;
    }
    const flat = Object.entries(BANK).flatMap(([k, [, ...l]]) => l.map((t, i) => [`${k}.${i}`, t])),
      bank = {};
    let good = 0;
    for (let i = 0; i < flat.length; i += 45) {
      const r = await ask(
        `せりふを、次の人の話し方に書きかえる。\n性格：${card.heart}\n話し方：${card.talk}\n二人の関係：${card.tie}${card.call ? `\n相手の呼び方：${card.call}（たまにだけ）` : ''}\n\n一行に一つ、「番号|せりふ」だけを書く。番号はそのまま。意味と長さは変えない。{x} は必ず一回残す（元にない行には足さない）。絵文字、かっこ、英字は使わない。`,
        flat
          .slice(i, i + 45)
          .map(([k, t]) => k + '|' + t)
          .join('\n'),
      );
      if (!r) return false;
      for (const l of r.split('\n')) {
        const m = l.match(/^\s*([a-z0-9]+)\.(\d)\s*[|｜]\s*(.+?)\s*$/i);
        if (!m || !BANK[m[1]]) continue;
        const old = BANK[m[1]][+m[2] + 1];
        if (!old || old.split('{x}').length !== m[3].split('{x}').length || m[3].length > old.length * 2 + 12) continue;
        (bank[m[1]] ||= [...BANK[m[1]]])[+m[2] + 1] = m[3];
        good++;
      }
    }
    if (good < flat.length * 0.6) return false;
    this.key = key;
    this.bank = { ...BANK, ...bank };
    fs.writeFileSync(this.file, JSON.stringify({ key, bank }));
    return true;
  }
  all() {
    return all(this.bank);
  }
}
module.exports = { Lines, BANK, RIDDLES };
