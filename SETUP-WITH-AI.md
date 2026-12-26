# Setting up Kaiwa for someone

You are an AI helper with a terminal, and the person wants Kaiwa running on their computer. Work through the steps in order. Explain things in plain words and ask only what is asked for below.

## Rules

- **Never ask for an API key in the chat, and never read, print or pass one in a command.** The person pastes it into the app's settings, or types it at the hidden prompt of `npm run connect` in their own terminal. Do not open `data/keys.json` or `.env`.
- Ask before installing any program (Node.js, AivisSpeech, Ollama) and before large downloads. Say how big they are.
- The Live2D character has terms of its own. Show both links that setup prints and let the person accept. Do not accept for them.
- Do not change the code to get around a problem. Report the error.
- Say what you tested and what you could not.

## 1. Get the project

If `package.json` here has the name `kaiwa`, you are in the right folder. Otherwise look for a `kaiwa` folder the person already has, or clone it: `git clone https://github.com/baker-jp/kaiwa.git`. If Git is missing, offer to install it, or download the ZIP from that page. Do not put it inside another repository.

## 2. Check the basics

`node -v` must show 20 or newer. If Node.js is missing, offer the LTS version from nodejs.org or the system's package manager. Then:

```text
npm install
npm run check -- --json
```

This lists the system, memory, graphics card, running local AI servers, Claude Code, voice engines and what is still missing. It suggests a local model in `localModel`.

## 3. Ask what they want

Tell them in one or two sentences what you found, then ask these together:

1. **Which AI should she think with?** Offer only what fits:
   - `claudeCode` is true: recommend `claude`. It needs no key and uses their plan's normal limits.
   - They have a ChatGPT plan: `chatgpt`. It needs no key and uses their plan allowance. They sign in themselves, in the settings of the app.
   - They have a key or an account with credit: `openrouter`, `anthropic`, `openai`, `gemini` or `groq`. A Gemini subscription is not an API key, and neither is a ChatGPT plan; API use is paid separately.
   - They want it free and private: a local model, if `localModel.model` is not null. With less than 24 GB of graphics memory, say honestly that she will be noticeably simpler.
   - They only want to try it: `groq` has a free plan, limited to about three replies a minute.
2. **Which voice?** Recommend AivisSpeech (free, about the best for Japanese). VOICEVOX also works. The browser voice needs nothing.
3. **Speech recognition on this computer?** Recommend yes: free, private, about 290 MB. Choose an online service only for a slow computer.
4. **May the character be downloaded?** Show the terms.
5. **Windows: may she control small things on the PC** (apps, volume, music, buttons they name)? It is on at first and can be switched off in the settings under パソコンの操作.

## 4. Install

```text
npm run setup -- --yes
```

`--yes` also accepts the Live2D terms, so use it only after they have. Leave out what they declined: `--no-character`, `--no-speech`, `--no-english`. It is safe to run again.

**AivisSpeech:** get it from https://aivis-project.com/. The person should open it once, so that it can finish its own setup, and pick a voice there.

**Local model:** install Ollama, set the environment variable `OLLAMA_CONTEXT_LENGTH` to `16384`, restart Ollama and run `ollama pull <model>`. Without this setting it silently forgets her instructions. The voice engine and speech recognition need memory too, so choose a model that leaves about 2 GB of graphics memory free. If the suggested model is no longer listed on ollama.com/library, choose a current one of similar size that is good at Japanese.

**PC control (Windows):** setup builds `src/hands.exe` and `src/reach.exe` from the source in this repository with the C# compiler that is part of Windows. If either could not be built, talking still works; say which part is missing.

## 5. Connect

```text
npm run connect -- brain claude
npm run connect -- brain chatgpt
npm run connect -- brain ollama --model gemma4
npm run connect -- brain openrouter
npm run connect -- ears none
npm run connect -- voice auto
```

`npm run connect` alone lists every choice. `--model` and `--small` set the talking model and the small helper. When a key is needed, ask the person to run that command in their own terminal or to use the settings page.

What we learned about models:

- Real-time talk needs a model that starts within about a second. Do not choose one that thinks for a long time first. Kaiwa turns thinking off or down where the service allows it.
- The talking model decides how clever she feels. Spend there, and keep the helper small and cheap.
- Screen sharing and photos need a model that accepts images.

## 6. Test

```text
npm run check -- --test
npm test
```

The first sends one made-up sentence through the real AI, voice and speech recognition, and costs next to nothing. Read the reply yourself: is it natural Japanese that fits the sentence? If the first words take more than 2.5 seconds, suggest a faster model. `npm test` checks the program without using any service.

| Message | Cause |
| --- | --- |
| the API key or sign-in was refused | Wrong key, or Claude Code is not signed in: run `claude` once |
| the usage limit is reached, or there is no credit | Free plan limit, or the account needs credit |
| the service does not accept this model name | See the model list in the settings, or on the service's site |
| no answer from the service | The local server is not running, or its address is wrong |
| nothing to recognise speech with | `npm run setup` |
| the voice engine did not start | Open AivisSpeech once by hand |

## 7. Hand over

Run `npm start`, or start `start.vbs` on Windows. Then tell them:

- Press 電話する, allow the microphone, wear headphones, and just talk.
- The settings are the sliders icon at the top right. The README has a table of them in English.
- What you installed and where, what it costs with their choice (see "What it uses" in the README), and what is still open.
