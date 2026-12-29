**English** · [日本語](README.ja.md)

![Kaiwa — A Japanese friend you can call](docs/images/kaiwa.png)

[![Download for Windows](docs/images/download.svg)](https://github.com/baker-jp/kaiwa/releases)

**Early alpha** · Windows only · Free app. Your AI provider may charge for use.

[Start](#start) · [Docs](docs/TECHNICAL.md) · [Roadmap](#next)

Talk into your mic and she answers out loud in Japanese. She remembers what you talked about last time.

<img src="docs/images/toss.gif" alt="Mao gets thrown across the desktop, bounces and gets back up" width="100%">

<table>
<tr><th width="50%">She hops onto your windows</th><th width="50%">Play chess with her</th></tr>
<tr>
<td><img src="docs/images/window.gif" alt="Mao flips onto a window and sits on it" width="100%"></td>
<td><img src="docs/images/chess.gif" alt="A game of chess with Mao" width="100%"></td>
</tr>
</table>

<sub>Demo on a drawn desktop. To see her sit and swing her arms like this, turn on **Move arms and legs automatically** in the look settings. Chess is an extra you can switch on in the settings.</sub>

<details>
<summary>See the full call window</summary>

![Mao answering a message in Japanese](docs/images/conversation.png)

</details>

## On a call

![Speak freely, hear her reply, then pick up next time.](docs/images/steps.svg)

- **Talk hands-free.** Jump in while she’s speaking.
- **Pick up where you left off.** She remembers stories and inside jokes.
- **Find the words.** See a more natural way to say something on screen.
- **Review Anki out loud.** Answer your cards by voice.
- **Show her what you mean.** Share your screen and ask about it.
- **Keep her nearby.** Use a small window or desktop mode and ask her to control Spotify or YouTube.

**Sample conversation** · Typed messages with scripted replies.

![A typed exchange with Mao](docs/images/sample.gif)

> “What were you up to?”
>
> “I spent two hours watching a parking lot in a town I’ve never been to. It was nice.”

<a id="start"></a>
## Start in three steps

1. Open [Releases](https://github.com/baker-jp/kaiwa/releases) and download `Kaiwa-Setup-0.10.6-alpha.exe` under **Assets**.
2. Run the installer. It’s unsigned, so Windows may warn you. If you’ve verified the source, choose **More info → Run anyway**.
3. Open Kaiwa. Choose your language and downloads, then set up your AI, microphone, voice and character.

**Let your AI set it up.** Open the Claude Code or Codex card on the first screen and give your assistant the [setup guide](SETUP-WITH-AI.md). You don’t need Node.js.

## What your PC needs

| Download | Size | Requirement |
| --- | ---: | --- |
| Hearing (required) | 288 MB | CPU |
| Better hearing (mixed-in English, your voice) | 297 MB | CPU |
| Voice | 1.7 GB | About 4 GB of video memory |
| Best ear (noisy rooms) | 1.2 GB | About 6 GB of video memory |
| Mao, the sample character | 9 MB | Accept Live2D’s terms |

Video memory figures are estimates. Combined use of Voice and Best ear hasn’t been measured. Tested on [one PC so far](docs/TECHNICAL.md#hardware). Setup on a PC without Claude Code hasn’t been tested yet.

## Make her your own

Shape her personality with characters you like and dislike. Pick from 10 starter voices or train your own from a few clips, bring your own Live2D model and choose a theme. Menus come in English and Japanese.

**Teach her new tricks.** Plugins let her do things of your own. Board games, dice, a countdown and Home Assistant are already in there to try.

1. Open **Settings → PC → Extra features (plugins)** and press **Open folder**.
2. Give [PLUGINS.md](PLUGINS.md) to ChatGPT, Claude or another AI and say what you want. Put the files it makes into a new folder there. You can also write them yourself.
3. Restart Kaiwa and turn the plugin on. Only use ones you trust: a plugin can do anything a normal program can.

## Call her from your phone (Android, experimental)

Open **Settings → PC → Call her from your phone** and scan the QR code to get the app and pair it. Your PC does the work, so it has to be on with Kaiwa running, and the phone has to be on the same Wi-Fi. Away from home you need a private connection such as Tailscale. This hasn’t been tested on a real phone from a fresh install yet. There is no iPhone app.

## Privacy

Speech recognition and voice synthesis run on your PC. Your chosen AI receives your words as text, relevant memories and any images you share. While PC control or activity comments are on, it can also receive window names and text.

**You decide if she can see your screen.** The setup asks you. If you choose “No, just talk”, no picture is ever sent to the AI, and spoken commands still work. You can change it under Settings → PC.

Memories and API keys stay in `%LOCALAPPDATA%\Kaiwa`. **Keys are stored in plain text.**

<a id="next"></a>
## Developer Mode

Developer Mode is off by default. In **Settings → AI & usage**, turn on **Enable Developer Mode** and choose **Open developer window** or press **Ctrl+Shift+D** with Kaiwa focused. You can follow a voice turn, inspect AI timing and errors, or try a sentence without executing its command.

The window holds up to 300 events in memory and clears them when closed. Sensitive text starts hidden every time. Enabling it can reveal conversation and screen context in new events. **Copy safe report** excludes that text. The AI test asks before sending a sample and may use credits.

## Roadmap and help

**Done**

- [x] **One-click installer,** no terminal and no Node.js needed
- [x] **Desktop mode:** she walks around, sits on your windows and can be thrown
- [x] **Plugins,** so anyone can add something she can do
- [x] **Chess** and other games
- [x] **Bigger jobs on the PC,** in several steps
- [x] **More sites and apps** than YouTube and Spotify
- [x] **Bring your memories** over from ChatGPT, Claude or SillyTavern
- [x] **More voices:** 10 to start with
- [x] **Train your own voice** from a few clips
- [x] **Android app** (experimental)

**Next, in no fixed order**

- [ ] **Minecraft** together
- [ ] **3D characters**, next to Live2D
- [ ] **Any language**, not only Japanese
- [ ] **Webcam support**
- [ ] **Easier plugins.** Add your own with one click. Today they go into a [folder](PLUGINS.md).
- [ ] **Phone app**, tested and finished
- [ ] **Better chess**
- [ ] **Tests on more PCs**
- [ ] **Mac and Linux**
- [ ] **No headphones needed:** she can tell her own voice from yours
- [ ] **Immersion logs** of what you watched, read and listened to
- [ ] **Social media:** go through X together and explain posts and slang
- [ ] **Cooking** together, step by step
- [ ] **Maybe a browser extension and an Anki add-on**

### Feed the swarm

Kaiwa is free. My Claude usage is very much not.

Buy me a coffee and I’ll turn it into more Claude usage, so I can swarm this thing harder and faster.

<a href="https://www.buymeacoffee.com/bakerjp"><img src="docs/images/coffee.png" alt="Feed the swarm: buy me a coffee" width="300"></a>

### Help

[Report a problem](https://github.com/baker-jp/kaiwa/issues) with your PC specs and steps to reproduce it. Leave out keys and private conversations. If your AI won’t connect, the reason is in `%LOCALAPPDATA%\Kaiwa\log.txt` (or in the terminal with `npm start`).

Kaiwa’s code is [MIT licensed](LICENSE.txt). Inspired by Riko (rayenfeng) and Project AIRI. [Credits and licences](NOTICE.md)

<sub>This content uses sample data owned and copyrighted by Live2D Inc. The sample data are utilized in accordance with terms and conditions set by Live2D Inc. This content itself is created at the author’s sole discretion.</sub>
