'use strict';
// Quick wits: requests she understands by herself, in no time and without Claude. Anything else returns null and goes to Claude as usual.
const NUM = { '〇': 0, 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const wide = (s) => s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)); const digits = (s) => wide(s).replace(/(?<!一)(?!一時停止)[〇零一二三四五六七八九十百]+(?=\s*(?:分|秒|時|パーセント|%|％|枚|から|まで|$))/g, (k) => { let n = 0, d = 0; for (const c of k) { if (c === '十') { n += (d || 1) * 10; d = 0; } else if (c === '百') { n += (d || 1) * 100; d = 0; } else d = d * 10 + NUM[c]; } return String(n + d); });
// どうか開いてくれない？ → 開いて
const { lean } = require('./flow.cjs');
function bare(t, raw) { let s = (raw ? wide(t) : digits(t)).replace(/[。！!？?]+$/g, '').trim(), p; do { p = s; s = s.replace(/^(?:えっとね|えっと|えーっと|えーと|えと|んーと|んー|うーんと|うーん|えー|まあ|それで|あのさ|あのね|あの|ねえ|ねぇ|ちょっと|じゃあ|じゃ|あ|そうだ|悪いけど|ごめん)(?:[、。,\s]|(?=[一-龯ァ-ヶa-z]))+/i, '').replace(/^(?:ありがとう?|うん|はい|オッケー|オーケー|わかった|分かった|了解|いいね|よし|そっか|なるほど|へえ|ok|okay|thanks|thank you)[、。,.！!\s]+(?=.)/i, '').replace(/^(?:hey|hi|yo|please|can you|could you|would you)\b[\s,]*/i, '').replace(/(?:[、\s]*(?:お願い(?:します|できる)?|ください|下さい|くれる|くれない|くれ|もらえる|もらえない|もらっていい|ほしいんだけど|ほしいな?|ちょうだい|頂戴|よろしく|please|for me))$/i, '').replace(/(?<=[てで])[よねな]$/, '').replace(/[、。\s]+$/, ''); } while (s !== p); return s; }
const pad = (n) => String(n).padStart(2, '0');
function wits(text, name = '') {
  text = (lean(text) || text).replace(/^暗記(?=を?(?:開|あけ|つけ|出し|始め|はじめ))/, 'アンキ'); let s = bare(text); if (name) s = s.replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '')}(?:ちゃん|さん)?[、,\\s]*`), ''); s = bare(s); const all = digits(text); let m; if (!s || s.length > 60) return null;
  if (require('./undo.cjs').PHRASE.test(s)) return { do: 'takeback' };
  /* the call itself */
  if (/^(?:じゃあ|もう|そろそろ|一回|いったん)?(?:、)?(?:電話|通話)(?:を|は|、)?(?:もう|一回|いったん)?(?:切って(?:いい(?:よ)?|くれる|ください|ね)?|切るね|切るよ|切るわ|終わって|終わりにして|終わらせて|終了(?:して)?|終わろう|終わり)$/.test(s) || /^(?:hang ?up|end (?:the )?call)$/i.test(s)) return { do: 'hang' };
  /* clock */
  if (/^(?:今|いま)?(?:って)?(?:、)?(?:何時|なんじ)(?:だ|か|なの|ですか|だっけ|かな|かわかる|かわかる|か教えて|になった)?$/.test(s) || /^what time is it/i.test(s)) return { do: 'time' };
  if (/^(?:今日|きょう)(?:って|は)?(?:、)?(?:何日|何曜日?|何月何日)(?:だ|か|なの|ですか|だっけ|かな|か教えて)?$/.test(s)) return { do: 'date' };
  /* timers */
  if (/タイマー|アラーム/.test(s)) { if (/(止め|とめ|消し|キャンセル|やめ|なし)/.test(s)) return { do: 'untimer' }; if (/(あと|残り|どのくらい|何分)/.test(s) && !/\d/.test(s)) return { do: 'left' }; }
  const wake = '(?:起こして|教えて|声(?:を)?かけて|知らせて|呼んで|言って|(?:の|で)?(?:タイマー|アラーム)(?:を)?(?:セット|かけて|お願い|して|つけて)?(?:して)?|セットして|計って|測って|はかって)';
  if ((m = s.match(new RegExp(`^(?:(?:タイマー|アラーム)(?:を|で|、)?)?(?:(\\d+)\\s*時間(半)?)?(?:と)?(?:(\\d+)\\s*分(半)?)?(?:(\\d+)\\s*秒)?(?:後|たったら|経ったら)?(?:に|で|の|、)*(.*?)(?:って|と|を)?${wake}?$`))) && (m[1] || m[3] || m[5]) && (new RegExp(wake + '$').test(s) || /^(?:タイマー|アラーム)/.test(s))) { const sec = (+m[1] || 0) * 3600 + (m[2] ? 1800 : 0) + (+m[3] || 0) * 60 + (m[4] ? 30 : 0) + (+m[5] || 0); if (sec >= 5 && sec <= 86400) return { do: 'timer', sec, what: tidy(m[6]) }; }
  if ((m = s.match(new RegExp(`^(?:(明日|あした|今日)(?:の|、)?)?(午前|午後|朝|昼|夕方|夜)?(?:の)?(\\d+)\\s*時(?:(半)|(\\d+)\\s*分)?(?:に|になったら)(.*?)(?:って|と|を)?${wake}$`)))) { let h = +m[3]; if (h > 24) return null; if (/午後|夕方|夜/.test(m[2] || '') && h < 12) h += 12; return { do: 'alarm', h: h % 24, m: m[4] ? 30 : +m[5] || 0, exact: !!m[2] || h > 12, next: /明日|あした/.test(m[1] || ''), what: tidy(m[6]) }; }
  /* the day: weather, a list, focus time */
  if ((m = s.match(/^(?:(?:今日|明日|あした|今|今週|週末)(?:の|は|って)?(?:、)?)?(.{0,12}?)(?:の|は)?(?:今日の|明日の|あしたの|今の)?(?:天気|気温)(?:予報)?(?:は|って|を)?(?:、)?(?:どう|何度|どんな感じ|どうなってる|どうかな|教えて|調べて|見て)?(?:かな|なの|だろう)?$/)) && !/(いい|悪い|よかった|変|が)$/.test(m[1]) && (/[？?]\s*$/.test(text) || /(天気|気温)(?:予報)?(?:は|って)?$|(?:どう|何度|感じ|なってる|教えて|調べて|見て|かな|なの|だろう)$/.test(s))) return { do: 'weather', where: m[1].replace(/^(?:の|は)|(?:の|は)$/g, '') };
  if (/^(?:今日|明日|あした|今から|これから|夜|午後)(?:は|って)?(?:、)?(?:雨|雪)(?:って|は|が)?(?:、)?(?:降る|降りそう|降るかな|降りそうかな|降るの)$/.test(s) || /^(?:傘|かさ)(?:って|は)?(?:いる|要る|必要|持ってった方がいい|持っていったほうがいい)(?:かな)?$/.test(s)) return { do: 'weather', where: '' };
  if ((m = s.match(/^(?:買い物|買うもの|やること|todo|トゥードゥー)?(?:の)?リストに(.+?)(?:を|って|も)?(?:入れ|追加し|足し|加え|書い)(?:て|といて|ておいて|とって)$/i))) return { do: 'listadd', what: m[1] }; if ((m = s.match(/^(?:買い物|やること)?(?:の)?リストから(.+?)(?:を)?(?:消し|外し|抜い|取っ)(?:て|といて|ておいて)$/))) return { do: 'listcut', what: m[1] };
  if (/^(?:買い物|買うもの|やること|todo)?(?:の)?リスト(?:を)?(?:全部)?(?:空にして|消して|クリアして|リセットして)$/i.test(s)) return { do: 'listclear' }; if (/^(?:買い物|買うもの|やること|todo)?(?:の)?リスト(?:を|って|は|に)?(?:、)?(?:読んで|教えて|見せて|確認して|何(?:が)?(?:ある|入ってる|あった|だった)(?:っけ|の)?|何だっけ|どうなってる)$/i.test(s)) return { do: 'listread' };
  if (/^(?:ポモドーロ|集中タイム|集中モード|作業タイマー)(?:を)?(?:止めて|とめて|やめて|終わり|終了|終わって|おしまい)$/.test(s)) return { do: 'unpomo' }; if (/^(?:ポモドーロ|集中タイム|集中モード|作業タイマー)(?:を)?(?:始めて|はじめて|スタート(?:して)?|開始(?:して)?|しよう|つけて|やろう|して|入れて|にして)?$/.test(s)) return { do: 'pomo' };
  /* windows and browser tabs, without touching the mouse */
  if (/^(?:もう一回|もう1回|もっと|もうちょっと|もう少し|もうちょい|さらに|again|one more time|a little more)$/i.test(s)) return { do: 'again' };
  if ((m = s.match(/^(?:画面|ページ)?(?:を|の)?(?:一番|いちばん)(上|下)(?:に|まで|へ)?(?:戻って|戻して|行って|スクロールして|いって)?$/))) return { do: 'press', key: m[1] === '上' ? 'top' : 'bottom' }; if ((m = s.match(/^(?:画面|ページ)?(?:を)?(?:もう少し|もうちょっと|ちょっと|もっと)?(下|上)(?:に|へ)?(?:スクロール(?:して)?|動かして|送って)$/)) || /^(?:ちょっと|もう少し)?スクロール(?:して)?$/.test(s)) return { do: 'press', key: m?.[1] === '上' ? 'up' : 'down' };
  if (/^(?:次|となり|隣|右)のタブ(?:に|へ)?(?:して|移って|切り替えて|行って|いって)?$/.test(s)) return { do: 'press', key: 'tabnext' }; if (/^(?:前|左)のタブ(?:に|へ)?(?:して|移って|切り替えて|戻って|行って)?$/.test(s)) return { do: 'press', key: 'tabprev' }; if (/^(?:この|今の)?タブ(?:を)?(?:閉じて|とじて|消して)$/.test(s)) return { do: 'press', key: 'tabclose' }; if (/^(?:さっきの|閉じた|今の)?タブ(?:を)?(?:戻して|復活(?:させて|して)?|開き直して)$/.test(s)) return { do: 'press', key: 'tabundo' }; if (/^新しいタブ(?:を)?(?:開いて|出して|作って)?$/.test(s)) return { do: 'press', key: 'tabnew' };
  if (/^(?:前のページ(?:に|へ)?(?:戻って|戻して)?|ページ(?:を)?(?:戻して|戻って)|ひとつ前(?:に|へ)?(?:戻って|戻して))$/.test(s)) return { do: 'press', key: 'back' }; if (/^(?:ページ|画面|これ)?(?:を)?(?:更新して|リロード(?:して)?|再読み込み(?:して)?)$/.test(s)) return { do: 'press', key: 'reload' }; if (/^(?:動画(?:を)?|画面(?:を)?)?(?:全画面|フルスクリーン)(?:表示)?(?:に|を)?(?:して|やめて|解除(?:して)?|戻して)?$/.test(s)) return { do: 'press', key: 'full' };
  if ((m = s.match(/^(?:画面|ページ|文字|字)(?:の文字)?(?:を|、)?(?:もう少し|もうちょっと|ちょっと|もっと)?(大きくして|拡大して|小さくして|縮小して|元(?:の大きさ)?に戻して)$/))) return { do: 'press', key: /大/.test(m[1]) ? 'zoomin' : /元/.test(m[1]) ? 'zoomreset' : 'zoomout' }; if (/^(?:この|今の)?(?:ウィンドウ|ウインドウ|画面|窓)(?:を)?(?:最小化(?:して)?|しまって|隠して)$/.test(s)) return { do: 'press', key: 'min' };
  if (/^(?:(?:服|洋服|衣装)(?:を|、)?)?(?:何か|別のに|ほかのに|違うのに|適当に)?(?:着替えて|着がえて|きがえて)(?:みて|きて)?$|^(?:服|洋服|衣装)(?:を|、)?(?:変えて|替えて|かえて|チェンジ)(?:みて)?$|^(?:別の|違う|ほかの|他の)(?:服|衣装)(?:を|に)?(?:着て|着替えて|して)(?:みて)?$/.test(s)) return { do: 'wear', what: '' };
  if (/^服(?:は|を)?(?:おまかせ|任せる|まかせる|好きなの(?:着て|でいい)?)(?:で|に(?:して)?)?$/.test(s)) return { do: 'wear', what: 'おまかせ' };
  if ((m = s.match(/^(.{1,12}?)(?:に|へ)(?:着替えて|着がえて|きがえて)(?:みて|きて)?$/)) || (m = s.match(/^(.{0,10}?(?:服|制服|パジャマ|ワンピース|衣装|エプロン|セーラー))(?:を|に|、)?(?:着て|きて|して|戻して)(?:みて)?$/))) return { do: 'wear', what: m[1] };
  if ((m = s.match(/^(?:その)?(.{0,8}?(?:猫耳|ねこみみ|ネコミミ|メガネ|めがね|眼鏡|ヘッドホン|ヘッドフォン|帽子|ベレー帽|サンタ帽|リボン|サングラス|天使の輪))(?:を|、)?(つけて|付けて|かけて|かぶって|被って|して|外して|はずして|取って|とって|脱いで|ぬいで)(?:みて)?$/))) return { do: 'wear', what: m[1], ...(/外|はず|取|とって|脱|ぬい/.test(m[2]) ? { off: true } : {}) };
  if ((m = s.match(/^(.{0,8}?(?:タピオカ|抹茶|コーヒー|カフェラテ|ラテ|緑茶|お茶|プリン|ココア|ホットチョコ|いちごミルク|いちご牛乳|ドラゴン|ぬいぐるみ|トースト))(?:を|、)?(出して|飲んで|食べて|しまって|片付けて|かたづけて)(?:みて)?$/))) return { do: 'hold', what: m[1], ...(/しま|付け|づけ/.test(m[2]) ? { off: true } : {}) }; if (/^(?:(?:それ|飲み物)(?:を|、)?)?(?:しまって|片付けて|かたづけて)$/.test(s)) return { do: 'hold', what: '', off: true };
  if (/^(?:背景|バック)(?:を|、)?(?:適当に|別のに|ほかのに|他のに|何か別のに|違うのに)?(?:変えて|替えて|かえて|チェンジ)(?:みて)?$/.test(s)) return { do: 'bg', what: '' }; if (/^背景(?:を|、)?(?:元に戻して|戻して|なしにして|消して)$/.test(s)) return { do: 'bg', what: '-' }; if ((m = s.match(/^(?:背景|バック)(?:を|、|は)?(.{1,14}?)(?:に|へ)(?:して|変えて|替えて|かえて|しよう)(?:みて)?$/))) return { do: 'bg', what: m[1] };
  if (/^(?:(?:今の|いまの|それ|さっきの|最後の)(?:文|言葉|やつ|セリフ|せりふ)?(?:を|、|って|は)?)?(?:英語(?:に|で|の)?(?:訳|翻訳|言って|して|教えて)(?:を)?(?:して|見せて|出して)?|訳(?:を)?(?:して|見せて|出して)|翻訳(?:を)?(?:して|見せて|出して)?)$/.test(s) || /^(?:translate(?: that| it| this)?|in english|what does that mean|say (?:that|it) in english)$/i.test(s)) return { do: 'tr' };
  if (/^タブ(?:を)?(?:切り替えて|切りかえて|変えて)$/.test(s)) return { do: 'press', key: 'tabnext' }; if (/^(?:さっき)?閉じたタブ(?:を)?(?:もう一回|また)?(?:開いて|ひらいて|出して)$/.test(s)) return { do: 'press', key: 'tabundo' };
  if ((m = s.match(/^([ァ-ヺーa-z0-9 .]{2,24}?)(?:の画面|のウィンドウ|のウインドウ)?(?:を|って)?\s*(?:切り替えて|切りかえて|切り替え|前に出して|前に持ってきて|表示して)$/i)) && !/^(?:タブ|ウィンドウ|ウインドウ|モード|キャラ|テーマ|ページ|アカウント|モデル|マイク|スピーカー)$/.test(m[1])) return { do: 'go', what: m[1].trim() };
  if (/^(?:え+|あれ|ん|いや|でも)?[、。\s]*(?:まだ|全然|ぜんぜん)?[、\s]*(?:でき|出来|開い|ひらい|出|出てき|起動し|動い|変わっ|切り替わっ)(?:て(?:い)?ない|てません|てこない)(?:ん)?(?:だけど|けど|ですけど|よ|ね|じゃん)*$/.test(s)) return { do: 'redo' };
  if ((m = s.match(/^(?:画面(?:を)?)?(.+?)(?:の画面)?(?:に|へ)(?:画面を)?(?:切り替えて|切りかえて|戻して)$/)) && m[1].length < 24 && !/モード$/.test(m[1]) && !/(元|前|ふつう|普通|通常|いつも|標準語|関西弁|日本語|英語|話題|話)$/.test(m[1])) return { do: 'go', what: m[1] };
  if (/^(?:画面(?:の|を)?)?(?:スクショー?|スクション|スクショット|スクリーンショット|すくしょ|キャプチャー?)(?:を)?(?:撮って|とって|とて|取って|とってて|保存して|撮っといて|とっといて|撮っておいて)?$/.test(s)) return { do: 'save' }; if (/^(?:パソコン|PC|画面)(?:を)?ロック(?:して)?$/i.test(s)) return { do: 'lock' };
  if (/^(?:なんか|最近|今|さっきから)?(?:、)?(?:パソコン|ピーシー|PC)(?:が|、|って|は|も)?(?:なんか|すごく|めっちゃ|ちょっと)?(?:重い|重くない|遅い|遅くない|重いんだけど|遅いんだけど|カクカクする|カクカクしてる|どんな調子|大丈夫|元気)(?:んだけど|の|ね|な|かな|よ)?$/i.test(s) || /^(?:メモリー?|CPU|シーピーユー)(?:って|は|、)?(?:今)?(?:足りてる|どのくらい|どれくらい|何パーセント|どう)(?:使ってる)?$/i.test(s)) return { do: 'stat' };
  if ((m = bare(text, true).match(/^(?:「)?(.+?)(?:」)?(?:(?:って|と)(?:打って|入力して|書き込んで|タイプして|書いといて)|って(?:売って|撃って|うって|討って))$/)) && m[1].length < 200) return { do: 'type', what: m[1] }; if (/^(?:さっき|今)?(?:、)?(?:コピーした(?:やつ|もの|文|文章|の|ところ|単語|言葉|とこ)?|クリップボード(?:の(?:中身|中|文))?)(?:を|って|は|の|、)*.{0,20}$/.test(s) && s.length > 5) return { do: 'clip' };
  /* sound */
  if ((m = s.match(/^(?:パソコンの)?(?:音量|ボリューム|音)(?:を|は|、)?\s*(\d+)\s*(?:パーセント|%|％)?(?:に|まで)?(?:して|下げて|上げて|合わせて)?$/))) return { do: 'volume', to: Math.min(100, +m[1]) };
  if (/^(?:パソコンの|動画の|音楽の)?(?:音量|ボリューム|音)(?:を|、)?(?:もう少し|もっと|ちょっと|少し)?(?:上げて|大きくして|あげて)$/.test(s)) return { do: 'volume', by: 10 }; if (/^(?:パソコンの|動画の|音楽の)?(?:音量|ボリューム|音)(?:を|、)?(?:もう少し|もっと|ちょっと|少し)?(?:下げて|小さくして|さげて)$/.test(s)) return { do: 'volume', by: -10 };
  if (/^(?:パソコンの)?(?:音(?:を|、)?(?:消して|切って)|ミュート(?:して|に(?:して)?)?|mute)$/i.test(s)) return { do: 'mute' };
  if (/^(?:次の?(?:曲|動画|トラック)?(?:に(?:して)?|へ|を?(?:かけて|流して|再生して))|(?:曲|動画|これ)?(?:を)?(?:スキップ|飛ばして)(?:して)?|次の曲|next(?: song| track)?|skip)$/i.test(s)) return { do: 'media', key: 'next' }; if (/^(?:前の?(?:曲|動画)(?:に(?:して)?|へ|を?(?:かけて|流して))?|曲(?:を)?戻して)$/.test(s)) return { do: 'media', key: 'prev' };
  if (/^(?:(?:音楽|曲|動画|ビデオ|映像|再生|アニメ)(?:を|、)?(?:一旦|いったん)?(?:止めて|とめて|一時停止(?:して)?|停止(?:して)?|再開(?:して)?|再生(?:して)?|続けて|つづけて)|一時停止(?:して)?|pause|play)$/i.test(s)) return { do: 'media', key: 'play' };
  if (/^(?:デスクトップ(?:を|、)?(?:見せて|出して|表示(?:して)?)|(?:ウィンドウ|画面|窓)?(?:を)?(?:全部|ぜんぶ)(?:を)?(?:最小化(?:して)?|しまって|片づけて))$/.test(s)) return { do: 'desk' };
  if (/^(?:もう少し|もっと|ちょっと)?(?:ゆっくり|遅く)(?:話して|しゃべって|喋って|言って)$/.test(s)) return { do: 'pace', by: -0.1 }; if (/^(?:もう少し|もっと|ちょっと)?(?:速く|早く)(?:話して|しゃべって|喋って)$/.test(s)) return { do: 'pace', by: 0.1 };
  /* one look at the screen; the question itself still goes to Claude, with the picture */
  if (/画面/.test(s) && /(見て|見える|見えて|読んで|映って|何て|なんて|何が|どう思う|って何|教えて)/.test(s) && !/(割れ|直し|暗く|明るく|全画面|見て(?:る|た|い))/.test(s)) return { do: 'look' };
  if (/^(?:これ|それ|この(?:ページ|記事|文|文章|単語|言葉|問題|漢字|画像|写真|人|キャラ|サイト))(?:って|は|を|の|が)?(?:、)?(?:ちょっと)?(?:何$|なに$|何だろう|誰$|だれ$|(?:何|なん)て(?:読む|書いて|いう意味|言って)|読んで|読める|訳して|翻訳して|どういう意味|の?意味(?:は|教えて|わかる)|調べて|説明して|要約して|まとめて)/.test(s) || /^(?:search|look) (?:this|that|it) up$/i.test(s)) return { do: 'look', soft: !/画面/.test(s) };
  /* Anki */
  if (/^(?:アンキ|anki)?(?:は|って|の)?(?:、)?(?:今日(?:は|の)?|今まで)?(?:、)?(?:もう)?何枚(?:やった|した|終わった|できた|いった|やってる)(?:っけ|の|か|かな)?$/i.test(s)) return { do: 'count' }; if (/^(?:アンキ|anki)?(?:は|って|の)?(?:、)?(?:あと|残り)(?:は|って)?(?:、)?何枚(?:ある|残ってる|だ|なの|かな|か|だっけ)?$/i.test(s)) return { do: 'countleft' };
  if (/^(?:今の|さっきからの|アンキの)?正解率(?:は|って|教えて|どのくらい|どれくらい|何パーセント)*$/.test(s)) return { do: 'rate' }; if (/^(?:何か)?ヒント(?:を|、)?(?:出して|教えて|ある|くれ)?$/.test(s)) return { do: 'hint' }; if (/^(?:さっき|今|前)の(?:単語|言葉|カード)(?:って)?(?:は)?(?:、)?(?:何|なん)(?:だっけ|だった|だったっけ|て読む(?:の|っけ)?)$/.test(s)) return { do: 'lastword' };
  /* things to remember */
  if (/^(?:今の|それ|これ)(?:は|、)?(?:忘れて|なしで|なしにして)$/.test(s)) return { do: 'unmemo' }; if ((m = bare(text, true).match(/^(.*?)(?:って|と|を|は|、)?(?:こと(?:を)?)?(?:メモ(?:して|しといて|っといて|しておいて|って)|覚えといて|覚えておいて|覚えてて|忘れないで(?:ね)?)$/)) && !/(誰|何|なに|いつ|どこ|[？?])/.test(m[1])) return { do: 'memo', what: /^(?:それ|これ|今の|さっきの|)$/.test(m[1]) ? '' : m[1] };
  /* games */
  if (/^(?:.{0,4}の番(?:ね|だよ)?[。、]\s*)?(?:なんか|何か|ほかの|他の|別の|もう一個|もう一つ)?(?:、)?(?:だじゃれ|ダジャレ|駄洒落|駄じゃれ|おやじギャグ|親父ギャグ)(?:を|も)?(?:もう一個|もう一つ|何か|なんか)?(?:言って|教えて|聞かせて|出して|よろしく)?$/.test(s) && /(言って|教えて|聞かせて|出して|ちょうだい|お願い|番)/.test(text)) return { do: 'pun' }; if (/^(?:.{0,4}の番(?:ね|だよ)?[。、]\s*)?(?:なんか|何か|ほかの|他の|別の|もう一個|もう一つ)?(?:、)?(?:なぞなぞ|ナゾナゾ|謎々)(?:を)?(?:何か|なんか|もう一個|もう一つ)?(?:出して|言って|しよう|しようよ|やろう|勝負)$/.test(s)) return { do: 'riddle' };
  if (/^じゃんけん(?:しよう|しようよ|しない|やろう|やろうよ|勝負|ぽん)?$/.test(s)) return { do: 'janken' }; if ((m = s.match(/^(?:じゃんけん(?:、)?(?:ぽん|ポン)(?:、)?)?(?:ぽん、?)?(グー|ぐー|チョキ|ちょき|パー|ぱー)$/))) return { do: 'hand', hand: { グ: 0, ぐ: 0, チ: 1, ち: 1, パ: 2, ぱ: 2 }[m[1][0]] };
  if (/^コイン(?:を)?(?:投げて|トス(?:して)?)$/.test(s)) return { do: 'coin' }; if (/^サイコロ(?:を)?(?:振って|ふって|転がして)$/.test(s)) return { do: 'dice' }; if ((m = s.match(/^(.+?)(?:と|か|、)(.+?)(?:だったら|なら|で|、)?(?:どっちか|どっちがいいか)?(?:決めて|選んで)$/)) && m[1].length < 14 && m[2].length < 14 && !/^ら|[をはがに]$|^(?:.*(?:たい|ほしい|して|する|だから|ので|けど))$/.test(m[2]) && !/(?:たい|ほしい|して|する|だから|ので|けど|から)$/.test(m[1])) return { do: 'pick', from: [m[1], m[2].replace(/(?:か|、)$/, '')] };
  /* the web and programs */
  if ((m = s.match(/^(?:youtube|ユーチューブ|ようつべ)(?:で|の)?(?:、)?(.+?)(?:の動画)?(?:を|って|、)?(?:検索して|探して|さがして|流して|見せて|かけて|開いて|調べて|再生して|出して)$/i)) || (m = s.match(/^(.+?)(?:を|、)?(?:youtube|ユーチューブ)で(?:検索して|探して|流して|見せて|かけて|開いて|再生して)$/i))) return { do: 'tube', what: m[1] };
  if ((m = s.match(/^(?:ネットで(?:、)?)?(.+?)(?:を|って|について|のこと|は|、)?(?:ネットで|ちょっと|さくっと)?調べ(?:て|といて|ておいて|てみて|てきて)$/)) && !/(?:google|グーグル)/i.test(s) && m[1].length > 1) return { do: 'find', what: m[1].replace(/(?:を|って|は)$/, '') }; if ((m = s.match(/^(?:look|search) up (.+)$/i)) || (m = s.match(/^(?:look|search) (.+) up$/i))) return { do: 'find', what: m[1] };
  if ((m = s.match(/^(?:(?:google|グーグル|ネット)(?:で|に)?(?:、)?)?(.+?)(?:を|って|について|のこと|、)?(?:検索して|ググって|ぐぐって)$/i)) || (m = s.match(/^(?:google|グーグル)で(?:、)?(.+?)(?:を|って|、)?(?:調べて|探して|見て)$/i)) || (m = s.match(/^(?:google|search(?: for)?) (.+)$/i))) return { do: 'search', what: m[1].replace(/(?:を|って)$/, '') };
  if ((m = s.match(/^(.+?)(?:っていう)?(?:の)?(?:アプリ|サイト|ソフト|フォルダー?)?(?:を|って|、)?\s*(?:開いて(?:みて|おいて|おいてくれ)?|開いといて|ひらいて|開けて|開ける|開けれる|ひらける|起動(?:して)?|立ち上げて|オープン(?:して)?|つけて|出して)$/)) || (m = s.match(/^(?:open|launch|start)(?: up)? (.+)$/i))) return { do: 'open', what: m[1].replace(/(?:を|の)$/, '').trim() };
  return null;
}
const tidy = (s) => (s || '').replace(/^(?:、|に|の|で)+/, '').replace(/(?:、|って|と|を|の)+$/, '').trim();
// Sounds like a request to the computer, but not one of the clear ones above. Claude gets the short menu for this one turn.
const maybe = (t) => /(開い|開け|起動|立ち上げ|つけて|流して|かけて|再生|検索|探して|音量|音を|タイマー|アラーム|起こして|閉じて|止めて|見せて|リスト|切り替え|背景|集中|ポモドーロ|\bopen\b|\bplay\b|\bsearch\b|\bremind\b)/i.test(t) && /(て|で|る|い|の|ない|よ|ね|かな|お願い|please|[a-z])[。？?！!]*$/i.test(t.trim());
const MENU = '〔これはパソコンの操作の頼みごとかもしれない。そうなら「する」の行も必ず書く〕';
/* What Claude may order. It sits in her standing instructions, so it costs next to nothing per turn. */
const HANDS = `# パソコンの操作
相手はパソコンのことも頼んでくる。あなたは本当にできる。音声の聞きまちがいが多いので、言葉がくずれていても頼みごとだとわかったら、聞き返さずにやる（「スクションとて」はスクショ撮って）。せりふは「はいよ！」のように短くして、次の行に一つだけ書く。せりふで言うだけでは何も起きないので、やると言うなら必ず書く。
する|open|アプリかサイトの名前
する|go|前に出すアプリの名前
する|search|検索ページで開く言葉
する|tube|YouTubeで探す言葉
する|save（スクショを撮って保存）
する|press|down、up、top、bottom、tabnext、tabprev、tabclose、tabundo、tabnew、back、forward、reload、full、min、zoomin、zoomoutのどれか
する|type|相手が言った通りの文（カーソルの所に打つ）
する|volume|0から100
する|media|play、next、prevのどれか
する|desk（デスクトップを見せる）
する|stat（パソコンの重さを調べる）
する|timer|分|用件
する|alarm|時:分|用件
する|list|リストに入れるもの
する|focus（二十五分の集中タイム）
する|bg|背景の場所（海、夜の街、カフェ、教室、神社、桜、温泉、電車など。「夕方の」「夜の」もつけられる）
する|wear|あなたの服か物（サンタ、パジャマ、カフェ、セーラー、チェック、桜、黒、いつもの、猫耳、メガネ、リボン。外す時は「猫耳を外す」）
頼みごとではない、ただの話の時は書かない。昔の話や「〜した」という報告も頼みごとではない。ここにないこと（クリック、削除、送信、買い物など）は、できないとあっさり言う。`;
const KEYS = /^(?:down|up|top|bottom|tabnext|tabprev|tabclose|tabundo|tabnew|back|forward|reload|full|min|zoomin|zoomout)$/, letters = (s) => wide(s).replace(/[\s、。！？!?「」]/g, '');
const his = (a, said) => { const x = [...letters(a)], y = letters(said); return x.length > 0 && x.filter((c) => y.includes(c)).length / x.length >= 0.6; }; // only words he really said may be typed
function obey(line, menu = true, said = '') { // only what is on the menu, nothing else; without the menu, only looking things up
  const [k, a = '', b = ''] = line.split(/[|｜]/).map((x) => x.trim()); if (k === 'hang') return { do: 'hang', quiet: true }; if (k === 'takeback') return menu ? { do: 'takeback', quiet: true } : null; if (k === 'lookup' && a.length > 1) return { do: 'find', what: a.slice(0, 80), quiet: true }; if (k === 'weather' && a) return { do: 'weather', where: a.slice(0, 40), quiet: true }; if (!menu) return null; if (k === 'save' || k === 'stat' || k === 'desk') return { do: k }; if (k === 'wear' && a) return { do: 'wear', what: a.replace(/を?(?:外す|取る)$/, '').slice(0, 20), ...(/(?:外す|取る)$/.test(a) ? { off: true } : {}) }; if (k === 'bg' && a) return { do: 'bg', what: a.slice(0, 20) }; if (k === 'press' && KEYS.test(a)) return { do: 'press', key: a }; if (k === 'type' && a && a.length < 200 && his(a, said)) return { do: 'type', what: a.replace(/^「(.*)」$/, '$1') }; if (k === 'list' && a) return { do: 'listadd', what: a.slice(0, 60) }; if (k === 'go' && a) return { do: 'go', what: a.slice(0, 40) }; if (k === 'focus') return { do: 'pomo' }; if (/^(open|search|tube)$/.test(k) && a) return { do: k, what: a.slice(0, 80) }; if (k === 'timer' && +wide(a) > 0 && +wide(a) <= 1440) return { do: 'timer', sec: Math.round(+wide(a) * 60), what: b.slice(0, 40) }; const m = wide(a).match(/^(\d{1,2}):(\d{2})$/); if (k === 'alarm' && m && +m[1] < 24 && +m[2] < 60) return { do: 'alarm', h: +m[1], m: +m[2], exact: true, what: b.slice(0, 40) }; if (k === 'volume' && /^\d{1,3}$/.test(wide(a))) return { do: 'volume', to: Math.min(100, +wide(a)) }; if (k === 'media' && /^(play|next|prev)$/.test(a)) return { do: 'media', key: a }; return null;
}
module.exports = { wits, maybe, MENU, HANDS, obey, bare, digits, pad };
