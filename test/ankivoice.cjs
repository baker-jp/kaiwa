// Anki by voice through the real server, with a pretend Anki that behaves like the real one (no grade before the answer shows). node test/ankivoice.cjs
const fs = require('fs'),
  Module = require('module');
let s = fs
  .readFileSync(__dirname + '/dev.cjs', 'utf8')
  .replace('today=80,open=true', 'today=80,open=true,side=0,log=[]')
  .replace('P=47510', 'P=47570')
  .replaceAll('47432', '47482')
  .replaceAll('47433', '47483');
s = s.replace("KAIWA_KEEP:'1'", "KAIWA_KEEP:'1'");
s = s.replace(
  's.end(JSON.stringify({result:R[a]??null,error:null}))',
  `const p=JSON.parse(b).params||{},X={guiShowAnswer:()=>{side=1;log.push('show');return true},guiAnswerCard:()=>{if(!side)return false;side=0;card++;today++;log.push('ans'+p.ease);return true},guiUndo:()=>{log.push('undo');card--;today--;return true},guiPlayAudio:()=>{log.push('audio');return true},suspend:()=>{log.push('suspend');return true},unsuspend:()=>{log.push('unsuspend')},guiDeckReview:()=>{log.push('review');return true}};s.end(JSON.stringify({result:X[a]?X[a]()??null:R[a]??null,error:null}))`,
);
const a = s.indexOf("check('Anki greeting"),
  b = s.indexOf('ws.close();await wait(300);p.kill()');
s =
  s.slice(0, a) +
  `
const cmd = async (t, ms = 500) => { log.length = 0; const r = await say(t, ms); return log.join(' ') + (r.claude.length ? ' CLAUDE' : ''); }; const eq = (n, g, w) => check(n, g === w, JSON.stringify(g) + ' wanted ' + JSON.stringify(w)); await wait(800);
eq('grade before the answer only flips', await cmd('正解'), 'show'); eq('then it counts', await cmd('正解'), 'ans3'); await wait(400);
eq('flip', await cmd('答え'), 'show'); eq('again', await cmd('あー、忘れた。'), 'ans1'); await wait(400); eq('forgot, front', await cmd('忘れた'), 'show'); eq('next uses it', await cmd('次'), 'ans1'); await wait(400);
eq('english', await cmd('show answer') + ' ' + await cmd('That one was easy.'), 'show ans4'); await wait(400); eq('undo', await cmd('戻して'), 'undo'); eq('audio', await cmd('もう一回聞かせて'), 'audio'); eq('hold', await cmd('このカード保留'), 'suspend review'); eq('and back', await cmd('戻して'), 'unsuspend');
eq('talk is for Claude', await cmd('今日は難しい話をしたいんだけど'), ' CLAUDE'); eq('answering her is not a grade', await cmd('うん'), ' CLAUDE'); eq('a sure word still is', await cmd('答え'), 'show');
open = false; await wait(5200); eq('no card, no grade', await cmd('正解'), ' CLAUDE'); eq('start', await cmd('アンキ始めて'), 'review'); open = true; await wait(1500); send({ t: 'set', v: { ankiv: false } }); await wait(200); eq('switched off', await cmd('正解'), ' CLAUDE'); ws.close(); await wait(200); p.kill(); await wait(300); console.log(ok + ' ok, ' + bad + ' failed', err.slice(0, 600)); fs.rmSync(D, { recursive: true, force: true }); process.exit(bad ? 1 : 0); })();`;
const m = new Module(__dirname + '/dev.cjs');
m.filename = __dirname + '/dev.cjs';
m.paths = Module._nodeModulePaths(__dirname);
m._compile(s, m.filename);
