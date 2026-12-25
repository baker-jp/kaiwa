'use strict';
// What the AI may do on the user's PC, in one list, and which orders are so plain that she does them by reflex without asking the AI first.
const O = require('./orders.cjs'),
  W = require('./wits.cjs');
const HANDS = `# 頼みごと
相手はパソコンのことも頼んでくる。あなたは本当にできる。せりふは「はいよ」のように短くして、次の行から、することを書く。一行に一つ。頼みが二つあれば二行（四つまで、する順に）。書かなければ何も起きない。やると言ったら必ず書く。書かないのに「やった」と言わない。
する|note|書く文（Notepad++のメモに書き足す）
する|notenew|最初に書く文（新しいメモを開く。書く文がなければ する|notenew）
する|noteopen（メモ帳、Notepad、ノートを前に出す）
する|noteundo（さっき書いた一行を消す）
する|noteread（メモを読む。中身はあとで届く）
する|remember|覚えること（あなたの頭の中だけ）
する|unremember（今覚えたことを忘れる）
する|list|リストに入れるもの
する|listcut|リストから消すもの
する|listread
する|open|アプリかサイトの名前
する|place|アプリの名前（今の窓ならthis）|left、right、max、min、monleft、monright、monnextのどれか
する|side|左に置くアプリ|右に置くアプリ
する|windows（今開いている物を調べる）
する|dm|書く文（Discordで開いている会話に打つだけ。送信は相手が自分でEnterを押す）
する|status|online、idle、dnd、hiddenのどれか（Discordの状態。退席中はidle、取り込み中や邪魔しないでほしい時はdnd、オフラインに見せる時はhidden）
する|saying|Discordの名前の下に出すひとこと（消す時は -）
する|dchat|Discordで開くサーバー、チャンネル、相手の名前（英語の名前なら英語のつづりで。例 underground oven）
する|dvoice|mute、unmute、deafen、undeafen、leaveのどれか（Discordの通話のマイク、音、切断）
する|type|相手が言った通りの文（カーソルの所に打つ）
する|button|画面のボタンの名前（名前が分からなければ「左の動画」「二番目のリンク」など場所でもいい。YouTubeの画面に見えている動画を開く時もこれで、「左上の動画」や題名の一部を書く）
する|press|down、up、top、bottom、tabnext、tabprev、tabclose、tabundo、tabnew、back、forward、reload、full、min、zoomin、zoomout、zoomresetのどれか
する|save（スクショを保存）
する|look（相手の画面を見る。見えたものはあとで届く）
する|page（開いているページを読む。あとで届く）
する|play|曲名 歌手名（気分なら「落ち着く曲」、あなたの好きな曲なら「おまかせ」。音楽はtubeではなくこれ）
する|queue|曲名 歌手名（今の曲の次に流す時）
する|playlist|プレイリストの名前（相手のお気に入りの曲ならliked）
する|spotify|shuffle、noshuffle、repeat、norepeat、like、lyrics、moreのどれか（moreは今の歌手の別の曲）
する|music|pause、resume、next、prevのどれか
する|song（今流れている曲の名前）
する|video|pause、resume、nextのどれか
する|seek|秒数（戻すなら-10）
する|said（動画で今なんて言ったか）
する|shorts|youtubeかtiktok
する|volume|0から100、up、down、muteのどれか（パソコン全体）
する|appvol|アプリの名前（音楽ならmusic、あなたの声ならvoice）|up、down、mute、0から100のどれか
する|word|辞書で引く言葉
する|deck|開くデッキの名前
する|decks（どのデッキに何枚残っているか）
する|quiz（苦手な単語のクイズ）
する|weak（よく間違える単語）
する|mode|focus、study、watch、chat、sleep、normalのどれか
する|timer|分|用件
する|alarm|時:分|用件
する|timerstop
する|timerleft
する|focus（二十五分の集中タイム）
する|lookup|検索する言葉（調べて、結果はあとで届く）
する|weather|町の名前
する|search|検索ページで開く言葉
する|tube|YouTubeで探す言葉
する|file|ファイル名の一部
する|desk（デスクトップを見せる）
する|stat（パソコンの重さを調べる）
する|bg|背景の場所（海、夜の街、カフェ、教室、神社、桜など。元に戻すなら -）
する|wear|あなたの服か物（サンタ、パジャマ、カフェ、セーラー、チェック、桜、黒、いつもの、猫耳、リボン。外す時は「猫耳を外す」）

選び方：
- 「メモ」「メモ帳」「ノート」「書いといて」「Notepad」は、ぜんぶNotepad++。書くならnote、「新しいメモ」ならnotenew、開くだけならnoteopen。openは使わない。「覚えといて」だけの時はremember。
- noteとdmには、頼む言葉を取りのぞいて、残したい中身だけを書く。「牛乳と卵を買うってメモして」→ する|note|牛乳と卵を買う
- 「それ」「さっきの」「もう一つ」「やっぱり」「違う、右」は、〔今の状態〕とここまでの会話から何のことか決める。「それもメモして」なら、直前に話していた中身を書く。
- 違うと言われたら、謝らずに、正しい方をすぐやり直す。メモの書き直しは noteundo のあとに note。
- 言葉がくずれていても、頼みだと分かったら聞き返さずにやる（「スクションとて」はスクショ撮って）。本当に二つに分かれる時だけ、短く聞く。
- ただの話、昔の話、「〜した」という報告、「〜しなきゃ」というひとりごとは、頼みではない。何も書かない。
- 結果があとで届くものは、「ちょっと見るね」とだけ言う。中身を想像で言わない。
- ここにないこと（削除、送信、買い物、アプリを閉じるなど）は、できないとあっさり言う。`;
const PAD = /^(?:メモ帳?|ノート(?:パッド)?|note ?pad(?: ?(?:\+\+|＋＋|プラスプラス))?|ノートパッドプラスプラス|メモパッド|memo ?(?:pad)?)$/i,
  clean = (a) => a.replace(/^「(.*)」$/, '$1').trim(),
  none = (a) => /^(?:なし|-|ー|この|this)?$/.test(a);
