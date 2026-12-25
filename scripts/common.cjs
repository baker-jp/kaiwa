'use strict';
const fs = require('fs'),
  path = require('path'),
  readline = require('readline'),
  ROOT = path.join(__dirname, '..');
process.env.KAIWA_DATA ||= path.join(ROOT, 'data');
/** Ask in the terminal. With hidden, what is typed or pasted is not shown. */
function ask(question, { hidden = false } = {}) {
  return new Promise((done) => {
    const io = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    if (hidden && process.stdin.isTTY)
      io._writeToOutput = (s) => {
        if (s.includes(question)) process.stdout.write(question);
      };
    io.question(question, (a) => {
      io.close();
      if (hidden) console.log();
      done(a.trim());
    });
  });
}
const has = (f) => fs.existsSync(path.join(ROOT, f));
module.exports = { ROOT, ask, has };
