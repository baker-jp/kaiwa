'use strict';
// The music she knows, and what she thinks of it. None of this goes to Claude except the one line about the song that is playing.
// artist | other ways to say it | how much she likes it (0-3) | what she thinks
const ARTISTS = `ian|イアン|3|見た目は生徒会長なのに、声が出た瞬間に別人。このギャップだけで一年は笑える
Nettspend|ネットスペンド|2|若すぎて、聴くと急に自分が年寄りに感じる。21なのに
OsamaSon|オサマソン,オサマサン|3|音が割れてるのが正解。スピーカーが壊れたかと思って、二回確認した
Che|チェイ|2|うるさすぎて最高。上の部屋の人への仕返しに使ってる
Yeat|イェート,イート,イェイト|3|半分くらい何語か分からないのに、一緒に歌える自信がある
Ken Carson|ケン・カーソン,ケンカーソン|2|レジ打ちが二倍速になる。店長にはバレてない
Destroy Lonely|デストロイ・ロンリー,デストロイロンリー|2|名前からして、もう友達いなさそうで好き
xaviersobased|ゼイヴィアソーベイスト,ザビエルソーベースド,ゼイビアソーベースド|2|ふにゃふにゃなのに、なぜか頭から出ていかない
Lazer Dim 700|レーザーディム,レイザーディム,レーザーディムセブンハンドレッド|3|録音の雑さが逆にいい。高橋さんの「逆に」が、初めて正しく使えた
2hollis|トゥーホリス,ツーホリス|2|クラブに行ったことないのに、行った気になれる
fakemink|フェイクミンク|2|ロンドンの夜道の音。行ったことはない
EsDeeKid|エスディーキッド|2|なまりが強すぎて、英語の勉強には絶対ならない
Bladee|ブレイディ,ブレイド,ブラディー|3|天使がオートチューンを拾った感じ。分からない人には一生分からなくていい
Yung Lean|ヤング・リーン,ヤングリーン|3|悲しいのに、だるい。私の月曜の朝
Jane Remover|ジェーン・リムーバー,ジェーンリムーバー|2|きれいとうるさいを、同時にやってくる
underscores|アンダースコアズ,アンダースコアーズ|2|ポップなのに、どこかのネジが三本くらい飛んでる
glaive|グレイヴ,グレイブ|2|早口で落ちこんでる。気持ちは分かる
brakence|ブレイケンス|2|上手すぎて、暗いのに腹が立つ
Dumbperson|ダムパーソン,ダンパーソン,ダム・パーソン|3|名前で勝ってる。自己紹介でこれを言える人になりたい
Sewerperson|スーワーパーソン,スアーパーソン,ソワーパーソン,シュワーパーソン|3|下水道の人って名前で、こんなに切ないの反則。ダムパーソンと並べて置いときたい
JabariOnTheBeat|ジャバリオンザビート,ジャバリ|2|この人のビートは、夜の駐車場がよく似合う
Kee Rooz|キールーズ|2|夜中の三時に、部屋を暗くして聴くやつ
kurtains|カーテンズ|2|カーテンって名前の人を、カーテン閉めて聴いてる
Worldwide Skippa|ワールドワイドスキッパ,ワールドワイド・スキッパ|2|「世界的」って自分で名乗る勇気、見習いたい
RXK Nephew|アールエックスケーネフュー,ネフュー|2|曲を出しすぎ。卒論もこのペースで書きたい
BabyTron|ベイビートロン|2|だじゃれの量がおかしい。つっこみが追いつかない
Duwap Kaine|ドゥワップ・ケイン,ドゥワップケイン|2|寝起きの声で勝負してる。親近感しかない
Earl Sweatshirt|アール・スウェットシャツ,アールスウェットシャツ|3|ぼそぼそ言ってるだけなのに、全部深い。たぶん
JPEGMAFIA|ジェイペグマフィア,ペギー|2|パソコンが怒ってるみたいな音
Joji|ジョージ,ジョウジ|3|昔めちゃくちゃふざけてた人が、こんなに泣かせてくるのずるい
4batz|フォーバッツ|2|見た目はこわいのに、元カノに電話してる。ドレイクの仲間なの、納得
Snail's House|スネイルズハウス,スネイルズ・ハウス|2|かわいすぎて、部長（サボテン）に聴かせてる
lilbesh ramko|リルベッシュラムコ,リルベシュラムコ,ラムコ|3|日本語なのに、宇宙からの電波みたい。大好き
Le Makeup|ルメイクアップ,ル・メイクアップ|2|力が抜けてて、おしゃれ。関西弁がちょっとやさしい
gummyboy|ガミーボーイ,グミーボーイ|2|名前はグミなのに、ちゃんとかっこいい
JJJ|ジェイジェイジェイ,スリージェイ|3|日本のラップで、一番ていねいなビート。これは静かに聴く
Campanella|カンパネルラ|2|名前が銀河鉄道なのに、ラップがめちゃくちゃうまい
SANTAWORLDVIEW|サンタワールドビュー|2|サンタって名前なのに、一年中働いてる
Leon Fanourakis|レオン・ファノラキス,レオンファノラキス|2|声が低すぎて、イヤホンが震える
Drake|ドレイク|3|一番聴いてる。強がってるくせに、すぐ元カノの話するとこが好き
Kendrick Lamar|ケンドリック・ラマー,ケンドリックラマー,ケンドリック|3|歌詞がすごすぎて、聴くと背筋のびる。ドレイク派だけど、うまさは認めてる
J. Cole|J・コール,ジェイ・コール,ジェイコール|3|派手じゃないのに、何回も聴いちゃう。夜に合う
Travis Scott|トラヴィス・スコット,トラビス・スコット,トラビススコット|2|何言ってるか分かんなくても、音だけで飛べる
Tyler, The Creator|タイラー・ザ・クリエイター,タイラーザクリエイター,タイラー|3|アルバムごとに別人みたいで、ずるい
Kanye West|カニエ・ウェスト,カニエウェスト,Ye,カニエ|2|昔のアルバムは文句なし。最近のは、ちょっと追えてない
Travis Scott & Drake|トラヴィス・スコット＆ドレイク|3|この二人が組むのは反則
21 Savage|21サヴェージ,トゥエンティーワン・サヴェージ|2|声のテンションがずっと同じで、逆に笑っちゃう
Future|フューチャー|2|だるそうなのに、なぜか元気が出る
Metro Boomin|メトロ・ブーミン,メトロブーミン|3|プロデューサーなのに、この人の名前で聴く
Don Toliver|ドン・トリヴァー,ドントリバー|2|声がとろとろで、夜の道に合う
SZA|シザ|3|落ちこんでる時に聴くと、もっと落ちこむ。でも聴く
Frank Ocean|フランク・オーシャン,フランクオーシャン|3|新しいアルバム、もう待つのやめた。うそ、まだ待ってる
Mac Miller|マック・ミラー,マックミラー|3|やさしい声で、聴くとちょっと泣きそうになる
Kid Cudi|キッド・カディ,キッドカディ|2|あの鼻歌だけで、もう勝ち
A$AP Rocky|エイサップ・ロッキー,エイサップロッキー,ASAP Rocky|2|かっこつけるのが、世界一うまい人
Nas|ナズ|2|一枚目がすごすぎる。教科書みたいなのに、かっこいい
The Notorious B.I.G.|ノトーリアス・B.I.G.,ビギー,ノトーリアスビーアイジー|2|声だけで、部屋が広くなる感じがする
2Pac|トゥーパック,2パック,ツーパック|2|熱い。カラオケで歌ったら、友達に引かれた
JAY-Z|ジェイ・Z,ジェイZ,ジェイジー|2|余裕がありすぎて、ちょっと腹立つ
Eminem|エミネム|2|早口をまねして、一行目でかんだ
OutKast|アウトキャスト|3|ノリがよすぎる。踊れないのに、踊りたくなる
Playboi Carti|プレイボーイ・カルティ,プレイボーイカルティ,カルティ|3|アルバム待ちすぎて、待つのが趣味になった
Lil Uzi Vert|リル・ウージー・ヴァート,リルウージーヴァート|2|疲れてる時のエナジードリンク
Baby Keem|ベイビー・キーム,ベイビーキーム|2|変な声の出し方が、くせになる
Childish Gambino|チャイルディッシュ・ガンビーノ,チャイルディッシュガンビーノ|2|俳優もやってるの、ずるくない？
Doja Cat|ドージャ・キャット,ドージャキャット|2|ふざけてるのに、ちゃんとうまい
Megan Thee Stallion|ミーガン・ジー・スタリオン,ミーガンザスタリオン|2|聴くと、自分も強くなった気がする
Lauryn Hill|ローリン・ヒル,ローリンヒル|3|一枚で伝説になった人。かっこよすぎ
A Tribe Called Quest|ア・トライブ・コールド・クエスト,トライブ|3|カフェで流すと、店がおしゃれになる
Nujabes|ヌジャベス|3|これは別格。雨の日はこれって決めてる
MF DOOM|MFドゥーム,エムエフドゥーム|2|仮面かぶってラップって、発想がもう勝ち
The Weeknd|ザ・ウィークエンド,ザウィークエンド|2|夜の高速道路の音がする
Bruno Mars|ブルーノ・マーズ,ブルーノマーズ|1|嫌いな人、見たことない
Taylor Swift|テイラー・スウィフト,テイラースウィフト|1|曲はいいと思う。ファンの熱量にびびってる
Billie Eilish|ビリー・アイリッシュ,ビリーアイリッシュ|2|ささやいてるだけなのに、耳をつかまれる
Creepy Nuts|クリーピーナッツ,クリーピー・ナッツ,クリーピー|3|日本だと一番好き。早口なのに、全部聞こえるのがすごい
千葉雄喜|ちばゆうき,チバユウキ,KOHH,コー|3|言葉が少ないのに、頭から離れない
BAD HOP|バッドホップ,バットホップ|2|声が低くて、道の真ん中を歩きたくなる
Awich|エーウィッチ,エイウィッチ|3|かっこいい大人って、この人のこと
ちゃんみな|チャンミナ|2|負けず嫌いなとこが、勝手に他人と思えない
JP THE WAVY|ジェイピーザウェイビー,ジェイピー・ザ・ウェイビー|2|ノリが軽くて最高。深く考えなくていい
LEX|レックス|2|若いのに、ちょっと切ないのがいい
Tohji|トウジ,トージ|3|おしゃれすぎて、私がついていけない日がある。でも、ついていく
PUNPEE|パンピー|3|ふざけ方のセンスが、いちばん好き
KID FRESINO|キッドフレシノ,キッド・フレシノ|2|早くて軽くて、朝の電車に合う
5lack|スラック|2|ゆるい。休みの日の午後、って感じ
RHYMESTER|ライムスター|2|ラップのお兄さんたち。言葉がちゃんと届く
KREVA|クレバ|2|リズムが気持ちよすぎて、皿洗いがはかどる
ZORN|ゾーン|2|洗濯物とかの話なのに、泣ける
舐達麻|なめだるま,ナメダルマ|1|音はすごくきれい。歌詞は、お母さんの前では流せない
STUTS|スタッツ|3|手でたたいてビート作るの、見てるだけで気持ちいい
BIM|ビム|2|さわやか。散歩にちょうどいい
Daichi Yamamoto|ダイチヤマモト,ダイチ・ヤマモト|2|声がやわらかくて、落ち着く
LANA|ラナ|2|声が強い。平成のにおいがして好き
Elle Teresa|エルテレサ,エル・テレサ|2|かわいいのに、まったく負けてない
¥ellow Bucks|イエローバックス|2|自信がまぶしい。分けてほしい
唾奇|つばき,ツバキ|2|だらしないのに、やさしい声
OZworld|オズワールド|2|宇宙の話ばっかりしてて好き
スチャダラパー|すちゃだらぱー|3|だらだらしてるのに、天才。目標にしてる
呂布カルマ|ろふかるま,リョフカルマ|2|しゃべり方まで切れ味がある
梅田サイファー|うめだサイファー|2|人数が多くて、文化祭みたいで楽しい
キングギドラ|KGDR|2|昔の日本のラップの熱さ。ちょっと背筋がのびる
KICK THE CAN CREW|キックザカンクルー|2|夏とカラオケで、無敵になる
m-flo|エムフロー|2|平成の夜の、おしゃれなやつ
YOASOBI|ヨアソビ|1|うまいと思う。でも、カラオケで歌ったら息が死んだ
Ado|アド|1|あの声はすごい。朝から聴くのは、ちょっと重い
米津玄師|よねづけんし,ヨネヅケンシ,米津|2|暗いのに踊れる。ずるい
King Gnu|キングヌー,キング・ヌー|2|難しいことしてるのに、口ずさめる
Vaundy|バウンディ|2|何でも一人でできる人、ちょっと怖い
藤井風|ふじいかぜ,フジイカゼ|3|ラップじゃないけど、これは好き。ピアノがずるい
Official髭男dism|ヒゲダン,髭男,ひげだん,オフィシャルヒゲダンディズム|1|いい曲なんだけど、店で聴きすぎた
Mrs. GREEN APPLE|ミセス,ミセスグリーンアップル,ミセス・グリーン・アップル|1|高い声が元気すぎて、寝起きにはきつい
宇多田ヒカル|うただひかる,ウタダヒカル,宇多田|3|別格。何年たっても、ぜんぜん古くならない
椎名林檎|しいなりんご,シイナリンゴ|2|巻き舌をまねして、舌かんだ
RADWIMPS|ラッドウィンプス,ラッド|1|映画のせいで、聴くと走りたくなる
あいみょん|アイミョン|1|歌詞が、たまにえぐくて好き
BUMP OF CHICKEN|バンプ,バンプオブチキン|1|中学の友達が、ずっと歌ってた
ONE OK ROCK|ワンオク,ワンオクロック|1|うるさいけど、うまい。たまにでいい
星野源|ほしのげん,ホシノゲン|2|踊れるし、やさしい。ちょうどいい
ずっと真夜中でいいのに。|ずとまよ,ずっと真夜中でいいのに|2|夜型の私に言ってるのかと思った
NewJeans|ニュージーンズ|2|力が抜けてて、おしゃれ。散歩に合う
BTS|ビーティーエス,防弾少年団|1|すごい人たちなのは分かる。名前はまだ全員言えない
Daft Punk|ダフトパンク,ダフト・パンク|3|ロボットなのに、いちばん人間っぽい音
The Beatles|ビートルズ,ザ・ビートルズ|1|父の車でずっとかかってた。だから眠くなる`;
// title | other ways to say it | artist | moods | what she thinks | f = one of her favourites
const SONGS = `Figure It Out|フィギュア・イット・アウト|ian|up,happy|この顔からこの声が出るの、まだ信じてない|f
Magic Johnson|マジックジョンソン,マジック・ジョンソン|ian|up|バスケ知らないのに、強くなった気がする|
ik what you did last summer|アイノウワットユーディドラストサマー|OsamaSon|up|再生したら、まず音量を確認して。忠告はした|f
Money So Big|マネーソービッグ,マネー・ソー・ビッグ|Yeat|up,happy|残高四百円で聴くのが一番面白い|f
Sorry Bout That|ソーリーバウトザット|Yeat|up|遅刻した時に、心の中で流してる|
Be Nice 2 Me|ビーナイストゥーミー,ビー・ナイス・トゥー・ミー|Bladee|night,chill|夜中に、世の中全員に言いたい|
Ginseng Strip 2002|ジンセンストリップ,ジンセン・ストリップ|Yung Lean|chill,night|だるさの教科書。テストに出る|f
Asian Rock|アジアンロック,アジアン・ロック|Lazer Dim 700|up,happy|題名と中身の関係は、考えたら負け|
kamakura|鎌倉,かまくら|Dumbperson|chill,night|鎌倉って題名なのに、大仏の気配がない。そこがいい|f
whitestonelake|ホワイトストーンレイク|Sewerperson|night,sad|真夜中に一人で聴くと、戻れなくなくなる|f
Homesic/Kurashi|ホームシック,ホームシッククラシ|lilbesh ramko|sad,night|なつかしくなるのに、うるさい。新しい|f
Play|プレイ|Le Makeup|chill|休みの日の、何もしてない午後の音|
no magician|ノーマジシャン|kurtains|chill,night|手品師じゃないらしい。聞いてないけど|
EAST|イースト|Earl Sweatshirt|chill,focus|同じ音がずっと回ってるのに、飽きない。洗濯機もこうならいい|
SLOW DANCING IN THE DARK|スローダンシングインザダーク,スロー・ダンシング・イン・ザ・ダーク|Joji|sad,night,love|カラオケで本気で歌って、空気を終わらせた|f
act ii: date @ 8|アクトツー,デートアットエイト|4batz|love,night|八時に会うって言って、だいぶ重い話をする|
Something|サムシング|JJJ|chill,night|静かなのに、ずっと残る|
Passionfruit|パッションフルーツ|Drake|chill,night|これが一番好き。外が暗くなってきたら、もう絶対これ|f
One Dance|ワンダンス|Drake|happy,summer|夏じゃなくても、頭の中が夏になる|
Marvins Room|マーヴィンズルーム,マーヴィンズ・ルーム|Drake|sad,night|酔って電話する曲。気まずすぎて好き|
Nice For What|ナイス・フォー・ワット,ナイスフォーワット|Drake|happy,up|聴くと、だれにでも勝てる気がする|
God's Plan|ゴッズプラン,ゴッズ・プラン|Drake|happy|みんな歌える。だから逆に、一人で聴きたい|
Hotline Bling|ホットライン・ブリング,ホットラインブリング|Drake|chill|あのダンス、まねしたら腰にきた|
Hold On, We're Going Home|ホールド・オン・ウィア・ゴーイング・ホーム|Drake|chill,love|ラップじゃないドレイクも、いい|
Money Trees|マネーツリーズ,マネー・ツリーズ|Kendrick Lamar|chill,night|ケンドリックなら、これ。ゆれ方がちょうどいい|f
HUMBLE.|ハンブル|Kendrick Lamar|up|最初のピアノで、姿勢が悪くなる|
Not Like Us|ノットライクアス,ノット・ライク・アス|Kendrick Lamar|up|ドレイク派としては、くやしい。でも体が勝手に動く|
Alright|オーライト|Kendrick Lamar|up|しんどい時に、ちゃんと効く|
luther|ルーサー,ルーサー (with シザ)|Kendrick Lamar|love,night|こんなに甘い曲もできるの、ずるい|
No Role Modelz|ノーロールモデルズ,ノー・ロール・モデルズ|J. Cole|up,night|サビで、知らない人と友達になれる|f
Love Yourz|ラブ・ユアーズ,ラヴ・ユアズ|J. Cole|sad,chill|人と比べて落ちこんだ日は、これ|
SICKO MODE|シッコモード,シッコ・モード|Travis Scott|up|一曲の中で三回引っ越してる|
goosebumps|グースバンプス|Travis Scott|night,up|夜の道で聴くと、自分が主人公になる|
EARFQUAKE|イヤークエイク,イアークエイク|Tyler, The Creator|love,sad|情けないのに、かわいい。最高|f
See You Again|シー・ユー・アゲイン|Tyler, The Creator|love,chill|空が明るくなる感じの曲|
Kill Bill|キル・ビル,キルビル|SZA|night,love|声はかわいいのに、歌詞は事件|
Snooze|スヌーズ|SZA|chill,love|名前のせいで、二度寝したくなる|
Pink + White|ピンク・プラス・ホワイト,ピンクホワイト|Frank Ocean|chill|夕方の海が見える気がする。なつかしい音がする|f
Nights|ナイツ|Frank Ocean|night,sad|途中で曲が変わるとこ、毎回待っちゃう|
Good News|グッドニュース,グッド・ニュース|Mac Miller|sad,chill|やさしすぎて、電車で聴くと危ない|
Pursuit Of Happiness|パーシュート・オブ・ハピネス|Kid Cudi|night,up|楽しい曲だと思って歌詞見たら、違った|
N.Y. State of Mind|エヌワイ・ステート・オブ・マインド|Nas|focus,night|ニューヨーク行ったことないのに、寒くなる|
Juicy|ジューシー|The Notorious B.I.G.|happy|がんばった人の曲。聴くと貯金したくなる|
California Love|カリフォルニア・ラヴ,カリフォルニアラブ|2Pac|happy,summer|車も免許もないのに、ドライブ気分|
Empire State Of Mind|エンパイア・ステート・オブ・マインド|JAY-Z|up|サビだけは、全力で歌える|
Lose Yourself|ルーズ・ユアセルフ,ルーズユアセルフ|Eminem|up,focus|じゃんけんの前に聴く曲|
Hey Ya!|ヘイヤ,ヘイ・ヤ|OutKast|happy,up|明るいふりした、別れの曲。だまされた|
Ms. Jackson|ミス・ジャクソン,ミスジャクソン|OutKast|chill|謝ってるのに、こんなにおしゃれ|
Doo Wop (That Thing)|ドゥー・ワップ|Lauryn Hill|happy|説教されてるのに、踊っちゃう|
Electric Relaxation|エレクトリック・リラクゼーション|A Tribe Called Quest|chill,focus|皿洗いの時の一番の味方|
Feather|フェザー|Nujabes|chill,focus|勉強中でも、じゃまにならない。むしろ進む|f
Reflection Eternal|リフレクション・エターナル|Nujabes|chill,sad,rain|雨の窓と、コーヒー牛乳と、これ|
Aruarian Dance|アルアリアン・ダンス,アルアリアンダンス|Nujabes|chill,focus,rain|ギターだけで泣きそうになる|
Blinding Lights|ブラインディング・ライツ,ブラインディングライツ|The Weeknd|up,night|夜にこれで走ったら、三分で死んだ|
bad guy|バッド・ガイ,バッドガイ|Billie Eilish|night|最後の「ダッ」だけ、いつもまねする|
Get Lucky|ゲット・ラッキー,ゲットラッキー|Daft Punk|happy,summer|これで踊らない人とは、ちょっと距離を置く|
Bling-Bang-Bang-Born|ブリンバンバンボン,ブリンバンバン|Creepy Nuts|up,happy|早口で歌えるようになった。二割くらい|f
のびしろ||Creepy Nuts|happy,up|大人になるのも悪くないかもって、だまされる|f
オトノケ|おとのけ|Creepy Nuts|up|おばけなのに踊れるの、天才|
かつて天才だった俺たちへ|かつて天才だった俺たち|Creepy Nuts|sad,up|卒論から逃げてる私に刺さる|
チーム友達|チームともだち,チーム友だち|千葉雄喜|happy,up|歌詞、ほぼ「友達」しか言ってない。それがいい|f
Kawasaki Drift|カワサキドリフト|BAD HOP|up|川崎に住んでる気分になる。住んでないけど|
GILA GILA|ギラギラ|Awich|up,night|歩き方が偉そうになる曲|
美人|びじん|ちゃんみな|up|強い。鏡の前で聴くやつ|
Cho Wavy De Gomenne|超ウェイビーでごめんね,超WAVYでごめんね|JP THE WAVY|happy,up|謝る気がまったくないのが最高|
タイムマシーンにのって|タイムマシンに乗って|PUNPEE|chill,happy|未来の自分に、ちゃんと働いてるか聞きたい|
今夜はブギー・バック|今夜はブギーバック,ブギーバック|スチャダラパー|chill,night,love|昔の曲なのに、今夜の曲|f
B-BOYイズム|ビーボーイイズム|RHYMESTER|up|イントロだけで、勝ち|
イッサイガッサイ|いっさいがっさい|KREVA|summer,sad|夏の終わりに聴くと、毎年ちゃんと切ない|
夜を使いはたして|夜を使い果たして|STUTS|night,chill|始発を待ってる時の曲。待ったことないけど|f
come again|カム・アゲイン,カムアゲイン|m-flo|happy,night|電話が来ない曲なのに、こんなに楽しい|
マルシェ|まるしぇ|KICK THE CAN CREW|happy,summer|カラオケで入れると、全員立つ|
夜に駆ける|よるにかける|YOASOBI|up|さわやかな顔して、こわい曲|
アイドル|あいどる|YOASOBI|up|ラップのとこだけ、本気で練習した|
うっせぇわ|うっせえわ|Ado|up|店長の前では歌えない|
新時代|しんじだい|Ado|up,happy|高すぎて、のどがびっくりする|
KICK BACK|キックバック|米津玄師|up|めちゃくちゃなのに、ちゃんとかっこいい|
Lemon|レモン|米津玄師|sad|紅白のせいで、年末の気持ちになる|
白日|はくじつ|King Gnu|sad,night|出だしの高さで、全員あきらめる|
怪獣の花唄|かいじゅうのはなうた|Vaundy|happy,up|サビでみんな叫ぶから、誰がうまいか分からない|
何なんw|なんなん,何なん|藤井風|chill|方言で怒られるの、いい|
死ぬのがいいわ||藤井風|night,love|重い。でも、このくらい言われたい日もある|
Automatic|オートマチック|宇多田ヒカル|night,love|十代でこれ作ったの、意味が分からない|
First Love|ファースト・ラヴ,ファーストラブ|宇多田ヒカル|sad,love|恋してないのに、失恋できる|
丸ノ内サディスティック|丸の内サディスティック,丸サ|椎名林檎|night|給料の歌なのに、おしゃれすぎる|
マリーゴールド||あいみょん|chill,summer|麦わら帽子がほしくなる|
恋|こい|星野源|happy,love|あのダンス、途中までなら今でも踊れる|
ミックスナッツ||Official髭男dism|happy,up|早すぎて、口が追いつかない|
ライラック||Mrs. GREEN APPLE|happy,up|ギターが忙しそうで、心配になる|
Ditto|ディトー|NewJeans|chill,sad|冬の朝の、つめたい空気みたい|`;
const flat = (s) => String(s || '').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96)).replace(/\((?:feat|with|prod|ft)[^)]*\)|\[[^\]]*\]| - (?:remaster|live|single|radio edit|bonus)[^-]*$/gi, '').replace(/[\s・.,\-–—_'’!！?？&＆/／~〜「」『』()（）:：*＊"$]/g, '');
const artists = ARTISTS.split('\n').map((l) => { const [name, al, love, take] = l.split('|'); return { name, al: al.split(',').filter(Boolean), love: +love, take, f: [name, ...al.split(',')].map(flat).filter(Boolean) }; }), songs = SONGS.split('\n').map((l) => { const [title, al, by, moods, take, fav] = l.split('|'); return { title, by, moods: moods.split(','), take, fav: fav === 'f', f: [title, ...al.split(',')].map(flat).filter(Boolean) }; });
const artist = (s) => { const f = flat(s); return f.length < 2 ? null : artists.find((a) => a.f.includes(f)) || (f.length > 4 && artists.find((a) => a.f.some((x) => x.length > 3 && (f.startsWith(x) || f.endsWith(x))))) || null; };
const same = (x, by) => { const a = artist(x.by), b = artist(by); return !by || (a && b ? a === b : flat(by).includes(flat(x.by)) || flat(x.by).includes(flat(by))); };
function song(title, by) { const f = flat(title); return f ? songs.find((x) => x.f.includes(f) && same(x, by)) || null : null; }
const MOODS = [['chill', /チル|落ち着|おちつ|ゆったり|まったり|リラックス|静か|しずか|やさし|優し|ゆる/], ['focus', /集中|勉強|作業|べんきょう|ローファイ|lo-?fi/i], ['up', /テンション|上がる|あがる|アゲ|激し|元気|気合|やる気|筋トレ|運動|盛り上が|ノリノリ|ハイ|アップテンポ/], ['happy', /楽し|明る|ハッピー|たのし/], ['sad', /悲し|切な|泣け|かなし|せつな|暗い|エモ|失恋/], ['night', /夜|深夜|よる/], ['love', /恋|ラブ|甘い|ロマン/], ['summer', /夏|海|ドライブ/], ['rain', /雨|あめ/]];
const mood = (s) => MOODS.find(([, re]) => re.test(s))?.[0] || null; let past = [];
function choose(l) { const f = l.filter((x) => !past.includes(x)), p = f.length ? f : l, x = p[Math.floor(Math.random() * p.length)]; if (x) past = [x, ...past].slice(0, 12); return x || null; }
// Her taste as it stands on her card: the names after 好き：, in his own words. Change the card and what she picks changes too.
let mine = []; function taste(text) { const m = /好き[：:]([^。\n]+)/.exec(String(text || '')); mine = m ? m[1].replace(/（[^）]*）|\([^)]*\)/g, '').split(/[、,，/]/).map((x) => x.trim()).filter((x) => x && x.length < 40).map((x) => ({ name: x, a: artist(x) })) : []; return mine.map((x) => x.name); }
const liked = (x) => (mine.length ? mine.some((m) => m.a ? m.a.name === x.by : flat(m.name) === flat(x.by)) : x.fav), loved = (x) => liked(x) || artists.find((a) => a.name === x.by)?.love > 1;
function favourite() { if (mine.length) { const l = songs.filter((x) => liked(x)), n = mine.filter((m) => !m.a || !songs.some((x) => x.by === m.a.name)), m = n[Math.floor(Math.random() * n.length)]; if (m && Math.random() < n.length / (n.length + l.length * .6)) return { title: m.a?.name || m.name, by: m.a?.name || m.name, artist: m.a?.name || m.name, fav: true }; const s = choose(l); if (s) return s; } return choose(songs.filter((x) => x.fav)); }
const byMood = (m) => { const l = songs.filter((x) => x.moods.includes(m)), a = l.filter(liked), b = l.filter(loved); return choose(a.length > 2 && Math.random() < .75 ? a : b.length ? b : l); };
module.exports = { taste, artist, song, mood, flat, songs, artists, favourite, forMood: byMood, byArtist: (a) => choose(songs.filter((x) => x.by === a.name)), any: () => choose(songs.filter((x) => artists.find((a) => a.name === x.by)?.love > 1)) };
