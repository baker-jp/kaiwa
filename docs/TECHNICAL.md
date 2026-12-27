[English](../README.md) · [日本語](../README.ja.md)

# Kaiwa technical guide

## Choose an AI

Claude Code with your own Claude plan is the tested path. Only Claude Code has been thoroughly tested.

- **ChatGPT plan:** choose **ChatGPT (your plan)** in the settings, press **Continue with ChatGPT** and allow plan usage in your browser. Everything she thinks with then counts toward your plan or credits, which you can limit under [Manage usage](https://chatgpt.com/settings/usage). At the limit nothing more is sent until you press **Use it again**. Web search depends on the model and account. Tested only with a simulated service.
- **API key:** Anthropic, OpenAI, Gemini, OpenRouter, Groq or DeepSeek.
- **Local model:** Ollama or LM Studio.

For guided configuration after installation, see [Setup with AI](../SETUP-WITH-AI.md). Enter credentials directly in the app. Never paste them into an assistant chat.

## Hardware

The only test machine so far had a Ryzen 7 5700X, 16 GB RAM and a Radeon RX 5700 with 8 GB VRAM. This is a reference configuration, not a minimum specification.

| Download | Components | Size | Compute or terms |
| --- | --- | ---: | --- |
| Hearing (required) | Kanaria | 288 MB | CPU |
| Better hearing | ReazonSpeech k2, NVIDIA Parakeet 110M for English, 3D-Speaker CAM++ | 297 MB | CPU |
| Voice | Irodori-TTS v5 | 1.7 GB | ~4 GB VRAM |
| Best ear | Cohere Transcribe 2.0 | 1.2 GB | ~6 GB VRAM |
| Mao | Live2D sample | 9 MB | Accept Live2D’s terms |

If Irodori needs more video memory than you have, try AivisSpeech for speech synthesis. The listed VRAM figures are per component. These are rough estimates. Combined VRAM use for Voice and Best ear has not been measured.

## Cost estimates

These are **rough historical estimates** from December 2026 measurements and simulated usage in the older build. They are not current price quotes or benchmarks for this alpha. Model choice, conversation length and shared images affect usage.

| Scenario at API rates | Claude Sonnet 5.6 | Claude Haiku 5.5 |
| --- | ---: | ---: |
| 8 hours of intermittent conversation | ~$1.75 | ~$0.17 |
| 40 screen images | ~$0.17 extra | Lower, amount unknown |
| 8 hours with frequent screen sharing | ~$3–9 | Lower, amount unknown |

Claude Code on a Claude plan counts toward plan limits. The older Pro estimate was about 2% of a five-hour allowance for five hours of conversation and about 1% of a weekly allowance at eight hours per day. Those estimates could be off by several times. Check actual account usage before budgeting.

Local speech recognition and voice synthesis incur no AI API fees. Shared screen images can substantially increase API costs.

## Data and controls

Recognition and synthesis run locally. The selected AI receives transcripts, matching memories and shared images. With pictures switched off, `sight.cjs` removes every image before a request leaves the program. Memories and **plain-text keys** live in `%LOCALAPPDATA%\Kaiwa`. The ChatGPT sign-in is in `chatgpt.session` there, encrypted for your Windows account. Keep that directory out of bug reports.

Kaiwa is built not to press Enter, delete, send or buy for you. Plugins start disabled. Chess is one example. See [plugins](../PLUGINS.md), [games](../GAMES.md) and [third-party licences](../NOTICE.md).

## Developer notes

You need Windows and Node.js 22 or newer.

```sh
cd app
npm install
npm run page     # builds the pages from *.src.js
npm start        # then open the address it prints in Chrome or Edge
npm run window   # the same in its own window
npm run installer
node ../test/chatgpt.cjs   # the ChatGPT plan with a pretend OpenAI
```

Run from source, settings, memories and downloads stay in `app/` (`data/`, `models/`, `avatars/`). In `app/`, `server.cjs` runs the call, `app.src.js` is the page, `setup/` and `public/setup/` are the first start, `phone/` is the phone line and its Android app (experimental).
