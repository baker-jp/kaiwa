'use strict';
// Choose a service from the terminal. The settings page does the same.
//   npm run connect -- brain openrouter                         asks for the key, which is not shown while you paste it
//   npm run connect -- brain ollama --model gemma4
//   npm run connect -- ears groq
//   npm run connect -- voice auto
const { ask } = require('./common.cjs'),
  S = require('../src/services.cjs');
const [group, id, ...rest] = process.argv.slice(2);
(async () => {
  const all = S.view();
  if (!all[group] || !all[group].list.some(([x]) => x === id)) {
    console.log('Use: npm run connect -- <part> <service> [--model name] [--small name] [--url address] [--voice name] [--only true]\n');
    for (const [g, s] of Object.entries(all)) console.log(`${g}:\n${s.list.map(([x, name]) => `  ${x.padEnd(12)}${name}`).join('\n')}`);
    process.exit(1);
  }
  const v = { id };
  for (let i = 0; i < rest.length; i += 2) {
    const k = rest[i].replace(/^--/, '');
    if (k === 'key') {
      console.log('Do not put a key in the command: it would stay in the history of your terminal. You are asked for it.');
      process.exit(1);
    }
    if (!['model', 'small', 'url', 'voice', 'only'].includes(k)) {
      console.log('Unknown option ' + rest[i]);
      process.exit(1);
    }
    v[k] = k === 'only' ? rest[i + 1] === 'true' : rest[i + 1] || '';
  }
  S.set(group, v);
  const s = S.view()[group];
  if (!s.keyless && !s.hasKey) {
    if (!process.stdin.isTTY)
      console.log('Saved. It still needs an API key: run this command in a terminal, or paste the key into the settings page.');
    else {
      const key = await ask('API key: ', { hidden: true });
      if (key) S.set(group, { id, key });
    }
  }
  console.log(
    `${group}: ${S.of(group).name}${S.of(group).model ? ', ' + S.of(group).model : ''}. Restart the app if it is open, then try "npm run check -- --test".`,
  );
  process.exit(0);
})();
