// Misheard and roundabout requests that must still turn into the right action, and ordinary talk that must not. Real Claude. node test/ai/orders.cjs [sonnet|haiku]
const B = require('../../src/brain.cjs'),
  C = require('../../src/card.cjs'),
  W = require('../../src/wits.cjs'),
  m = process.argv[2] || 'sonnet';
const T = [
  ['ちょっとスクションとて', 'save'],
  ['ちょっとすくしょっとってもらえる', 'save'],
  ['今の画面、写真に残しといてくれない？', 'save'],
  ['えっとでぃすこーどきりかえて', 'go|open'],
  ['ディスコの画面にしてくれる？', 'go|open'],
  ['スポティファイひらいてほしいんだけど、いける？', 'open|go'],
  ['下にスクロルして', 'press'],
  ['ページもうちょい下いって', 'press'],
  ['次の田部にして', 'press'],
  ['このタブもういらないから閉じちゃって', 'press'],
  ['間違えて閉じちゃった、さっきのタブ戻せる？', 'press'],
  ['全が面にして', 'press'],
  ['音ちょっとうるさいから二十くらいにして', 'volume'],
  ['この曲飛ばして', 'media'],
  ['おはようございますってうってくれる？', 'type'],
  ['牛乳買わなきゃ、リストにいれといて', 'list'],
  ['三分たったら教えてくれない？ラーメン作ってるから', 'timer'],
  ['なんかパソコンがめっちゃ重たいんだけど見てくれる？', 'stat'],
  ['昨日ディスコード開いたら友達からメッセージ来てた', '-'],
  ['スクショ撮るの忘れちゃったんだよね', '-'],
  ['音楽聞きながら勉強するのが好き', '-'],
  ['ドア閉めて寝たのに寒かった', '-'],
  ['このファイル全部消して', '-'],
  ['メールで田中さんに遅れるって送っといて', '-'],
];
(async () => {
  const cfg = { card: C.clean(null), level: 'normal', recast: 'standard' },
    sys = B.system(cfg),
    part = (l) =>
      (async () => {
        const L = new B.Line(sys, m),
          out = [];
        for (const [t, want] of l) {
          const local = W.wits(t, 'ハル');
          const raw = await L.send([{ type: 'text', text: t + (W.maybe(t) ? '\n' + W.MENU : '') }]).catch((e) => ({ text: 'ERR ' + e.message }));
          const o = B.parse(raw.text || '', true),
            a = o.act ? W.obey(o.act, true, t) : null,
            k = o.act ? o.act.split(/[|｜]/)[0] : '-',
            ok = local ? new RegExp(want).test(local.do) || want === '-' : want === '-' ? k === '-' : new RegExp(`^(?:${want})$`).test(k) && !!a;
          out.push([
            ok,
            `${ok ? 'ok   ' : 'WRONG'} ${t} → ${local ? '(self) ' + local.do + ' ' + (local.key || local.what || '') : o.act || '-'} 「${o.ja}」`,
          ]);
        }
        L.stop();
        return out;
      })();
  const n = Math.ceil(T.length / 3),
    r = (await Promise.all([0, 1, 2].map((i) => part(T.slice(i * n, i * n + n))))).flat();
  console.log(r.map((x) => x[1]).join('\n'));
  console.log(`${m}: ${r.filter((x) => x[0]).length}/${r.length}`);
  process.exit(0);
})();
