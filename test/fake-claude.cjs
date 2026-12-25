// Pretends to be Claude Code: same messages in and out, honest token counts, no cost. KAIWA_CLAUDE points at fake-claude.cmd
const M = require('../src/mind.cjs'),
  sys = process.argv[process.argv.indexOf('--system-prompt') + 1] || '',
  coach = sys.includes('日本語を練習している人が、友だちの');
let ctx = 0,
  b = '',
  n = 0;
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  b += d;
  let i;
  while ((i = b.indexOf('\n')) >= 0) {
    const l = b.slice(0, i);
    b = b.slice(i + 1);
    let m;
    try {
      m = JSON.parse(l);
    } catch {
      continue;
    }
    if (m.type !== 'user') continue;
    const t = m.message.content
        .filter((x) => x.type === 'text')
        .map((x) => x.text)
        .join('\n'),
      img = m.message.content.filter((x) => x.type === 'image').length;
    n++;
    if (process.env.FAKE_LOG) require('fs').appendFileSync(process.env.FAKE_LOG, JSON.stringify({ coach, n, img, t }) + '\n');
    let a = coach ? 'R|=' : 'happy|なるほど、そう来たか。それで、そのあとどうなったの。';
    if (!coach) {
      if (t.includes('一行の日記')) a = 'neutral|相手は仕事の話をした。続きが気になる。';
      else if (t.endsWith('〔そっと見る〕')) a = '-|静かな場面';
      else if (t.includes('パソコンの操作を頼まれているなら')) a = 'happy|はーい、やっとくね。\nする|timer|3|お茶';
    } else if (/猫|誕生日|大阪/.test(t)) a = 'R|=\nM|' + t.replace(/^.*本人：/s, '').slice(0, 40) + '|動物 家';
    const first = ctx === 0,
      sysT = M.tokens(sys),
      inp = M.tokens(t) + img * 307 + (first ? 640 : 0),
      o = M.tokens(a),
      read = first ? sysT : ctx;
    ctx = read + inp + o;
    setTimeout(() => {
      out({ type: 'stream_event', event: { delta: { type: 'text_delta', text: a.slice(0, 8) } } });
      setTimeout(() => {
        out({ type: 'stream_event', event: { delta: { type: 'text_delta', text: a.slice(8) } } });
        out({
          type: 'result',
          is_error: false,
          result: a,
          usage: { input_tokens: 2, cache_creation_input_tokens: inp, cache_read_input_tokens: read, output_tokens: o },
        });
      }, +process.env.FAKE_MS || 30);
    }, +process.env.FAKE_MS || 30);
  }
});
process.stdin.on('end', () => process.exit(0));
