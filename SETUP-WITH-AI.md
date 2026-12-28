# Setting up Kaiwa for somebody

You are an AI with a terminal, and the person at this computer wants Kaiwa set up. Kaiwa is a voice partner who speaks Japanese with them. The program is installed already. Work through the steps in order, explain things in plain words, and ask only what is asked for here. If the person does not say which language they want to talk in, use the one they write in.

## Rules

- **Never ask for a key or a password in the chat, and never read, print or pass one in a command.** The person types it into the app (Settings, AI and usage), or runs the `--key` command below in their own terminal window, where nothing is shown.
- The character "Mao" has terms of its own (Live2D). Show both links and let the person accept. Do not accept for them.
- Ask before you download or install anything, and say how big it is.
- Do not change files of the program to get around a problem. Say what went wrong.
- Say what you tested and what you could not test.

## The tool

Everything goes through one command. It is in the folder where Kaiwa is installed, usually:

```powershell
& "$env:LOCALAPPDATA\Programs\Kaiwa\kaiwa.cmd" help
```

If it is not there, look two folders above this file. Every answer is JSON with `ok`, and with `error` when something went wrong. The command opens Kaiwa by itself when it is closed. Below it is written as `kaiwa`.

Before each step run `kaiwa say "…"` with a few words about what you are doing, in the person's language. The app shows them, so the person can follow.

## 1. Look

`kaiwa status` shows the graphics card (`pc.card`, in GB), free space (`free`, in bytes), what is downloaded (`parts`), the AI in use (`ai`), voices and looks. Tell the person in one or two sentences what you found.

## 2. Ask these together

1. **Menus** in English or Japanese? (She speaks Japanese either way.)
2. **How good is their Japanese?** `level` is `easy`, `normal` or `native`. Should she repeat their sentences in better Japanese? `recast` is `off`, `standard` or `kansai`.
3. **Which AI should she think with?** Offer only what fits:
   - They pay for Claude (Pro, Max): `claude`. No key, no extra cost, it uses the normal limits of the plan.
   - They have a ChatGPT plan: `chatgpt`. No key, it uses their plan allowance. They sign in themselves in the app.
   - They have a key: `openrouter`, `anthropic`, `openai`, `gemini`, `groq`, `deepseek`. A Gemini subscription is not a key, and neither is a ChatGPT plan; use through a key is paid separately.
   - Free and private: a model on this computer with Ollama or LM Studio. Say honestly that she becomes noticeably simpler, and that with less than about 12 GB on the graphics card the model and her voice will not fit next to each other.
4. **What may be downloaded?** `ears` (288 MB) is needed. `voice` (1.7 GB) needs a graphics card with 4 GB. `more` (297 MB) helps with mumbled sentences and mixed-in English. `deep` (1.2 GB) is the best hearing; suggest it from 8 GB on. `mao` (9 MB) is how she looks; show the two links in `parts` first.
5. **May she look at the screen?** `sight` is `true` or `false`, and `false` until they say yes. With `true` she can take a picture of the window in front when they say "look at this", while they share the screen, or during a PC task, and it goes to the AI they chose. With `false` no picture is ever sent, and spoken commands still work. With PC control or "Notices what you are doing" on, window names and text can still go to the AI as words.
6. **Who do they want to talk to?** Keep the character that is there, or have you make one. For a new one, ask for two or three characters from anime, shows or games they like and one or two they can't stand, each with a short reason.

## 3. Download

```text
kaiwa set ui=en level=normal recast=standard sight=false
kaiwa get ears more voice
kaiwa get mao --live2d-accepted
kaiwa wait
```

Downloads go on in the background and pick up where they stopped. Go on with step 4 meanwhile. `kaiwa wait` returns after nine minutes at the latest; run it again if `still` is set.

If the card is too small for `voice`: AivisSpeech (https://aivis-project.com/, free) is the other voice engine for weaker PCs. The person installs it and opens it once, then Kaiwa finds it.

## 4. Connect the AI

- Claude: `kaiwa test`. If Claude Code is missing, `kaiwa claude install`. If nobody is signed in, `kaiwa claude login`. Both open a window on the screen that the person finishes. Then `kaiwa test` again.
- ChatGPT plan: ask the person to open the AI settings in the app, choose ChatGPT (your plan) and press Continue with ChatGPT. Then `kaiwa test`.
- With a key: ask the person to run `kaiwa ai openrouter --model MODEL --small SMALLMODEL --key` in their own terminal, or to enter it in the app.
- On this computer: `kaiwa ai ollama --model MODEL`. For Ollama set the environment variable `OLLAMA_CONTEXT_LENGTH` to `16384` first and restart it, or she forgets who she is.

The talking model has to begin within about a second, so do not choose one that thinks for a long time first. The small model does the helper jobs and should be cheap. Pictures and the screen need a model that accepts images.

## 5. The character

To make one, write a file like this. `from` is the work they are from, `why` is in the person's own words:

```json
{"like":[{"name":"…","from":"…","why":"…"}],"dislike":[{"name":"…","from":"…","why":"…"}],"yes":"people who …","no":"people who …","basics":{"name":"","sex":"any"}}
```

`kaiwa character brief picks.json` prints the whole writing task. Do it yourself, carefully, exactly in the format it asks for. Save your answer as UTF-8 and run `kaiwa character use answer.txt`. When something is missing, the answer says what. Tell the person who it became in two sentences, and change it if they want.

## 6. Voice and look

`kaiwa status` lists `voices` with their `id`. `kaiwa set voice=ID`, then `kaiwa hear` lets her say one sentence. Try two or three with the person. Colours: `kaiwa set theme=nord` (also `dark`, `light`, `dracula`, `serika_dark`, `catppuccin`, `gruvbox_dark` and the other Monkeytype names).

## 7. Hand over

`kaiwa done`, then `kaiwa open`. Tell them:

- Press the call button, allow the microphone, and just talk. Headphones are better at first.
- Settings are the sliders at the top right. Everything you set can be changed there.
- What you downloaded, what it costs with their choice, and what is still open.
