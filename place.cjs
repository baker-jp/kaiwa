'use strict';
// Where her things lie. In a plain folder: next to the program. In the installed app KAIWA_HOME names a folder of the person's own, because an update replaces the program folder.
const path = require('path'), HOME = process.env.KAIWA_HOME || __dirname;
module.exports = (...p) => path.join(HOME, ...p); module.exports.HOME = HOME; module.exports.installed = !!process.env.KAIWA_HOME;
module.exports.first = (p) => { const own = path.join(HOME, p); return require('fs').existsSync(own) ? own : path.join(__dirname, p); }; // the person's copy, else the one that came with the program
/* What a helper program written in JavaScript needs around it. The installed app runs them with its own window program, which must be told to be a plain Node. */
module.exports.env = (more) => { const e = { ...process.env, ...more }; if (!process.env.KAIWA_HOME) delete e.ELECTRON_RUN_AS_NODE; return e; };
