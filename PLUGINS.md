# Kaiwa plugins

## Five-minute start

1. Open [the dice example](app/plugins/dice). Read both files. It rolls a twenty-sided die, so the usual six-sided roll still works.
2. Start Kaiwa. In **Settings → PC → Extra features (plugins)**, check the listed permissions. Choose **Trust and turn on**. Wait for **Running**. Leave PC controls enabled for orders.
3. Say or type **二十面振って**. Kaiwa answers directly, for example 「七が出たよ！」. Asking for the roll another way lets the AI choose the action.
4. To make your own, press **Open folder** in the same place and copy the dice folder in there as `lucky`. Plugins in that folder stay when Kaiwa is updated. Change the name, phrase and hint in `manifest.json`. Give it a unique phrase such as 「ラッキー番号教えて」. Change the number range in `index.cjs`. Close Kaiwa and open it again, then enable the new plugin.

**No programming needed:** give this page to an AI such as ChatGPT or Claude, say what you want, and put the two files it writes into a new folder there. Read them, or have them explained, before you turn the plugin on.

For a single personal command that launches a file, use the existing **Skills** scripts folder. The filename is the phrase and `(x)` captures a word. Plugins share the skills phrase normalizer and add persistent JavaScript, settings, events and AI actions. They don't install scripts into Skills.

## Before you trust a folder

**An enabled plugin is a program running as you.** It can read or change files, use the network, launch other programs and access personal data. Inspect its dependencies too. Treat AI arguments and outside content as untrusted data. Never evaluate them or pass them to a shell. Keep actions harmless even if the AI calls the wrong one. Undo requires explicit support from the plugin.

Kaiwa reads manifests and hashes the entry files at startup without importing plugin code into the server or page. New plugins default to off. Changes to the manifest or entry file require approval again on the next scan. Checks don't cover dependencies, other files, or changes made while running. Use **Turn off** before editing or removing a plugin. Restart after disk changes. Switches and settings live in `data/plugins.json` in plain text. Use password fields for private settings and keep the file out of shared folders.

Permissions control the Kaiwa interface only. The child process keeps a thrown exception, a stalled handler or a busy JavaScript loop away from Kaiwa's event loop. It has a 48 MiB V8 old-space target, ignored standard output and error, and a small environment. **There is no security sandbox.** CPU, total memory, native code, deliberately abusive IPC and programs the plugin starts are outside these protections. Killing the worker cannot reliably stop descendants. Only run trusted code.

## Example 1 · Twenty-sided die

[manifest.json](app/plugins/dice/manifest.json)

```json
{
  "name": "Twenty-sided die",
  "description": "Roll a d20 for a game.",
  "version": "1.0",
  "permissions": ["instant", "ai", "speak"],
  "orders": [
    { "action": "roll", "phrase": "二十面振って", "ai": "二十面ダイスを振る" }
  ]
}
```

[index.cjs](app/plugins/dice/index.cjs)

```js
module.exports = () => `${1 + Math.floor(Math.random() * 20)}が出たよ！`;
```

The folder name identifies the plugin. Each AI action adds one line to the system menu, here `する|plugin|dice.roll（二十面ダイスを振る）`. The AI outputs `する|plugin|dice.roll` without the explanation. The line including its initial newline costs 31 characters, about 20 tokens by Kaiwa's `mind.cjs` estimate. Disabled plugins and instant-only orders add zero. The menu is part of the reusable system prompt. It isn't repeated in user messages. Changing the menu can start a new AI line.

## Example 2 · Countdown

Open [the countdown manifest](app/plugins/countdown/manifest.json) and [handler](app/plugins/countdown/index.cjs). Enable **Countdown**, expand **Advanced settings**, choose a date, optionally check **Announce at noon**, and press **Save settings**. Ask 「楽しみまであと何日？」. The handler compares local calendar dates, so daylight saving time won't change the count. For an anniversary today it says 「いよいよ今日だね！」.

The handler uses the same settings for both events. A minute tick outside noon does nothing. At noon it can speak during a quiet gap in an active call. If Kaiwa is busy or offline, the announcement is skipped.

## Example 3 · Home Assistant

[Local setup, supported devices and safety limits](app/plugins/home/README.md). This example uses three optional features.

- A setting of type `password` starts empty and takes up to 2048 characters. The page receives a saved flag. Private fields are replaced together, kept when blank and removed by **Forget credentials**. They share the local plain-text settings file.
- With the `words` permission, export `handler.start(settings, memory, update)`. Call `update({ nouns, starts, endings, answers, details })` with arrays of literal strings. The host matches a noun plus a start or ending, or an exact answer for 30 seconds. It normalizes case, width, spacing, punctuation and polite endings. Matching text up to 100 characters arrives as an instant event with action `words` and the original `arg`. Validate the entire order in the worker. Optional details are public settings-page text. Settings changes restart this worker. A result may include a private, single-line `memory` string up to 8192 characters for the next startup.
- Return `{ say, undo }` with an integer handle for a reversible change. Keep the snapshot in the worker. On `{ type: 'undo', handle, settings }`, recheck the target and return `ok` only after success. Handles expire when the worker stops.

## Interface

Use one folder with a UTF-8 `manifest.json` (16 KiB maximum) and CommonJS `index.cjs` (256 KiB maximum). Folder, action and field names start with a lowercase ASCII letter and use up to 15 lowercase letters, digits, underscores or hyphens. Give the manifest a name (48 characters), description (180), version string (24) and permissions array. Keep strings on one line without pipes or control characters.

Export a function accepting one event. It may return a promise. Return a short casual Japanese string for speech, or nothing for silence. The worker stays alive between events. No microphone, conversation history or screen data is sent by this API.

| Permission | What Kaiwa provides |
| --- | --- |
| `instant` | An order's `phrase` (up to 40 characters) triggers `{ type: 'instant', action, settings }`. Matching uses the whole normalized phrase, without wildcards. Choose at least two meaningful characters and avoid built-in commands and skill names. |
| `ai` | An order's `ai` hint (up to 20 characters) advertises it to the AI. The handler gets `{ type: 'ai', action, arg, settings }`. An optional final pipe field supplies up to 100 characters of text, otherwise `arg` is empty. The normal AI order guard applies. |
| `minute` | `{ type: 'minute', settings }` about once per minute while the server runs, even without a call. Don't rely on precise timing. |
| `settings` | Declare fields in `settings` with `name`, English `label`, optional `type` and default `value`. Types are `text` (default, up to 100 characters), `date` (YYYY-MM-DD) or `checkbox` (boolean). Defaults are empty or false. Each event gets the latest saved values for that plugin only. |
| `speak` | Return one line of up to 100 characters. AI follow-ups wait for a gap and expire. Background speech may be skipped. Returned text goes directly to speech and cannot issue another order through this API. |

Up to six orders and six fields per plugin, four enabled plugins and eight AI actions total. Each order needs an `action` and at least one of `phrase` or `ai`. Duplicate normalized plugin phrases block activation. PC controls gate instant and AI orders. Turn off the plugin itself to stop background work.

Kaiwa allows three seconds to load, one second per event and checks idle workers every five seconds. Each worker handles one request at a time. Busy workers skip overlapping requests. A crash or timeout causes a restart. Three failures in one session switch the plugin off persistently. Fix the files, restart and enable it again.
