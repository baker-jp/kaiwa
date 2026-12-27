[English](README.md) · **日本語**

![Kaiwa｜日本語で、気軽に話せる友だち。](docs/images/kaiwa-ja.png)

[![Windows 版をダウンロード](docs/images/download-ja.svg)](https://github.com/baker-jp/kaiwa/releases)

**開発初期のアルファ版**　Windows 専用。アプリは無料です。選んだ AI によっては利用料がかかります。

[はじめ方](#start)　·　[技術資料（英語）](docs/TECHNICAL.md)　·　[今後の予定](#next)

マイクに向かって話すと、日本語で返事が返ってきます。前に話したことも覚えています。

![Mao との会話画面](docs/images/conversation-ja.png)

## どんなふうに話せる？

![話しかける → 声で返ってくる → 次の通話で続きから](docs/images/steps-ja.svg)

- **ハンズフリーでおしゃべり。** 相手が話している途中でも、気になったらその場で聞き返せます。
- **昨日の話の続きも。** 前に話したことや、ふたりだけの冗談を覚えています。
- **言葉に詰まったら。** もっと自然な言い回しを画面で確認できます。
- **声で復習。** Anki のカードに口頭で答えられます。
- **一緒に画面を見る。** 画面を共有すると、「これ、どう思う？」が通じます。
- **作業のお供に。** 小窓でもデスクトップでも。Spotify や YouTube の操作も頼めます。

**会話例（文字入力・デモ用の応答）**

![文字での会話例](docs/images/sample.gif)

<a id="start"></a>
## はじめ方

1. [リリース一覧](https://github.com/baker-jp/kaiwa/releases)の「Assets」から `Kaiwa-Setup-0.10.0-alpha.exe` をダウンロードします。
2. インストーラーを開きます。署名がないため、Windows の警告が出ることがあります。入手元を確認したうえで「詳細情報」→「実行」を選んでください。
3. 初回起動時に言語を選び、案内に沿って必要なデータをダウンロードし、AI・マイク・声・キャラクターを設定します。

**AI に設定を任せるなら**、最初の画面で Claude Code・Codex 向けのカードを開き、[設定ガイド](SETUP-WITH-AI.md)を読ませてください。Node.js のインストールは不要です。

## 必要な容量と動作環境

| ダウンロード項目 | 容量 | 動作条件 |
| --- | ---: | --- |
| 音声認識（必須） | 288 MB | CPU |
| 音声認識の強化 | 297 MB | CPU |
| 音声合成 | 1.7 GB | VRAM 約 4 GB |
| 最高精度の音声認識 | 1.2 GB | VRAM 約 6 GB |
| サンプルキャラクターの Mao | 9 MB | Live2D の利用条件への同意 |

VRAM は目安です。音声合成と最高精度の音声認識を併用した場合の必要量は未測定です。動作確認は今のところ 1 台のみです。[確認した環境](docs/TECHNICAL.md#hardware) Claude Code が入っていない PC での初回設定は、まだ試していません。

## 声も見た目もお好みで

好きなキャラや苦手なキャラをもとに性格を決められます。声は最初から 10 種類。自分の Live2D モデルも使えます。テーマやメニューの言語（日本語・英語）も変更できます。

## 会話データの扱い

音声認識と読み上げは PC 内で行います。選んだ AI には、発言のテキスト、話題に関連する記憶、共有した画像が送られます。パソコンの操作や、作業に気づいて話す機能を使う間は、ウィンドウの名前や文字も送られることがあります。

**画面を見せるかどうかは、自分で決められます。** 初回設定で聞かれます。「見ないで、話すだけ」を選ぶと、画像は一枚も AI に送られません。声での指示はそのまま使えます。あとから「設定 → パソコン」で変えられます。

記憶と API キーの保存先は `%LOCALAPPDATA%\Kaiwa` です。**キーは暗号化されず、平文で保存されます。**

<a id="next"></a>
## 今後の予定とサポート

これから取り組みたいこと（順番は未定）：

- **Minecraft** を一緒に遊ぶ
- **3D キャラクター**への対応（Live2D に加えて）
- **日本語以外の言語**でも会話
- **Web カメラ**への対応
- **プラグインをもっと簡単に。** 自作のものをワンクリックで追加。今は[フォルダー](PLUGINS.md)に入れる方式です。
- **スマホアプリ**の動作確認と仕上げ
- **チェス**の改善
- **動作確認する PC** を増やす

不具合は [Issues](https://github.com/baker-jp/kaiwa/issues) に、発生時の操作と PC の構成を添えてお知らせください。キーや会話の内容は伏せてください。

Kaiwa のコードは [MIT ライセンス](LICENSE.txt)です。Riko（rayenfeng）と Project AIRI から着想を得ました。[クレジットと利用条件](NOTICE.md)

<sub>This content uses sample data owned and copyrighted by Live2D Inc. The sample data are utilized in accordance with terms and conditions set by Live2D Inc. This content itself is created at the author’s sole discretion.</sub>
