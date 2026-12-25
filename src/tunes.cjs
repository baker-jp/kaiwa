'use strict';
// Songs and artists she recognises by ear, with other ways to say them. What she likes is on her character card, not here.
// artist | other ways to say it
const ARTISTS = `ian|イアン
Nettspend|ネットスペンド
OsamaSon|オサマソン,オサマサン
Che|チェイ
Yeat|イェート,イート,イェイト
Ken Carson|ケン・カーソン,ケンカーソン
Destroy Lonely|デストロイ・ロンリー,デストロイロンリー
xaviersobased|ゼイヴィアソーベイスト,ザビエルソーベースド,ゼイビアソーベースド
Lazer Dim 700|レーザーディム,レイザーディム,レーザーディムセブンハンドレッド
2hollis|トゥーホリス,ツーホリス
fakemink|フェイクミンク
EsDeeKid|エスディーキッド
Bladee|ブレイディ,ブレイド,ブラディー
Yung Lean|ヤング・リーン,ヤングリーン
Jane Remover|ジェーン・リムーバー,ジェーンリムーバー
underscores|アンダースコアズ,アンダースコアーズ
glaive|グレイヴ,グレイブ
brakence|ブレイケンス
Dumbperson|ダムパーソン,ダンパーソン,ダム・パーソン
Sewerperson|スーワーパーソン,スアーパーソン,ソワーパーソン,シュワーパーソン
JabariOnTheBeat|ジャバリオンザビート,ジャバリ
Kee Rooz|キールーズ
kurtains|カーテンズ
Worldwide Skippa|ワールドワイドスキッパ,ワールドワイド・スキッパ
RXK Nephew|アールエックスケーネフュー,ネフュー
BabyTron|ベイビートロン
Duwap Kaine|ドゥワップ・ケイン,ドゥワップケイン
Earl Sweatshirt|アール・スウェットシャツ,アールスウェットシャツ
JPEGMAFIA|ジェイペグマフィア,ペギー
Joji|ジョージ,ジョウジ
4batz|フォーバッツ
Snail's House|スネイルズハウス,スネイルズ・ハウス
lilbesh ramko|リルベッシュラムコ,リルベシュラムコ,ラムコ
Le Makeup|ルメイクアップ,ル・メイクアップ
gummyboy|ガミーボーイ,グミーボーイ
JJJ|ジェイジェイジェイ,スリージェイ
Campanella|カンパネルラ
SANTAWORLDVIEW|サンタワールドビュー
Leon Fanourakis|レオン・ファノラキス,レオンファノラキス
Drake|ドレイク
Kendrick Lamar|ケンドリック・ラマー,ケンドリックラマー,ケンドリック
J. Cole|J・コール,ジェイ・コール,ジェイコール
Travis Scott|トラヴィス・スコット,トラビス・スコット,トラビススコット
Tyler, The Creator|タイラー・ザ・クリエイター,タイラーザクリエイター,タイラー
Kanye West|カニエ・ウェスト,カニエウェスト,Ye,カニエ
Travis Scott & Drake|トラヴィス・スコット＆ドレイク
21 Savage|21サヴェージ,トゥエンティーワン・サヴェージ
Future|フューチャー
Metro Boomin|メトロ・ブーミン,メトロブーミン
Don Toliver|ドン・トリヴァー,ドントリバー
SZA|シザ
Frank Ocean|フランク・オーシャン,フランクオーシャン
Mac Miller|マック・ミラー,マックミラー
Kid Cudi|キッド・カディ,キッドカディ
A$AP Rocky|エイサップ・ロッキー,エイサップロッキー,ASAP Rocky
Nas|ナズ
The Notorious B.I.G.|ノトーリアス・B.I.G.,ビギー,ノトーリアスビーアイジー
2Pac|トゥーパック,2パック,ツーパック
JAY-Z|ジェイ・Z,ジェイZ,ジェイジー
Eminem|エミネム
OutKast|アウトキャスト
Playboi Carti|プレイボーイ・カルティ,プレイボーイカルティ,カルティ
Lil Uzi Vert|リル・ウージー・ヴァート,リルウージーヴァート
Baby Keem|ベイビー・キーム,ベイビーキーム
Childish Gambino|チャイルディッシュ・ガンビーノ,チャイルディッシュガンビーノ
Doja Cat|ドージャ・キャット,ドージャキャット
Megan Thee Stallion|ミーガン・ジー・スタリオン,ミーガンザスタリオン
Lauryn Hill|ローリン・ヒル,ローリンヒル
A Tribe Called Quest|ア・トライブ・コールド・クエスト,トライブ
Nujabes|ヌジャベス
MF DOOM|MFドゥーム,エムエフドゥーム
The Weeknd|ザ・ウィークエンド,ザウィークエンド
Bruno Mars|ブルーノ・マーズ,ブルーノマーズ
Taylor Swift|テイラー・スウィフト,テイラースウィフト
Billie Eilish|ビリー・アイリッシュ,ビリーアイリッシュ
Creepy Nuts|クリーピーナッツ,クリーピー・ナッツ,クリーピー
千葉雄喜|ちばゆうき,チバユウキ,KOHH,コー
BAD HOP|バッドホップ,バットホップ
Awich|エーウィッチ,エイウィッチ
ちゃんみな|チャンミナ
JP THE WAVY|ジェイピーザウェイビー,ジェイピー・ザ・ウェイビー
LEX|レックス
Tohji|トウジ,トージ
PUNPEE|パンピー
KID FRESINO|キッドフレシノ,キッド・フレシノ
5lack|スラック
RHYMESTER|ライムスター
KREVA|クレバ
ZORN|ゾーン
舐達麻|なめだるま,ナメダルマ
STUTS|スタッツ
BIM|ビム
Daichi Yamamoto|ダイチヤマモト,ダイチ・ヤマモト
LANA|ラナ
Elle Teresa|エルテレサ,エル・テレサ
¥ellow Bucks|イエローバックス
唾奇|つばき,ツバキ
OZworld|オズワールド
スチャダラパー|すちゃだらぱー
呂布カルマ|ろふかるま,リョフカルマ
梅田サイファー|うめだサイファー
キングギドラ|KGDR
KICK THE CAN CREW|キックザカンクルー
m-flo|エムフロー
YOASOBI|ヨアソビ
Ado|アド
米津玄師|よねづけんし,ヨネヅケンシ,米津
King Gnu|キングヌー,キング・ヌー
Vaundy|バウンディ
藤井風|ふじいかぜ,フジイカゼ
Official髭男dism|ヒゲダン,髭男,ひげだん,オフィシャルヒゲダンディズム
Mrs. GREEN APPLE|ミセス,ミセスグリーンアップル,ミセス・グリーン・アップル
宇多田ヒカル|うただひかる,ウタダヒカル,宇多田
椎名林檎|しいなりんご,シイナリンゴ
RADWIMPS|ラッドウィンプス,ラッド
あいみょん|アイミョン
BUMP OF CHICKEN|バンプ,バンプオブチキン
ONE OK ROCK|ワンオク,ワンオクロック
星野源|ほしのげん,ホシノゲン
ずっと真夜中でいいのに。|ずとまよ,ずっと真夜中でいいのに
NewJeans|ニュージーンズ
BTS|ビーティーエス,防弾少年団
Daft Punk|ダフトパンク,ダフト・パンク
The Beatles|ビートルズ,ザ・ビートルズ`;
// title | other ways to say it | artist | moods | what she thinks | f = one of her favourites
const SONGS = `Figure It Out|フィギュア・イット・アウト|ian|up,happy
Magic Johnson|マジックジョンソン,マジック・ジョンソン|ian|up
ik what you did last summer|アイノウワットユーディドラストサマー|OsamaSon|up
Money So Big|マネーソービッグ,マネー・ソー・ビッグ|Yeat|up,happy
Sorry Bout That|ソーリーバウトザット|Yeat|up
Be Nice 2 Me|ビーナイストゥーミー,ビー・ナイス・トゥー・ミー|Bladee|night,chill
Ginseng Strip 2002|ジンセンストリップ,ジンセン・ストリップ|Yung Lean|chill,night
Asian Rock|アジアンロック,アジアン・ロック|Lazer Dim 700|up,happy
kamakura|鎌倉,かまくら|Dumbperson|chill,night
whitestonelake|ホワイトストーンレイク|Sewerperson|night,sad
Homesic/Kurashi|ホームシック,ホームシッククラシ|lilbesh ramko|sad,night
Play|プレイ|Le Makeup|chill
no magician|ノーマジシャン|kurtains|chill,night
EAST|イースト|Earl Sweatshirt|chill,focus
SLOW DANCING IN THE DARK|スローダンシングインザダーク,スロー・ダンシング・イン・ザ・ダーク|Joji|sad,night,love
act ii: date @ 8|アクトツー,デートアットエイト|4batz|love,night
Something|サムシング|JJJ|chill,night
Passionfruit|パッションフルーツ|Drake|chill,night
One Dance|ワンダンス|Drake|happy,summer
Marvins Room|マーヴィンズルーム,マーヴィンズ・ルーム|Drake|sad,night
Nice For What|ナイス・フォー・ワット,ナイスフォーワット|Drake|happy,up
God's Plan|ゴッズプラン,ゴッズ・プラン|Drake|happy
Hotline Bling|ホットライン・ブリング,ホットラインブリング|Drake|chill
Hold On, We're Going Home|ホールド・オン・ウィア・ゴーイング・ホーム|Drake|chill,love
Money Trees|マネーツリーズ,マネー・ツリーズ|Kendrick Lamar|chill,night
HUMBLE.|ハンブル|Kendrick Lamar|up
Not Like Us|ノットライクアス,ノット・ライク・アス|Kendrick Lamar|up
Alright|オーライト|Kendrick Lamar|up
luther|ルーサー,ルーサー (with シザ)|Kendrick Lamar|love,night
No Role Modelz|ノーロールモデルズ,ノー・ロール・モデルズ|J. Cole|up,night
Love Yourz|ラブ・ユアーズ,ラヴ・ユアズ|J. Cole|sad,chill
SICKO MODE|シッコモード,シッコ・モード|Travis Scott|up
goosebumps|グースバンプス|Travis Scott|night,up
EARFQUAKE|イヤークエイク,イアークエイク|Tyler, The Creator|love,sad
See You Again|シー・ユー・アゲイン|Tyler, The Creator|love,chill
Kill Bill|キル・ビル,キルビル|SZA|night,love
Snooze|スヌーズ|SZA|chill,love
Pink + White|ピンク・プラス・ホワイト,ピンクホワイト|Frank Ocean|chill
Nights|ナイツ|Frank Ocean|night,sad
Good News|グッドニュース,グッド・ニュース|Mac Miller|sad,chill
Pursuit Of Happiness|パーシュート・オブ・ハピネス|Kid Cudi|night,up
N.Y. State of Mind|エヌワイ・ステート・オブ・マインド|Nas|focus,night
Juicy|ジューシー|The Notorious B.I.G.|happy
California Love|カリフォルニア・ラヴ,カリフォルニアラブ|2Pac|happy,summer
Empire State Of Mind|エンパイア・ステート・オブ・マインド|JAY-Z|up
Lose Yourself|ルーズ・ユアセルフ,ルーズユアセルフ|Eminem|up,focus
Hey Ya!|ヘイヤ,ヘイ・ヤ|OutKast|happy,up
Ms. Jackson|ミス・ジャクソン,ミスジャクソン|OutKast|chill
Doo Wop (That Thing)|ドゥー・ワップ|Lauryn Hill|happy
Electric Relaxation|エレクトリック・リラクゼーション|A Tribe Called Quest|chill,focus
Feather|フェザー|Nujabes|chill,focus
Reflection Eternal|リフレクション・エターナル|Nujabes|chill,sad,rain
Aruarian Dance|アルアリアン・ダンス,アルアリアンダンス|Nujabes|chill,focus,rain
Blinding Lights|ブラインディング・ライツ,ブラインディングライツ|The Weeknd|up,night
bad guy|バッド・ガイ,バッドガイ|Billie Eilish|night
Get Lucky|ゲット・ラッキー,ゲットラッキー|Daft Punk|happy,summer
Bling-Bang-Bang-Born|ブリンバンバンボン,ブリンバンバン|Creepy Nuts|up,happy
のびしろ||Creepy Nuts|happy,up
オトノケ|おとのけ|Creepy Nuts|up
かつて天才だった俺たちへ|かつて天才だった俺たち|Creepy Nuts|sad,up
チーム友達|チームともだち,チーム友だち|千葉雄喜|happy,up
Kawasaki Drift|カワサキドリフト|BAD HOP|up
GILA GILA|ギラギラ|Awich|up,night
美人|びじん|ちゃんみな|up
Cho Wavy De Gomenne|超ウェイビーでごめんね,超WAVYでごめんね|JP THE WAVY|happy,up
タイムマシーンにのって|タイムマシンに乗って|PUNPEE|chill,happy
今夜はブギー・バック|今夜はブギーバック,ブギーバック|スチャダラパー|chill,night,love
B-BOYイズム|ビーボーイイズム|RHYMESTER|up
イッサイガッサイ|いっさいがっさい|KREVA|summer,sad
夜を使いはたして|夜を使い果たして|STUTS|night,chill
come again|カム・アゲイン,カムアゲイン|m-flo|happy,night
マルシェ|まるしぇ|KICK THE CAN CREW|happy,summer
夜に駆ける|よるにかける|YOASOBI|up
アイドル|あいどる|YOASOBI|up
うっせぇわ|うっせえわ|Ado|up
新時代|しんじだい|Ado|up,happy
KICK BACK|キックバック|米津玄師|up
Lemon|レモン|米津玄師|sad
白日|はくじつ|King Gnu|sad,night
怪獣の花唄|かいじゅうのはなうた|Vaundy|happy,up
何なんw|なんなん,何なん|藤井風|chill
死ぬのがいいわ||藤井風|night,love
Automatic|オートマチック|宇多田ヒカル|night,love
First Love|ファースト・ラヴ,ファーストラブ|宇多田ヒカル|sad,love
丸ノ内サディスティック|丸の内サディスティック,丸サ|椎名林檎|night
マリーゴールド||あいみょん|chill,summer
恋|こい|星野源|happy,love
ミックスナッツ||Official髭男dism|happy,up
ライラック||Mrs. GREEN APPLE|happy,up
Ditto|ディトー|NewJeans|chill,sad`;
const flat = (s) =>
  String(s || '')
    .normalize('NFKC')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96))
    .replace(/\((?:feat|with|prod|ft)[^)]*\)|\[[^\]]*\]| - (?:remaster|live|single|radio edit|bonus)[^-]*$/gi, '')
    .replace(/[\s・.,\-–—_'’!！?？&＆/／~〜「」『』()（）:：*＊"$]/g, '');
const artists = ARTISTS.split('\n').map((l) => {
    const [name, al] = l.split('|');
    return { name, al: al.split(',').filter(Boolean), f: [name, ...al.split(',')].map(flat).filter(Boolean) };
  }),
  songs = SONGS.split('\n').map((l) => {
    const [title, al, by, moods] = l.split('|');
    return { title, by, moods: moods.split(','), f: [title, ...al.split(',')].map(flat).filter(Boolean) };
  });
const artist = (s) => {
  const f = flat(s);
  return f.length < 2
    ? null
    : artists.find((a) => a.f.includes(f)) ||
        (f.length > 4 && artists.find((a) => a.f.some((x) => x.length > 3 && (f.startsWith(x) || f.endsWith(x))))) ||
        null;
};
const same = (x, by) => {
  const a = artist(x.by),
    b = artist(by);
  return !by || (a && b ? a === b : flat(by).includes(flat(x.by)) || flat(x.by).includes(flat(by)));
};
function song(title, by) {
  const f = flat(title);
  return f ? songs.find((x) => x.f.includes(f) && same(x, by)) || null : null;
}
const MOODS = [
  ['chill', /チル|落ち着|おちつ|ゆったり|まったり|リラックス|静か|しずか|やさし|優し|ゆる/],
  ['focus', /集中|勉強|作業|べんきょう|ローファイ|lo-?fi/i],
  ['up', /テンション|上がる|あがる|アゲ|激し|元気|気合|やる気|筋トレ|運動|盛り上が|ノリノリ|ハイ|アップテンポ/],
  ['happy', /楽し|明る|ハッピー|たのし/],
  ['sad', /悲し|切な|泣け|かなし|せつな|暗い|エモ|失恋/],
  ['night', /夜|深夜|よる/],
  ['love', /恋|ラブ|甘い|ロマン/],
  ['summer', /夏|海|ドライブ/],
  ['rain', /雨|あめ/],
];
const mood = (s) => MOODS.find(([, re]) => re.test(s))?.[0] || null;
let past = [];
function choose(l) {
  const f = l.filter((x) => !past.includes(x)),
    p = f.length ? f : l,
    x = p[Math.floor(Math.random() * p.length)];
  if (x) past = [x, ...past].slice(0, 12);
  return x || null;
}
// Her taste as it stands on her card: the names after 好き：, in the user's own words. Change the card and what she picks changes too.
let mine = [];
function taste(text) {
  const m = /好き[：:]([^。\n]+)/.exec(String(text || ''));
  mine = m
    ? m[1]
        .replace(/（[^）]*）|\([^)]*\)/g, '')
        .split(/[、,，/]/)
        .map((x) => x.trim())
        .filter((x) => x && x.length < 40)
        .map((x) => ({ name: x, a: artist(x) }))
    : [];
  return mine.map((x) => x.name);
}
const liked = (x) => mine.some((m) => (m.a ? m.a.name === x.by : flat(m.name) === flat(x.by)));
function favourite() {
  if (mine.length) {
    const l = songs.filter((x) => liked(x)),
      n = mine.filter((m) => !m.a || !songs.some((x) => x.by === m.a.name)),
      m = n[Math.floor(Math.random() * n.length)];
    if (m && Math.random() < n.length / (n.length + l.length * 0.6))
      return { title: m.a?.name || m.name, by: m.a?.name || m.name, artist: m.a?.name || m.name, fav: true };
    const s = choose(l);
    if (s) return s;
  }
  return choose(songs);
}
const byMood = (m) => {
  const l = songs.filter((x) => x.moods.includes(m)),
    a = l.filter(liked);
  return choose(a.length > 2 && Math.random() < 0.75 ? a : l);
};
module.exports = {
  taste,
  artist,
  song,
  mood,
  flat,
  songs,
  artists,
  favourite,
  forMood: byMood,
  byArtist: (a) => choose(songs.filter((x) => x.by === a.name)),
  any: () => choose(songs.filter((x) => artists.find((a) => a.name === x.by)?.love > 1)),
};
