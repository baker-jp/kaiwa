<div align="center">

# Kaiwa

**A Japanese friend you can call from your computer.**

Press one button and talk, hands-free. She answers out loud, remembers what you told her last week, and you can interrupt her at any time.

![License: MIT](https://img.shields.io/badge/license-MIT-f7a8cb) ![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-8fb8f0) ![Windows, all features](https://img.shields.io/badge/Windows-all%20features-b9a7f0)

[**Set it up**](#set-it-up) · [**What you can say**](CHEATSHEET.md) · [**Make it yours**](#make-it-yours) · [**To-do**](#to-do)

> **This is an early alpha.** It works, but it has only been used on one PC so far. Expect bugs and changes. If something breaks, please open an issue.

![Talking with the sample character in front of an evening city](docs/images/mao-talk.jpg)

</div>

It is made for speaking practice. She is not a teacher who stops you at every mistake. She keeps the conversation going, and when you say something unnaturally, the natural way to say it appears on the screen.

You choose the AI: Claude, ChatGPT models, Gemini, anything on OpenRouter, or a model on your own computer. Speech recognition runs on your computer, for free.

## What it can do

- **Talk in real time.** It hears when you have finished, waits while you think (「えっと…」), and stops when you cut in.
- **Help without lecturing.** More natural wording on screen, English when you ask for it, and a hint when you are stuck for a word.
- **Remember.** Facts, earlier talks and running jokes come back when they fit. You can read and delete everything in the settings.
- **Review Anki with you.** Flip and grade cards by voice, ask about a word, hear the audio again. Needs the AnkiConnect add-on.
- **Look at your screen.** Share a tab or window and ask what a word means, or watch a video together.
- **Do small jobs on Windows.** Open programs and files, change the volume, scroll, press a button you name, take notes, type what you dictate, set timers and alarms, keep a shopping list, check the weather. Buttons that delete, send or buy are blocked, and it never presses Enter for you.
- **Play your music.** Ask for a song, an artist, a playlist or a mood in the Spotify app, queue the next one, and talk about what is on. It works with a free account.
- **Find the video.** 「左上の動画開いて」 or part of a title opens a video on the YouTube page in front of you.
- **Change mode.** Focus, study, watching, chatting or sleep: each changes how much she talks.
- **Play.** Shiritori, riddles, rock paper scissors, and single-player GeoGuessr.
- **Stay in a small window** while you do something else.

**[The cheat sheet](CHEATSHEET.md)** lists every command you can say. It is also in the app: settings, then 「できることの一覧」.

| Her character card | The technical settings |
| --- | --- |
| ![The character card in the settings](docs/images/mao-personality.jpg) | ![Settings: connect an AI, speech recognition and a voice](docs/images/mao-settings.jpg) |

### Bring your own character

![An empty place on the screen: your character here](docs/images/your-character.jpg)

The woman in the pictures is only the sample that setup downloads. **Put any Live2D VTuber model you like in her place:** drop its zip into the settings.

<details>
<summary><b>See the whole cheat sheet as a picture</b></summary>

[![The whole cheat sheet](docs/images/commands.jpg)](CHEATSHEET.md)

</details>

## Set it up

You need [Node.js 20 or newer](https://nodejs.org/), a microphone, headphones, and Chrome, Edge or another Chromium browser. Windows has every feature. On macOS and Linux it should run without the PC control, but that is untested.

**If you have Claude Code, Codex or a similar AI helper,** open it in any folder and paste this:

```text
Set up Kaiwa for me from https://github.com/baker-jp/kaiwa
If this folder is not that repository, clone it first. Then read SETUP-WITH-AI.md in it and follow it.
```

It checks your graphics card, asks which AI and voice you want, installs everything and tests it. [SETUP-WITH-AI.md](SETUP-WITH-AI.md) is written so that you never have to put a key in the chat.

**By hand:**

1. Download the repository with `git clone https://github.com/baker-jp/kaiwa.git`, or with Code → Download ZIP, and open a terminal in its folder.
2. Install it. Setup asks before each download, about 420 MB in all.

   ```text
   npm install
   npm run setup
   ```

3. See what suits your computer:

   ```text
   npm run check
   ```

4. Start it. The settings open by themselves the first time. Choose an AI and follow the sign-in or API key instructions for that service.

   ```text
   npm start
   ```

5. Press 電話する, allow the microphone and say something.

On Windows you can start it later by double-clicking `start.vbs`. Kaiwa opens in your default browser. Set `KAIWA_BROWSER` to a Chromium executable if you prefer a dedicated app window. To check every part with one made-up sentence, run `npm run check -- --test`.

## What to connect

### AI

| Choice | What you need | Notes |
| --- | --- | --- |
| Claude Code | Claude Code installed and signed in | Listed once it is installed. Uses the normal limits of your Claude plan. This is what the app was built and tested with. |
| ChatGPT plan | An eligible ChatGPT account and permission to share plan usage | Uses your plan allowance or credits. No API key required. |
| Anthropic API | API key | The same models, paid per use. |
| OpenRouter | API key | One key for almost every model. |
| OpenAI, Google Gemini | API key | For Gemini, choose a model from the list. |
| Groq | API key, free plan available | Very fast. The free plan allows only about three replies a minute, so it is good for trying it out. |
| Ollama | [Ollama](https://ollama.com/) and a model | Free and private. See below. |
| Another server | Its address | LM Studio, llama.cpp, vLLM and others that speak the OpenAI format. |

There are two models: one talks, and a small one writes corrections and keeps the memory. **How clever and funny she is depends mostly on the model that talks.** With Claude Sonnet 5.6 she handled 74 of 76 difficult moments in our own test (sarcasm, puns, trick questions, things said much earlier). In a much shorter try, gpt-oss-120b on Groq followed the conversation well but was plainer company. The other services were tested only with a simulated server.

**Use your ChatGPT plan**

In the sliders menu, choose **アプリの設定 → つなぐもの → Subscription → ChatGPT plan**. Click **Continue with ChatGPT** and approve plan usage in your browser. You can also select this provider before opening Kaiwa with `npm run connect -- brain chatgpt`. Once signed in, choose conversation and helper models from the list available to your account.

Use **API key** for separately billed providers or **Server** for Ollama and other compatible servers. Browsing these sections leaves your active provider unchanged.

Conversation, corrections, translations and memory requests count toward your plan or credits. [Manage usage](https://chatgpt.com/settings/usage) to set limits. Kaiwa pauses plan requests at a usage limit. After access is available again, choose **もう一度試す / Retry**. Switching to the separately billed OpenAI API requires selecting it explicitly.

Kaiwa saves a local session for each registration, protected with Windows DPAPI on Windows and owner-only file permissions on Unix. **Sign out** clears that account’s tokens and attempts to revoke the session. You can also disconnect Kaiwa in ChatGPT settings. Keep the local data folder private.

Looking things up on the web works with Claude Code, Anthropic and OpenRouter. Seeing your screen and photos needs a model that accepts images.

**On your own graphics card**

| Graphics memory | Try | Expect |
| --- | --- | --- |
| under 8 GB | an online AI | |
| 8 GB | `gemma4:e2b` | Only for a first try |
| 10 to 23 GB | `gemma4` | Usable, clearly simpler |
| 24 GB or more | `qwen3.8:27b` | The best of these |

These are estimates from the download sizes, not tests. Ollama forgets the start of long texts unless you give it room: set `OLLAMA_CONTEXT_LENGTH` to `16384` before you start it.

### Voice

**[AivisSpeech](https://aivis-project.com/) is the one to get.** It is free, runs on your computer and sounds the most natural in Japanese. Install it, add a voice you like in it, and Kaiwa finds it. If the voice has several styles, her tone follows her mood. Check the terms of each voice.

[VOICEVOX](https://voicevox.hiroshiba.jp/) works the same way. It is worth a try if you want every bit of speed: in our test its quickest voices (春日部つむぎ, 冥鳴ひまり) made a phrase in about 0.49 seconds, against 0.54 for AivisSpeech, though others were slower and it sounds less natural. OpenAI or a compatible server works too. With none of these, the browser's own Japanese voice is used.

### Speech recognition

The default is free, private, and usually takes well under a second. You can add Groq or OpenAI for the moments when it is unsure, or use only them if your computer is slow.

## What it uses

These are rough figures from our own measurements and simulated days in December 2026. **They are not exact,** and your numbers will differ with how much you talk and which model you use.

| At API prices | Claude Sonnet 5.6 | Claude Haiku 5.5 |
| --- | --- | --- |
| 8 hours of talking on and off | about $1.75 | about $0.17 |
| 40 looks at your screen | about $0.17 extra | less |
| 8 hours with a lot of screen sharing | about $3 to $9 | less |

**With a Claude plan** you do not pay these amounts; it counts toward your limits. On a Pro plan we estimated about 2% of the 5-hour limit for five hours of talking, and about 1% of the weekly limit for eight hours a day. Anthropic does not publish what the limits are worth, so this could be off by several times. The settings show your real percentages.

- **Costs almost nothing:** corrections and translations.
- **Costs nothing:** speech recognition and voice on your computer, the character, timers, Anki commands and other direct commands.
- **Costs the most:** pictures of your screen. They are sent only when one of you speaks.

On our test computer (Ryzen 7 5700X, 16 GB of memory) an answer began about 1.5 seconds after the end of a sentence with Claude Sonnet 5.6 and AivisSpeech. Most of that is the AI thinking of its first words and the voice being made, so your model, voice and computer decide the rest.

**To make it faster:** try すぐの相づち in the settings, which adds a small 「うん」 or 「んー」 after some of your sentences while the answer is on its way. With AivisSpeech you can also move the voice to your graphics card under 声を作る場所. It saved about 0.1 seconds on our AMD RX 5700.

## Make it yours

- **Personality:** she starts as ハル, an easygoing Japanese friend. The character card in the settings has her name, life, likes, music taste, way of talking and your relationship. Rewrite all of it if you like. Sliders set how much she jokes and teases.
- **Your own character:** drop the zip of any Live2D model (Cubism 3 or newer) into the settings. To adjust how a model is shown, put a `kaiwa.json` next to its `.model3.json`: `view` is the size and position, `fixed` holds parameters at a value, and `looks` names an expression for each mood.
- **Things to wear or hold:** in the settings, under 小物, add a picture with a transparent background (PNG or WebP): a hat, glasses, a cup. Drag it to its place on her, and set the size and angle. It sticks to that part of her and moves along. Then you can ask: 「帽子つけて」, 「コーヒーしまって」, 「全部外して」.
- **Clothes:** a Live2D model is painted on one or more flat pictures. The settings link to them under 服. Save them, paint over the clothes, leave the transparent parts as they are, and add your version with the same file names. Then say 「サンタの服に着替えて」, and 「いつもの服に着替えて」 to go back. This changes colours and patterns, not the shape. Check that the model's terms allow changes; some do not.
- **Backgrounds:** add as many pictures as you like in the settings, or put them into `scenes/`. The file name is the name you say: 「背景を海にして」. `海-day.jpg`, `海-evening.jpg` and `海-night.jpg` become one place that follows the clock.

Everything you add stays on your computer, in folders that git ignores: `wardrobe/`, `avatars/` and `scenes/`. One thing can have several names: `猫耳、ねこみみ.png`.

### The settings in English

| Japanese | English |
| --- | --- |
| First tab (her name) | Everything about the character |
| アプリの設定 | Second tab: the technical settings |
| つなぐもの | Connections: AI, speech recognition, voice |
| どんな子か | Character card |
| 音楽の好み | Music taste: the names after 好き： are what she picks |
| モード | Mode: normal, focus, study, watching, chatting, sleep |
| スピーカーとマイク | Speakers and microphone |
| ノリ: ジョーク, からかい・皮肉, 下ネタ | Humour: jokes, teasing, dirty jokes |
| 話す速さ | Speaking speed |
| 難しさ: やさしい, ふつう, 手加減なし | Difficulty: easy, normal, native |
| 言い直し: 関西弁, 標準語, なし | More natural wording: Kansai dialect, standard, off |
| 待つ長さ | How long she waits before answering |
| 声を作る場所: プロセッサ, グラフィックボード | Where AivisSpeech makes the voice: processor, graphics card |
| すぐの相づち: する, しない | Small quick reactions while the answer is on its way: on, off |
| 英語の訳: 頼んだ時だけ, いつも | English translation: when asked, always |
| 言葉に詰まった時 | When you are stuck: help or just wait |
| 背景: 壁紙を追加 | Background: add pictures |
| 小物: 直す, 捨てる | Things to wear or hold: adjust, delete |
| 大きさ, 角度, 後ろに置く, できた | Size, angle, put behind her, done |
| 服, いつもの服 | Clothes, her usual clothes |
| 覚えていること, 忘れる | What she remembers, forget |

## Privacy

- Your sound stays on your computer, unless you choose an online speech service.
- The AI service gets what you say, what she remembers that fits, and the pictures you share. While you review, that includes the Anki card you ask about.
- She can notice which program you are using. This is **off** at first. When it is on, window titles go to the AI service, except those of mail, chat and private windows.
- With PC control on, she reads the text and buttons of the window in front only when your request needs it. Windows and fields that look like passwords are skipped. Turn it off under パソコンの操作.
- Keys, memories and talks are in the `data` folder, which git ignores. Keys are stored as plain text and are never sent to the page. Delete the folder to erase everything.
- The app answers only to your own computer.

### Optional extras

- **Spotify:** install the desktop app and sign in. Song search was built and tested with the app in Japanese; other languages may miss some buttons.
- **[yt-dlp](https://github.com/yt-dlp/yt-dlp):** if it is on your PATH, she can read the subtitles of the YouTube video you are watching.

## If something is wrong

| Problem | Try |
| --- | --- |
| She does not hear you | Allow the microphone for the page and choose the right one in your system settings |
| She answers herself | Wear headphones |
| Short words such as 次 are missed | Say a little more: 次のカード |
| Answers are slow | `npm run check -- --test` shows which part is slow. Use a faster model |
| "AI usage limit reached" | Wait, or choose another service |
| No character on screen | Run `npm run setup` again |

## To-do

Ideas for later. None of these work yet.

**Easier to get**

- [ ] **One-click installer:** no terminal, no Node.js to install first.
- [ ] **Phone version.**
- [ ] **Full Mac and Linux support.**

**Smarter**

- [ ] **Bigger jobs on the PC:** she works through a task in several steps and asks for your OK in the chat before anything risky.
- [ ] **More sites and apps:** the same kind of control she has over YouTube and Spotify, in many more places.
- [ ] **Plugins,** so anyone can add something she can do.
- [ ] **Maybe a Chrome extension:** read the page directly instead of through Windows. She would know exactly what is on it, on any site and in any language, and miss fewer clicks.
- [ ] **Anki add-on (optional):** tell her the moment a card appears, flips or gets a grade, so she reacts sooner and knows more about your reviews than AnkiConnect shows.
- [ ] **Bring your memories** over from other AI apps.

**For learning**

- [ ] **Immersion logs:** she keeps track of what you watched, read and listened to, and writes the log for you.
- [ ] **Social media:** go through X with you, explain posts, slang and memes, and talk about them.
- [ ] **Cooking:** find a recipe, open it, and go through it with you step by step.

**Games**

- [ ] **Minecraft support:** she joins your world and plays with you, all in Japanese.
- [ ] **Chess** and other games.

**Looks and sound**

- [ ] **3D characters (VRM).**
- [ ] **Desktop pet:** she sits on your desktop with nothing behind her.
- [ ] **No headphones needed:** she can tell her own voice from yours.
- [ ] **More voices** to choose from.

## For developers

`npm test` runs everything that needs no key. `src/` is the server, `web/` the page and `public/` what the browser loads. After a change in `web/`, run `npm run build`. The scripts in `test/ai/` have a real conversation with Claude Code and use some of your plan.

## Inspiration

The idea came from [Riko](https://github.com/rayenfeng/riko_project) by rayenfeng, a voice companion in English. Go check it out.

[Project AIRI](https://github.com/moeru-ai/airi) is an inspiration too, especially for the ideas on the to-do list. Really cool project.

## Licences

The code is under the [MIT licence](LICENSE). These parts are not in the repository and are downloaded by `npm run setup`:

- **Mao (虹色まお)** and **Live2D Cubism Core**, © Live2D Inc., under the [Free Material License](https://www.live2d.com/eula/live2d-free-material-license-agreement_en.html), the [sample data terms](https://www.live2d.com/eula/live2d-sample-model-terms_en.html) and the [Proprietary Software License](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html). Businesses may need their own licence.
- **Kanaria** by Parakeet Inc., Apache 2.0. **Parakeet TDT-CTC 110M** by NVIDIA, CC BY 4.0. **Silero VAD**, MIT.

This content uses sample data owned and copyrighted by Live2D Inc. The sample data are utilized in accordance with terms and conditions set by Live2D Inc. This content itself is created at the author's sole discretion.