/* one line of hers → { job } for jobs.cjs, { old } for the older commands in server.cjs, { look } a glance at the screen */
function step(line, said = '', c = {}) {
  const [k, a = '', b = ''] = line.split(/[|｜]/).map((x) => x.trim()),
    t = clean(a),
    job = (o) => ({ job: o }),
    old = (o) => ({ old: o }),
    wide = (s) => s.normalize('NFKC');
  switch (k) {
    case 'note':
      return t ? job({ do: 'note', what: t.slice(0, 1000), here: c.pad }) : null;
    case 'notenew':
      return job({ do: 'notenew', what: none(t) ? '' : t.slice(0, 1000) });
    case 'noteopen':
      return job({ do: 'noteopen' });
    case 'noteundo':
      return job({ do: 'noteundo' });
    case 'noteread':
      return job({ do: 'noteread', ask: true });
    case 'remember':
      return t ? old({ do: 'memo', what: t.slice(0, 120) }) : null;
    case 'unremember':
      return old({ do: 'unmemo' });
    case 'listcut':
      return t ? old({ do: 'listcut', what: t }) : null;
    case 'listread':
      return old({ do: 'listread' });
    case 'timerstop':
      return old({ do: 'untimer' });
    case 'timerleft':
      return old({ do: 'left' });
    case 'dm':
      return t ? job({ do: 'dm', what: t.slice(0, 1000) }) : null;
    case 'status':
      return /^(?:online|idle|dnd|hidden)$/.test(t) ? job({ do: 'dstatus', to: t }) : null;
    case 'saying':
      return a ? job({ do: 'dsaying', what: none(t) ? '' : t.slice(0, 128) }) : null;
    case 'dchat':
      return t ? job({ do: 'dchat', what: t.slice(0, 60) }) : null;
    case 'dvoice':
      return /^(?:mute|unmute|deafen|undeafen|leave)$/.test(t) ? job({ do: 'dvoice', to: t }) : null;
    case 'button': {
      const no = /^[#＃]\s*(\d{1,2})$/.exec(wide(t));
      return no ? job({ do: 'push', n: +no[1], what: t }) : t ? job({ do: 'push', what: t.slice(0, 30) }) : null;
    }
    case 'side':
      return t && b ? job({ do: 'side', a: t, b: clean(b) }) : null;
    case 'windows':
      return job({ do: 'openlist' });
    case 'look':
      return { look: true };
    case 'page':
      return job({ do: 'page' });
    case 'queue':
      return t ? job({ do: 'queue', what: t.slice(0, 60), sure: true }) : null;
    case 'playlist':
      return t ? job(/^liked$/i.test(t) ? { do: 'list' } : { do: 'list', name: t.slice(0, 40) }) : null;
    case 'spotify':
      return (
        {
          shuffle: job({ do: 'dial', what: 'shuffle', on: true }),
          noshuffle: job({ do: 'dial', what: 'shuffle', on: false }),
          repeat: job({ do: 'dial', what: 'repeat', on: true }),
          norepeat: job({ do: 'dial', what: 'repeat', on: false }),
          like: job({ do: 'heart' }),
          lyrics: job({ do: 'lyrics' }),
          more: job({ do: 'more' }),
        }[t] || null
      );
    case 'song':
      return job({ do: 'playing' });
    case 'video':
      return t === 'next' ? job({ do: 'nextvideo' }) : /^(?:pause|resume)$/.test(t) ? job({ do: 'media', key: t, app: 'video' }) : null;
    case 'said':
      return job({ do: 'said' });
    case 'shorts':
      return job({ do: 'shorts', site: /tik|ティック/i.test(t) ? 'tiktok' : 'youtube' });
    case 'deck': {
      const d = c.deck?.(t);
      return d ? job({ do: 'deck', deck: d }) : job({ do: 'nodeckname' });
    }
    case 'decks':
      return job({ do: 'decks' });
    case 'quiz':
      return job({ do: 'quiz' });
    case 'weak':
      return job({ do: 'weak' });
    case 'volume':
      if (/^(?:up|down)$/.test(t)) return old({ do: 'volume', by: t === 'up' ? 10 : -10 });
      if (t === 'mute') return old({ do: 'mute' });
      break;
    case 'open':
    case 'go':
      if (PAD.test(t)) return job({ do: /新し|もう一つ|new/i.test(said) ? 'notenew' : 'noteopen' });
      break;
    case 'mode':
      if (t === 'sleep') return job({ do: 'mode', to: 'sleep' });
      break;
    case 'bg':
      if (t === '-') return old({ do: 'bg', what: '-' });
      break;
    case 'press':
      if (t === 'zoomreset') return old({ do: 'press', key: t });
      break;
  }
  const n = O.obey(line, said);
  if (n) return job(n);
  const w = W.obey(line, true, said);
  return w ? old(w) : null;
}
/* Reflexes: quick things where waiting for the AI would only be slow. Everything that names, writes or refers to something goes to the AI unless the sentence is plain. */
const QUICK =
  /^(?:media|seek|volume|mute|appvol|herself|press|time|date|stat|desk|noteend|noteundo|noteread|notenew|noteopen|notestart|quizanswer|quiz|hold|janken|hand|coin|dice|pun|riddle|timer|alarm|left|untimer|pomo|unpomo|ducking|pace|mode|modeset|tr|subs|nextvideo|short|shorts|said|saidword|playing|liked|like|opinion|count|countleft|rate|hint|lastword|decks|weak|words|ankirun|tomorrow|newcards|cardlater|cardflag|cardedit|uncard|openlist|listread|save|lock|redo|again|morning|night|news|source|weather|spot|clip|look|page|about|wear|bg|define|unmemo|deck|hascard|pick|nodeckname|minedeck|mineall|other)$/;
const POINT =
  /(?:じゃなく|じゃない(?:よ|って|、)|違う|ちがう|そうじゃ|やっぱ|(?:それ|あれ|さっきの|今の|その|あの|前の|もう一つ|もう一個|ついでに|あと、|それから|そして)(?!曲|動画|画面|窓|ウィンドウ|タブ|ページ|単語|言葉|カード|文|セリフ|せりふ|とこ|ところ|時間)|だけど|けど、|から、|ので、|たら、)/;
const VERBS = /(?:て(?!る|た|い|ん|も|は|き)|で(?=、)|てから|てくれ|てほしい|といて|どいて)/g;
function reflex(w, text, { sure = 0, exact = true } = {}) {
  // true = do it now
  const s = String(text).replace(/[。！!？?\s]+$/, ''),
    two = (s.match(VERBS) || []).length > 1 && /て、|で、|てから|てそれ/.test(s);
  if (!w) return false;
  if (w.do === 'modeset') return true;
  if (
    two ||
    (POINT.test(s) &&
      !/^(?:noteundo|noteread|lastword|unmemo|uncard|redo|again|seek|said|saidword|tr|spot|opinion|like|media|hint|look|other|clip|source|untimer|cardlater|cardflag)$/.test(
        w.do,
      ))
  )
    return false;
  if (!exact && !/^(?:media|seek|volume|appvol|press|subs|nextvideo|short|said|playing)$/.test(w.do)) return false;
  if (QUICK.test(w.do)) return true;
  if (w.do === 'note') return !!w.dict || (!!w.what && !w.last && sure > -0.12);
  if (w.do === 'play') return !!(w.fav || w.any || w.mood) || (!!w.sure && sure > -0.12);
  return s.length <= 18 && sure > -0.12; // names and free text: only when it was heard clearly
}
/* What she did, for "それ" and "違う" */
const NAME = {
  note: (o) => `メモに「${o.what}」と書いた`,
  notenew: (o) => `新しいメモを開いた${o.what ? `。「${o.what}」と書いた` : ''}`,
  noteopen: () => 'Notepad++を前に出した',
  noteundo: () => 'メモの最後の一行を消した',
  noteread: () => 'メモを読んだ',
  dm: (o) => `Discordに「${o.what}」と打った。まだ送っていない`,
  dstatus: (o) =>
    `Discordの状態を${{ online: 'オンライン', idle: '退席中', dnd: '取り込み中', hidden: 'オフライン表示' }[o.to]}にした${o.was ? `（前は${o.was}）` : ''}`,
  dsaying: (o) => (o.what ? `Discordのひとことを「${o.what}」にした${o.was ? `（前は「${o.was}」）` : ''}` : 'Discordのひとことを消した'),
  dchat: (o) => `Discordで「${o.what}」を開いた`,
  dvoice: (o) =>
    `Discordの通話で${{ mute: 'マイクを切った', unmute: 'マイクを入れた', deafen: '音も切った', undeafen: '音を戻した', leave: '通話を切った' }[o.to]}`,
  memo: (o) => `「${o.what}」を頭の中で覚えた`,
  unmemo: () => '覚えたことを一つ忘れた',
  open: (o) => `${o.what}を開いた`,
  go: (o) => `${o.what}を前に出した`,
  place: (o) =>
    `${o.who || '今の窓'}を${{ left: '左半分', right: '右半分', max: '最大', min: '最小', monleft: '左のモニター', monright: '右のモニター', monnext: '隣のモニター', restore: '元の大きさ' }[o.to] || o.to}にした`,
  side: (o) => `${o.a}と${o.b}を並べた`,
  play: (o) => `${o.what || o.say || '自分で選んだ曲'}をかけた`,
  media: (o) =>
    `${o.app === 'video' ? '動画' : '音楽'}を${{ pause: '止めた', resume: '再生した', next: '次にした', prev: '前にした', play: '止めたか再生した' }[o.key]}`,
  appvol: (o) => `${o.app === '*music' ? '音楽' : o.app}の音量を変えた`,
  volume: () => '全体の音量を変えた',
  timer: (o) => `${Math.round(o.sec / 6) / 10}分のタイマーをかけた${o.what ? `（${o.what}）` : ''}`,
  alarm: (o) => `${o.h}時${o.m || ''}${o.m ? '分' : ''}のアラームをかけた`,
  listadd: (o) => `リストに${o.what}を入れた`,
  listcut: (o) => `リストから${o.what}を消した`,
  mine: (o) => `${o.what || '今の文'}をカードにした`,
  define: (o) => `「${o.what || ''}」の意味を教えた`,
  mode: (o) => `${o.to}モードにした`,
  deck: (o) => `デッキ「${o.deck}」を開いた`,
  bg: (o) => `背景を${o.what}にした`,
  wear: (o) => `${o.what || '服'}を${o.off ? '外した' : '着た'}`,
  push: (o) => `「${o.what}」のボタンを押した`,
  file: (o) => `ファイル「${o.name || '最新のもの'}」を開いた`,
  tube: (o) => `YouTubeで「${o.what}」を探した`,
  search: (o) => `「${o.what}」の検索ページを開いた`,
  type: (o) => `「${o.what}」と打った`,
  press: (o) => `${o.key}を押した`,
};
const told = (o) => (NAME[o.do] ? NAME[o.do](o) : null);
const maybe = (t) =>
  /(?:て|で|といて|どいて|ちょうだい|くれる|くれない|もらえる|お願い|頼む|ほしい|たい(?:んだけど|な)?|かな|よう|ろう|open|close|write|play|show|put|turn|make|note|memo|send)[。？?！!、]*$/i.test(
    String(t).trim(),
  ) ||
  /ディスコード|discord|メモ|ノート|notepad|アンキ|スポティファイ|タイマー|アラーム|リスト|ウィンドウ|画面|開いて|書いて|送って|覚えて|調べて|please/i.test(
    t,
  );
module.exports = { maybe, HANDS, step, reflex, told, PAD };
