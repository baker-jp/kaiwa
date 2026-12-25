'use strict';
// A browser to test the page in, always without sound. Set KAIWA_BROWSER to use another one.
const fs = require('fs'),
  L = process.env.LOCALAPPDATA || '';
const at = [
  process.env.KAIWA_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  L + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((f) => f && fs.existsSync(f));
// The browser's own voice ignores --mute-audio, so tests replace it with one that only waits.
const QUIET = `(() => { const v = [{ name: 'Test voice', lang: 'ja-JP' }]; window.__spoken = []; Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => v, cancel() {}, speak(u) { window.__spoken.push(u.text); setTimeout(() => { u.onstart?.(); setTimeout(() => u.onend?.(), 150); }, 20); }, addEventListener() {} } }); window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } }; })()`;
module.exports = { at, QUIET };
