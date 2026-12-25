// A pretend Anki and a clock that runs fast: what does she say over a two-hour session? node test/anki.cjs
const http = require('http');
process.env.KAIWA_ANKI = 'http://127.0.0.1:47431';
const { Anki } = require('../src/anki.cjs'),
  { Lines } = require('../src/lines.cjs');
let T = new Date(2026, 11, 24, 15, 0).getTime(),
  card = 1,
  today = 0,
  left = 260,
  seen = new Map(),
  open = true,
  calls = {};
const W = [
  ['執拗', 'しつよう'],
  ['曖昧', 'あいまい'],
  ['納得', 'なっとく'],
  ['憂鬱', 'ゆううつ'],
  ['頑固', 'がんこ'],
  ['ギター', 'ギター'],
];
const srv = http
  .createServer(async (q, s) => {
    let b = '';
    for await (const d of q) b += d;
    const { action: a, params: p } = JSON.parse(b);
    calls[a] = (calls[a] || 0) + 1;
    const w = W[card % W.length],
      R = {
        guiCurrentCard: open
          ? {
              cardId: card,
              deckName: '日本語::Mining',
              fields: {
                Expression: { value: `<b>${w[0]}</b>` },
                ExpressionReading: { value: w[1] },
                MainDefinition: { value: 'しつこいこと<br>obstinate' },
                Sentence: { value: '彼は<b>執拗</b>に質問した。' },
              },
            }
          : null,
        getNumCardsReviewedToday: today,
        getReviewsOfCards: p?.cards ? { [p.cards[0]]: seen.get(p.cards[0]) || [] } : null,
        getDeckStats: { 1: { name: '日本語::Mining', new_count: 0, learn_count: 0, review_count: left } },
      };
    s.end(JSON.stringify(a in R ? { result: R[a], error: null } : { result: null, error: 'unsupported' }));
  })
  .listen(47431, '127.0.0.1');
(async () => {
  const L = new Lines(__dirname),
    said = [],
    a = new Anki({
      now: () => T,
      free: () => true,
      rand: () => 0.5,
      gap: () => 330e3,
      mood: () => 'some',
      say: (id, x, y) => said.push([Math.round((T - T0) / 1000), id, L.get(id, x).say]),
    }),
    T0 = T;
  let r = 11;
  const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  await a.tick();
  for (let i = 0; i < 260; i++) {
    const slow = i === 40 ? 60 : i === 90 ? 170 : 3 + rnd() * 12;
    for (let k = 0; k < slow; k += 1.2) {
      T += 1200;
      await a.tick();
    }
    const hard = card % 6 === 0,
      ok = rnd() > (hard ? 0.75 : 0.12);
    seen.set(card, [...(seen.get(card) || []), { id: T, ease: ok ? 3 : 1, time: slow * 1000, ivl: 3, lastIvl: card % 7 ? 20 : 90 }]);
    today++;
    const st = a.story();
    if (st) said.push([Math.round((T - T0) / 1000), 'CLAUDE', st]);
    if (ok) {
      left--;
      card++;
    }
    T += 300;
    await a.tick();
    if (i === 120) {
      console.log('about:', a.about('この単語、どういう意味？'));
      console.log(
        'not asked:',
        JSON.stringify(a.about('昨日映画見たよ')),
        '| hint',
        a.hint(),
        '| rate',
        a.rate(),
        '| brief',
        a.brief(),
        '| echo',
        a.echo('執拗に質問した') || a.echo('しつよう'),
        a.echo('今日は疲れたな'),
      );
    }
  }
  left = 0;
  open = false;
  for (let k = 0; k < 8; k++) {
    T += 1200;
    await a.tick();
  }
  console.log(`${today} cards in ${Math.round((T - T0) / 60e3)} min, she spoke ${said.length} times`);
  for (const [s, id, t] of said) console.log(String(Math.floor(s / 60)).padStart(3) + ':' + String(s % 60).padStart(2, '0'), id.padEnd(7), t);
  console.log('asked of Anki:', JSON.stringify(calls));
  srv.close();
  srv.closeAllConnections();
  process.exit(0);
})();
