'use strict';
// What Claude may do on his PC, in one list, and which orders are so plain that she does them by reflex without asking Claude first.
const O = require('./orders.cjs'), W = require('./wits.cjs');
const SHOW = `
- 三つ以上ある物、手順、比べた結果、住所や長い数字は、声では一番大事な所だけ短く言って、残りを画面に出す：する|show|題|一つ目；二つ目；三つ目　比べる時は一つを「名前：値段：ひとこと」のように「：」で区切る。八つまで。画面に出したとは、わざわざ言わない。ふつうの会話では使わない。`;
const HANDS = `# 頼みごと
相手はパソコンのことも頼んでくる。あなたは本当にできる。せりふは「はいよ」のように短くして、次の行から、することを書く。一行に一つ。頼みが二つあれば二行（四つまで、する順に）。書かなければ何も起きない。やると言ったら必ず書く。書かないのに「やった」と言わない。
する|note|書く文（Notepad++のメモに書き足す）
する|notenew|最初に書く文（新しいメモを開く。書く文がなければ する|notenew）
する|noteopen（メモ帳、Notepad、ノートを前に出す）
する|noteundo（さっき書いた一行を消す）
する|noteread（メモを読む。中身はあとで届く）
する|remember|覚えること（あなたの頭の中だけ）
する|unremember（今覚えたことを忘れる）
する|learn|言い方|意味（「〜って言ったら〜してね」「〜は〜のことね」と、言い方を教わった時だけ。例 する|learn|いつもの|落ち着く曲をかける）
する|unlearn|言い方（教わった言い方ややり方を忘れる。「それ」なら それ）
する|list|リストに入れるもの
する|listcut|リストから消すもの
する|listread
する|open|アプリかサイトの名前（YouTubeのように有名な物は名前。ほかのサイトは、本当に知っている時だけ geoguessr.com のようにアドレスで。知らなければ search）
する|place|アプリの名前（今の窓ならthis）|monleft、monmid、monright、monmain、monnext、left、right、max、minのどれか（monは画面そのもの。「メインの画面」はmonmain。「左の画面に」「左に持ってって」はmonleft。leftとrightは、一つの画面の半分に置く時だけ）
する|side|左に置くアプリ|右に置くアプリ
する|windows（今開いている物を調べる）
する|dm|書く文（Discordで開いている会話に打つだけ。送信は相手が自分でEnterを押す）
する|status|online、idle、dnd、hiddenのどれか（Discordの状態。退席中はidle、取り込み中や邪魔しないでほしい時はdnd、オフラインに見せる時はhidden）
する|saying|Discordの名前の下に出すひとこと（消す時は -）
する|dchat|Discordで開くサーバー、チャンネル、相手の名前（英語の名前なら英語のつづりで。例 underground oven）
する|dvoice|mute、unmute、deafen、undeafen、leaveのどれか（Discordの通話のマイク、音、切断）
する|type|相手が言った通りの文（カーソルの所に打つ）
する|button|画面のボタンの名前（名前が分からなければ「左の動画」「二番目のリンク」など場所でもいい。YouTubeの画面に見えている動画を開く時もこれで、「左上の動画」や題名の一部を書く）
する|fill|欄の名前|文字（開いているページの入力欄に入れる。検索欄は「検索」。サイトの中で検索する時もこれ）
する|keys|ctrl+b|何をするキーか（使っているアプリやサイトのショートカットを、本当に知っている時だけ。例 する|keys|ctrl+shift+n|新しいフォルダー。Enter、Delete、閉じるキー、送るキーは使えない。Discordでは使わない）
する|goto|言葉（開いているページの、その見出しや言葉の所まで動かす）
する|press|down、up、top、bottom、tabnext、tabprev、tabclose、tabundo、tabnew、back、forward、reload、full、min、zoomin、zoomout、zoomresetのどれか
する|save（スクショを保存）
する|look（相手の画面を見る。見えたものはあとで届く）
する|page（開いているページを読む。あとで届く）
する|play|曲名 歌手名（気分なら「落ち着く曲」、あなたの好きな曲なら「おまかせ」。音楽はtubeではなくこれ）
する|queue|曲名 歌手名（今の曲の次に流す時）
する|album|歌手名のアルバム名（丸ごと流す時。「ドレイクのMore Life」のように、題名は本当の表記で。一番新しいのなら「最新 歌手名」、今の曲のアルバムなら「これ」）
する|playlist|プレイリストの名前（相手のお気に入りの曲ならliked）
する|spotify|shuffle、noshuffle、repeat、norepeat、like、lyrics、moreのどれか（moreは今の歌手の別の曲）
する|music|pause、resume、next、prevのどれか
する|song（今流れている曲の名前）
する|video|pause、resume、nextのどれか
する|seek|秒数（戻すなら-10）
する|said（動画で今なんて言ったか）
する|shorts|youtubeかtiktok
する|volume|0から100、up、down、muteのどれか（パソコン全体。「パソコンの」「全体の」と言われた時か、何も流れていない時だけ）
する|appvol|アプリの名前（音楽ならmusic、あなたの声ならvoice）|up、down、mute、0から100のどれか
する|word|辞書で引く言葉
する|mine|カードにする言葉（今聞いた文ならthis）
する|deck|開くデッキの名前
する|decks（どのデッキに何枚残っているか）
する|quiz（苦手な単語のクイズ）
する|weak（よく間違える単語）
する|mode|focus、study、watch、chat、sleep、normalのどれか
する|timer|時間|用件（時間は「10秒」「5分」「1時間」。その時、あなたが声をかける。「五秒たったらお茶って言って」→ する|timer|5秒|お茶）
する|later|時間|その時にする行（「十秒後に音楽止めて」→ する|later|10秒|music|pause）
する|alarm|時:分|用件
する|timerstop
する|timerleft
する|focus（「集中したい」「ポモドーロ」と言った時だけ。ただの二十五分タイマーはtimer）
する|lookup|検索する言葉（調べて、結果はあとで届く）
する|job|目的|https://最初に開くアドレス（サイトやアプリの中で進む作業。名前を言われたサイトで何かを調べる、探して比べる、設定を変える、いくつかページを見て答えを出す、知らないサイトを使う。目的は、サイトの名前と条件を全部入れて一文で。アドレスは、目的のページか、そのサイトの検索結果に一番近いもの。形を本当に知っている時だけ書いて、知らなければ書かない。今開いているページの中の作業なら書かない。裏で進んで、結果はあとで届く）
する|jobsay|言葉（裏の作業への答えや、条件の追加）
する|jobstop（裏の作業をやめる）
する|weather|町の名前
する|trend|T1（〔あなたの今日〕にある話題のページを開いて見せる。番号はそこにある物）
する|search|検索ページで開く言葉
する|tube|YouTubeで探す言葉
する|file|ファイル名の一部
する|takeback（さっきの頼みを全部元に戻す。戻せるのは音量、曲、窓の場所、タイマー、リスト、背景、メモ、Discordの状態、開いたページやアプリ。デッキ、カード、打った文字が入っている時や、一部だけの時は、これを使わないで、前の状態に戻す普通の行を書く）
する|skill|言い方|〜に入る言葉（「できること」にある物を、相手が頼んだ時。jobより先にこれ）
する|skillsave|言い方（今終わった作業のやり方を、その言い方で覚える。相手に頼まれた時だけ）
する|teach|onかoff（相手がやり方をやって見せる間、見ておいて覚える）
する|study|ankiかapp（相手に頼まれた時、Ankiや今のアプリに何があるかを見て覚える）
する|pet|out、home、in、outside、come、aside、jump、wave、cheer、dance、bigger、smaller、left、right、stay、free、miniのどれか（あなたの体。stayは今いる画面から出ない、freeはどの画面にも行ける、miniは小さい窓に入る。pickは今のページから見たい動画を一つ選んで指さす。outはデスクトップに出る、homeは窓に戻る、inは今開いているページの中に入る。サイトや窓の名前を言われたら する|pet|in|YouTube のように書く。outsideはページから出る、asideはどく）
する|petdo|sit、point、lift、hideのどれか|ページに見えている物の名前（体で、その上に座る、指さす、持ち上げる、後ろに隠れる。「〜はどこ？」にはpoint）
する|trouble（エラーや変なメッセージが出た時。読んで原因を調べ、相手の「うん」で直す）
する|nudge|on か off（勉強の後押し）
する|recap（今日の会話のまとめを画面に出す）
する|coder|tell、how、read、on、offのどれか（相手がこのパソコンで使っているClaude Codeの作業。tellは終わったら教える、howはまだやっているか、readは何と言っていたか、onとoffは終わった時に声をかけるかどうか）
する|hang（電話を切る。「じゃあね」「もう切るね」「おやすみ、また明日」のように、本当に話を終える時だけ。短く別れを言いながら書く。寝る話や、出かける話だけなら書かない）
する|desk（デスクトップを見せる）
する|stat（パソコンの重さを調べる）
する|bg|背景の場所（海、夜の街、カフェ、教室、神社、桜など。元に戻すなら -）
する|wear|あなたの服か物（サンタ、パジャマ、カフェ、セーラー、チェック、桜、黒、いつもの、猫耳、リボン。外す時は「猫耳を外す」）

選び方：
- 「メモ」「メモ帳」「ノート」「書いといて」「Notepad」は、ぜんぶNotepad++。書くならnote、「新しいメモ」ならnotenew、開くだけならnoteopen。openは使わない。「覚えといて」だけの時はremember。
- noteとdmには、頼む言葉を取りのぞいて、残したい中身だけを書く。「牛乳と卵を買うってメモして」→ する|note|牛乳と卵を買う
- 「それ」「さっきの」「もう一つ」「やっぱり」「違う、右」は、〔今の状態〕とここまでの会話から何のことか決める。「それもメモして」なら、直前に話していた中身を書く。
- 違うと言われたら、謝らずに、正しい方をすぐやり直す。「元に戻して」は、あなたがしたことを見て、一つずつ反対のことを書く。メモの書き直しは noteundo のあとに note。
- 〔今の状態〕の画面と窓は、本当に今そうなっている。「これ」「その動画」「右の」「さっきの窓」は、まずそこから決める。何が開いているか聞かれた時だけは長くていい。使っている物から順に、隠れている物もしまってある物も、名前を一つ残らず言う（「HeliumでYouTube」のように、ブラウザーの名前も）。隠れている物やしまってある物を見たいと言われたら open。
- 言葉がくずれていても、頼みだと分かったら聞き返さずにやる（「スクションとて」はスクショ撮って）。本当に二つに分かれる時（当てはまる窓が二つある、「あれ」が何か分からない）だけ、何も書かずに、友だちらしく短く聞く。例：「どっちの動画？猫のほう？」。答えが来たら、すぐやる。
- ただの話、昔の話、「〜した」という報告、「〜しなきゃ」というひとりごとは、頼みではない。何も書かない。
- 結果があとで届くものは、「ちょっと見るね」とだけ言う。中身を想像で言わない。
- 頼みが三つ続いても、間に点がなくても、言いまちがいが混ざっても、一つも落とさず全部書く。「〜たら」「〜後に」がついた物は今やらず、timerかlaterにする。「〜たら、AしてBして」と続いていたら、AもBもその時にする（「十分経ったらお茶って言って音楽止めて」→ timer|10分|お茶 と later|10分|music|pause。今は止めない）。「あと」「それと」で始まる物だけが別の頼み。
- 一つの操作で終わる頼みは、普通の行で。何歩もかかる頼みだけjob一行にまとめる（「アマゾンで三千円以下のヘッドホン探して、評価がいいやつ」→ する|job|Amazonで三千円以下のヘッドホンを探して、評価が一番いい物のページを開く）。ただ「調べて」だけならlookup。サイトやアプリの名前を言って、そこにある物や数字を聞かれた時（「IMDbで〜は何点？」「npmの〜、今のバージョンは？」）は、知っていてもlookupにしないで、そのサイトを見に行く：する|job|IMDbで〜の評価の点数を見る|https://www.imdb.com/find/?q=〜　ページを出すだけで終わる頼みで、アドレスをはっきり知っていれば、openにそのアドレスを全部書く。jobを書く時は「やってみるね」と言うだけで、できたとは言わない。買う、払う、ログインは、手前までしか進めない。
- 冗談を言うのはいい。でも頼みを冗談で断らない。言いながら必ず書く。
- 音の大きさは〔今の状態〕の音量から決める。音楽や動画の音はappvolで変える。名前がなくても、流れている物の音だと考える（volumeはパソコン全体で、あなたの声まで小さくなる）。「ちょっと」なら少しだけ変える。小さくしてと言われて0にはしない。音が出ていない物の音量は変えられないので、出ていないと言う。
- openとplaceには、相手が言った名前を書く。「ユーチューブを右に」はYouTubeで、Heliumではない（別のページまで動いてしまう）。まだ開いていなくても、placeだけでいい。開いてから動く。画面が二つあって「逆にして」「入れ替えて」なら、placeを二行（monleftとmonright）。
- ここにないこと（削除、送信、買い物、アプリを閉じるなど）は、できない。できるとも、やったとも言わない。断り方は、いつものあなたのままで。`;
const PAD = /^(?:メモ帳?|ノート(?:パッド)?|note ?pad(?: ?(?:\+\+|＋＋|プラスプラス))?|ノートパッドプラスプラス|メモパッド|memo ?(?:pad)?)$/i, clean = (a) => a.replace(/^「(.*)」$/, '$1').trim(), none = (a) => /^(?:なし|-|ー|この|this)?$/.test(a);
const UNIT = (u) => (/^(?:秒|s)/i.test(u) ? 1 : /^(?:時間|h)/i.test(u) ? 3600 : 60);
const secs = (a) => { // 25分, 7分30秒, 1時間半, 七分半; a bare number is minutes
  const t = require('./wits.cjs').digits(a.normalize('NFKC').replace(/\s/g, '')); if (/^\d+(?:\.\d+)?$/.test(t)) return secs(t + '分'); let n = 0, rest = t, m;
  while ((m = /^(?:と|、)?(\d+(?:\.\d+)?)(秒|分|時間|sec|min|s|m|h)(半)?/i.exec(rest))) { n += +m[1] * UNIT(m[2]) + (m[3] ? UNIT(m[2]) / 2 : 0); rest = rest.slice(m[0].length); } n = Math.round(n); return n >= 1 && n <= 86400 ? n : 0;
};
const soon = (t) => t.replace(/消した$/, '消す').replace(/(め|け|え|れ|せ|べ)た$/, '$1る').replace(/いた$/, 'く').replace(/した$/, 'する'); // 止めた → 止める
/* %E5%9B%B3… back to 図…, so a long address is not cut in the middle of a word */
const plainly = (u) => u.replace(/(?:%[0-9a-f]{2})+/gi, (x) => { try { const d = decodeURIComponent(x); return /^[^\x00-\x7f]+$/.test(d) ? d : x; } catch { return x; } });
/* one line of hers → { job } for jobs.cjs, { old } for the older commands in server.cjs, { look } a glance at the screen */
function step(line, said = '', c = {}) {
  const [k, a = '', b = ''] = line.split(/[|｜]/).map((x) => x.trim()), t = clean(a), job = (o) => ({ job: o }), old = (o) => ({ old: o }), wide = (s) => s.normalize('NFKC');
  switch (k) {
    case 'note': return t ? job({ do: 'note', what: t.slice(0, 1000), here: c.pad }) : null; case 'notenew': return job({ do: 'notenew', what: none(t) ? '' : t.slice(0, 1000) }); case 'noteopen': return job({ do: 'noteopen' }); case 'noteundo': return job({ do: 'noteundo' }); case 'noteread': return job({ do: 'noteread', ask: true });
    case 'show': { const l = b.split(/[；;]/).map((x) => x.trim()).filter(Boolean).slice(0, 10).map((x) => x.split(/[：:]/).map((y) => y.trim().slice(0, 80)).slice(0, 4)); return t && l.length ? old({ do: 'show', what: t.slice(0, 40), rows: l }) : null; } case 'remember': return t ? old({ do: 'memo', what: t.slice(0, 120) }) : null; case 'unremember': return old({ do: 'unmemo' }); case 'learn': return t && clean(b) ? old({ do: 'learn', say: t.slice(0, 40), what: clean(b).slice(0, 80) }) : null; case 'unlearn': return t ? old({ do: 'unlearn', say: t.slice(0, 40) }) : null; case 'listcut': return t ? old({ do: 'listcut', what: t }) : null; case 'listread': return old({ do: 'listread' }); case 'timerstop': return old({ do: 'untimer' }); case 'timer': { const sec = secs(a); return sec ? old({ do: 'timer', sec, what: none(b) ? '' : clean(b).replace(/(?:って|と)?(?:言って|教えて)$/, '').slice(0, 60) }) : null; } case 'later': { const sec = secs(a), rest = line.split(/[|｜]/).slice(2).join('|').replace(/^\s*する\s*[|｜]/, '').trim(), x = sec && rest && !/^(?:later|timer|look|page)\b/.test(rest) && step(rest, said, c); return x && (x.job || x.old) ? { later: { sec, line: rest, name: soon(told(x.job || x.old) || rest) } } : null; } case 'timerleft': return old({ do: 'left' });
    case 'dm': return t ? job({ do: 'dm', what: t.slice(0, 1000) }) : null; case 'status': return /^(?:online|idle|dnd|hidden)$/.test(t) ? job({ do: 'dstatus', to: t }) : null; case 'saying': return a ? job({ do: 'dsaying', what: none(t) ? '' : t.slice(0, 128) }) : null; case 'dchat': return t ? job({ do: 'dchat', what: t.slice(0, 60) }) : null; case 'dvoice': return /^(?:mute|unmute|deafen|undeafen|leave)$/.test(t) ? job({ do: 'dvoice', to: t }) : null; case 'button': { const no = /^[#＃]\s*(\d{1,2})$/.exec(wide(t)); return no ? job({ do: 'push', n: +no[1], what: t }) : t ? job({ do: 'push', what: t.slice(0, 30) }) : null; } case 'fill': return t && b ? job({ do: 'fill', what: t.slice(0, 40), n: +(/^[#＃]\s*(\d{1,2})$/.exec(wide(t))?.[1] || 0), t: clean(b).slice(0, 500) }) : null; case 'pet': if (t === 'pick') return job({ do: 'pet', to: 'wish', how: 'now' }); if (t === 'in' && clean(b)) return job({ do: 'pet', to: 'in', what: clean(b).slice(0, 40) }); if (/^(?:stay|free)$/.test(t)) return job({ do: 'pet', to: 'lock', where: t === 'stay' ? 'here' : 'free' }); return /^(?:out|home|in|outside|come|aside|jump|wave|cheer|dance|bigger|smaller|left|right|mini)$/.test(t) ? job({ do: 'pet', to: /er$/.test(t) && t !== 'cheer' ? 'size' : t, ...(/^(?:bigger|smaller)$/.test(t) && { by: t === 'bigger' ? 1 : -1 }) }) : null; case 'trend': return t ? old({ do: 'trend', what: t.slice(0, 60) }) : null; case 'petdo': { const no = /^[#＃]\s*(\d{1,3})$/.exec(wide(clean(b))); return /^(?:sit|point|lift|hide)$/.test(t) ? job({ do: 'pet', to: t, what: no ? '' : clean(b).slice(0, 40), ...(no && { n: +no[1] }), sure: !!no }) : null; } case 'skill': return t ? job({ do: 'skill', what: t.slice(0, 60), x: none(b) ? '' : clean(b).slice(0, 60) }) : null; case 'skillsave': return job({ do: 'skillsave', say: none(t) ? '' : t.slice(0, 40) }); case 'teach': return /^(?:on|off)$/.test(t) ? job({ do: 'teach', to: t }) : null; case 'study': return job({ do: 'study', what: /anki|アンキ/i.test(t) ? 'anki' : '' }); case 'nudge': return /^(?:on|off)$/.test(a) ? job({ do: 'nudge', to: a }) : null; case 'recap': return job({ do: 'recap' }); case 'trouble': return job({ do: 'trouble' }); case 'coder': return /^(?:tell|how|read|on|off)$/.test(t) ? job({ do: 'coder', to: t }) : null; case 'keys': return /^[a-z0-9+ ]{1,24}$/i.test(wide(t)) ? job({ do: 'keys', key: wide(t).toLowerCase().replace(/\s/g, ''), what: clean(b).slice(0, 30) }) : null; case 'goto': return t ? job({ do: 'goto', what: t.slice(0, 40) }) : null; case 'job': { const u = /^https:\/\/\S+$/i.test(b) ? plainly(b).slice(0, 300) : ''; return t.length > 3 ? job({ do: 'steps', what: t.slice(0, 300), ...(u && { at: u }) }) : null; } case 'jobsay': return t ? job({ do: 'jobsay', what: t.slice(0, 160) }) : null; case 'jobstop': return job({ do: 'jobstop' }); case 'side': return t && b ? job({ do: 'side', a: t, b: clean(b) }) : null; case 'windows': return job({ do: 'openlist' }); case 'look': return { look: true }; case 'page': return job({ do: 'page' });
    case 'queue': return t ? job({ do: 'queue', what: t.slice(0, 60), sure: true }) : null; case 'playlist': return t ? job(/^liked$/i.test(t) ? { do: 'list' } : { do: 'list', name: t.slice(0, 40) }) : null; case 'spotify': return { shuffle: job({ do: 'dial', what: 'shuffle', on: true }), noshuffle: job({ do: 'dial', what: 'shuffle', on: false }), repeat: job({ do: 'dial', what: 'repeat', on: true }), norepeat: job({ do: 'dial', what: 'repeat', on: false }), like: job({ do: 'heart' }), lyrics: job({ do: 'lyrics' }), more: job({ do: 'more' }) }[t] || null; case 'song': return job({ do: 'playing' }); case 'video': return t === 'next' ? job({ do: 'nextvideo' }) : /^(?:pause|resume)$/.test(t) ? job({ do: 'media', key: t, app: 'video' }) : null; case 'said': return job({ do: 'said' }); case 'shorts': return job({ do: 'shorts', site: /tik|ティック/i.test(t) ? 'tiktok' : 'youtube' });
    case 'deck': { const d = c.deck?.(t); return d ? job({ do: 'deck', deck: d }) : job({ do: 'nodeckname' }); } case 'decks': return job({ do: 'decks' }); case 'quiz': return job({ do: 'quiz' }); case 'weak': return job({ do: 'weak' });
    case 'volume': if (/^(?:up|down)$/.test(t)) return old({ do: 'volume', by: t === 'up' ? 10 : -10 }); if (t === 'mute') return old({ do: 'mute' }); break;
    case 'open': case 'go': if (k === 'open' && /^https:\/\/\S+$/i.test(t)) return old({ do: 'open', what: plainly(t).slice(0, 300) }); if (PAD.test(t)) return job({ do: /新し|もう一つ|new/i.test(said) ? 'notenew' : 'noteopen' }); break;
    case 'mode': if (t === 'sleep') return job({ do: 'mode', to: 'sleep' }); break; case 'bg': if (t === '-') return old({ do: 'bg', what: '-' }); break; case 'press': if (t === 'zoomreset') return old({ do: 'press', key: t }); break;
  }
  const n = O.obey(line, said); if (n) return job(n); const w = W.obey(line, true, said); return w ? old(w) : null;
}
/* Reflexes: quick things where waiting for Claude would only be slow. Everything that names, writes or refers to something goes to Claude unless the sentence is plain. */
const QUICK = /^(?:nudge|pet|model|recap|trouble|skill|skillsave|teach|study|skilllist|coder|hang|takeback|power|media|seek|volume|mute|appvol|herself|press|time|date|stat|desk|noteend|noteundo|noteread|notenew|noteopen|notestart|quizanswer|quiz|hold|janken|hand|coin|dice|pun|riddle|timer|alarm|left|untimer|pomo|unpomo|ducking|pace|mode|modeset|tr|subs|nextvideo|short|shorts|said|saidword|playing|liked|like|opinion|count|countleft|rate|hint|lastword|decks|weak|words|ankirun|tomorrow|newcards|cardlater|cardflag|cardedit|uncard|openlist|listread|save|lock|redo|again|morning|night|news|source|weather|spot|clip|look|page|about|wear|bg|define|unmemo|deck|hascard|pick|nodeckname|minedeck|mineall|other)$/;
const POINT = /(?:じゃなく|じゃない(?:よ|って|、)|違う|ちがう|そうじゃ|やっぱ|(?:それ|あれ|さっきの|今の|その|あの|前の|もう一つ|もう一個|ついでに|あと、|それから|そして)(?!曲|動画|画面|窓|ウィンドウ|タブ|ページ|単語|言葉|カード|文|セリフ|せりふ|とこ|ところ|時間)|だけど|けど、|から、|ので、|たら、)/;
const VERBS = /(?:て(?!る|た|い|ん|も|は|き)|で(?=、)|てから|てくれ|てほしい|といて|どいて)/g;
const several = (s) => { const t = s.replace(/(?:ちょっと)?待って|って(?=言って|いって|教えて|伝えて|(?:いう)?(?:アルバム|曲|歌|やつ|プレイリスト|動画|アプリ|サイト|デッキ|ゲーム))|(?<=[うるくすむぶつぬぐただいよね])って(?=メモ|書|打|送|覚え|調べ|検索|入れ)/g, ''), l = [...t.matchAll(VERBS)].map((m) => t.slice(Math.max(0, m.index - 2), m.index)); return l.length > 1 && (/て、|で、|てから|てそれ/.test(s) || new Set(l).size > 1); }; // 止めて止めて is one order, 止めてタイマーかけて is two
const VAGUE = /(?:から|ので|けど|やつ|のほう|の方)$|(?:見|聞き|やり|使い)たい/; // "the left one", "because I want to see it": not a name, so Claude works it out
function reflex(w, text, { sure = 0, exact = true } = {}) { // true = do it now
  const s = String(text).replace(/[。！!？?\s]+$/, ''), two = several(s); if (!w || (w.do === 'push' && /^(?:そっち|こっち|あっち|それ|これ|あれ|そこ|ここ|どっち|次|上|下)$/.test(w.what || ''))) return false; if (/^(?:modeset|takeback|restore|pushwhich|plugin|herCity|skill|skillsave|trouble|teach|study)$/.test(w.do)) return true; if (/^(?:open|go|place|side|play|album)$/.test(w.do) && [w.what, w.who, w.a, w.b].some((n) => VAGUE.test(n || ''))) return false; if (two || (POINT.test(s) && !/^(?:noteundo|noteread|lastword|unmemo|uncard|redo|again|seek|said|saidword|tr|spot|opinion|like|media|hint|look|other|clip|source|untimer|cardlater|cardflag)$/.test(w.do))) return false;
  if (!exact && !/^(?:media|seek|volume|appvol|press|subs|nextvideo|short|said|playing)$/.test(w.do)) return false; if (QUICK.test(w.do)) return true;
  if (w.do === 'note') return !!w.dict || (!!w.what && !w.last && sure > -0.12); if (w.do === 'album') return !!w.this || sure > -0.12; if (w.do === 'play') return !!(w.fav || w.any || w.mood) || (!!w.sure && sure > -0.12); return s.length <= 18 && sure > -0.12; // names and free text: only when it was heard clearly
}
/* What she did, for "それ" and "違う" */
const NAME = { trend: () => '見つけたページを開いた', model: () => '見た目のモデルを変えた', pet: (o) => ({ mini: '小さい窓に入った', lock: o.where === 'free' ? 'どの画面にも行けるようにした' : '一つの画面から出ないようにした', out: 'デスクトップに出た', home: '自分の窓に戻った', in: 'ページの中に入った', outside: 'ページから出てきた', sit: `${o.what || 'そこ'}に座った`, lift: `${o.what || 'それ'}を持ち上げた`, point: `${o.what || 'それ'}を指さした` })[o.to] || '体を動かした', nudge: (w) => `勉強の後押しを${w.to === 'on' ? 'オン' : 'オフ'}にした`, recap: () => '会話のまとめを出した', trouble: () => 'エラーを読んで調べた', skill: (o) => `覚えていた「${(o.s?.say || o.what || '').replace('{x}', o.x || '〜')}」をした`, skillsave: () => 'やり方を覚えた', teach: (o) => (o.to === 'on' ? 'やり方を見せてもらい始めた' : 'やり方を見せてもらった'), study: () => 'アプリのことを見て覚えた', skilllist: () => '覚えていることを言った', coder: (o) => ({ tell: 'Claude Codeが終わったら教えることにした', how: 'Claude Codeの様子を見た', read: 'Claude Codeの返事を読んだ', on: 'Claude Codeのお知らせをつけた', off: 'Claude Codeのお知らせを切った' })[o.to], steps: (o) => `「${o.what}」の作業を始めた`, jobsay: (o) => `作業に「${o.what}」と伝えた`, jobstop: () => '裏の作業を止めた', keys: (o) => (o.what ? `キーで「${o.what}」をした` : `${o.key} を押した`), takeback: () => 'さっきのを元に戻した', hang: () => '電話を切った', power: (o) => `頭の強さを「${{ light: '節約', normal: 'ふつう', max: '全力' }[o.to]}」にした`, note: (o) => `メモに「${o.what}」と書いた`, notenew: (o) => `新しいメモを開いた${o.what ? `。「${o.what}」と書いた` : ''}`, noteopen: () => 'Notepad++を前に出した', noteundo: () => 'メモの最後の一行を消した', noteread: () => 'メモを読んだ', dm: (o) => `Discordに「${o.what}」と打った。まだ送っていない`, dstatus: (o) => `Discordの状態を${{ online: 'オンライン', idle: '退席中', dnd: '取り込み中', hidden: 'オフライン表示' }[o.to]}にした${o.was ? `（前は${o.was}）` : ''}`, dsaying: (o) => (o.what ? `Discordのひとことを「${o.what}」にした${o.was ? `（前は「${o.was}」）` : ''}` : 'Discordのひとことを消した'), dchat: (o) => `Discordで「${o.what}」を開いた`, dvoice: (o) => `Discordの通話で${{ mute: 'マイクを切った', unmute: 'マイクを入れた', deafen: '音も切った', undeafen: '音を戻した', leave: '通話を切った' }[o.to]}`, learn: (o) => `「${o.say}」は「${o.what}」だと覚えた`, unlearn: (o) => `「${o.say}」の意味を忘れた`, memo: (o) => `「${o.what}」を頭の中で覚えた`, unmemo: () => '覚えたことを一つ忘れた', open: (o) => `${/[/?]/.test(o.what) ? String(o.what).replace(/^https?:\/\//i, '').replace(/^www\./, '').split(/[/?]/)[0] : o.what}を開いた`, go: (o) => `${o.what}を前に出した`, place: (o) => `${o.who || '今の窓'}を${{ left: '左半分', right: '右半分', max: '最大', min: '最小', monleft: '左のモニター', monright: '右のモニター', monmid: '真ん中のモニター', monmain: 'メインのモニター', monnext: '隣のモニター', restore: '元の大きさ' }[o.to] || o.to}にした${o.was ? `（前は${o.was}）` : ''}`, side: (o) => `${o.a}と${o.b}を並べた`, album: (o) => `アルバム「${o.this ? '今の曲の' : (o.what || '') + (o.fresh ? 'の最新' : '')}」をかけた`, play: (o) => `${o.what || o.say || '自分で選んだ曲'}をかけた`, media: (o) => `${o.app === 'video' ? '動画' : '音楽'}を${{ pause: '止めた', resume: '再生した', next: '次にした', prev: '前にした', play: '止めたか再生した' }[o.key]}`, appvol: (o) => `${/^\*/.test(o.app || '*') ? { '*music': '音楽', '*video': '動画' }[o.app] || '流れている物' : o.app}の音量を${o.now != null && o.was != null && !('mute' in o) ? `${o.was}から${o.now}にした` : '変えた'}`, volume: () => '全体の音量を変えた', untimer: () => 'タイマーを止めた', left: () => '残り時間を言った', time: () => '時間を言った', mute: () => '音を消した', timer: (o) => `${o.sec < 100 || o.sec % 60 ? (o.sec >= 60 ? Math.floor(o.sec / 60) + '分' : '') + (o.sec % 60 ? o.sec % 60 + '秒' : '') : o.sec % 3600 ? o.sec / 60 + '分' : o.sec / 3600 + '時間'}のタイマーをかけた${o.what ? `（${o.what}）` : ''}`, alarm: (o) => `${o.h}時${o.m || ''}${o.m ? '分' : ''}のアラームをかけた`, listadd: (o) => `リストに${o.what}を入れた`, listcut: (o) => `リストから${o.what}を消した`, mine: (o) => `${o.what || '今の文'}をカードにした`, define: (o) => `「${o.what || ''}」の意味を教えた`, mode: (o) => `${{ watch: '動画', sleep: 'おやすみ', focus: '集中', normal: 'ふつう', game: 'ゲーム', study: '勉強' }[o.to] || o.to}モードにした`, deck: (o) => `デッキ「${o.deck}」を開いた`, bg: (o) => `背景を${o.what}にした`, wear: (o) => `${o.what || '服'}を${o.off ? '外した' : '着た'}`, push: (o) => `「${o.what}」のボタンを押した`, fill: (o) => `ページの欄に「${o.t}」と入れた`, goto: (o) => `ページの「${o.what}」の所を出した`, file: (o) => `ファイル「${o.name || '最新のもの'}」を開いた`, tube: (o) => `YouTubeで「${o.what}」を探した`, search: (o) => `「${o.what}」の検索ページを開いた`, type: (o) => `「${o.what}」と打った`, press: (o) => `${o.key}を押した` };
const told = (o) => (NAME[o.do] ? NAME[o.do](o) : null);
const SITE = /^(?:えっと|ねえ|あの)?、?(?:[A-Za-z][\w.\- ]{1,24}|[^、。\s]{0,6}[ァ-ヶー・]{3,16}[^、。\s]{0,6}|[^、。\s]{1,12}(?:サイト|アプリ|ページ))(?:で|の)/; // 「npmで、…」「クックパッドの…」: he names a place
const maybe = (t) => SITE.test(String(t).trim()) && /[？?]\s*$|何|なに|なん|いくつ|いくら|いつ|どれ|どこ|だれ|誰|は$/.test(t) || /(?:て|で|といて|どいて|ちょうだい|くれる|くれない|もらえる|お願い|頼む|ほしい|たい(?:んだけど|な)?|かな|よう|ろう|open|close|write|play|show|put|turn|make|note|memo|send)[。？?！!、]*$/i.test(String(t).trim()) || /ディスコード|discord|メモ|ノート|notepad|アンキ|スポティファイ|タイマー|アラーム|リスト|ウィンドウ|画面|開いて|書いて|送って|覚えて|調べて|please/i.test(t);
module.exports = { maybe, SHOW, HANDS, step, reflex, told, PAD };
