'use strict';
// Which of the videos on the page he means: by place ("左上", "二段目の右から二番目", "真ん中") or by its title or channel. No Claude needed for a clear one.
const T = require('./tunes.cjs'), { bones } = require('./hands.cjs'); const N = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }, num = (s) => N[s] || +String(s).normalize('NFKC') || 0, D = '([一二三四五六七八九十]|[0-9０-９]{1,2})';
const VIDEO = '(?:動画|どうが|ビデオ|サムネ(?:イル)?|ショート|やつ|の|もの|配信)', DO = /(?:を|、|って|が)?(?:クリックして|くりっくして|押して|おして|開いて|ひらいて|再生して|見せて|見たい|見よう|流して|つけて|かけて|タップして|選んで|お願い|行って)(?:くれる|くれない|ください|ちょうだい|みて|ほしい|よ|ね|かな|な)*[。、！!？?]*$/;
const PLACE = new RegExp(`左上|右上|左下|右下|真ん中|まんなか|中央|一番(?:上|下|左|右|最初|最後)|いちばん(?:上|下|左|右)|(?:上|左|右|下)から${D}(?:番目|つ目|個目|段目|列目)?|${D}(?:番目|つ目|個目|段目|列目|行目)|最初の|最後の|(?:^|の)(?:上|下|左|右)(?:側|の方)?の`);
function grid(l) { const v = l.filter((x) => !x.s).length ? l.filter((x) => !x.s) : l, rows = []; for (const x of [...v].sort((a, b) => a.t - b.t || a.l - b.l)) { const r = rows.find((q) => Math.abs(q[0].t - x.t) < 90 || Math.abs(q[0].b - x.b) < 40); r ? r.push(x) : rows.push([x]); } for (const r of rows) r.sort((a, b) => a.l - b.l); return rows; }
const isPlace = (s) => PLACE.test(s);
// "右の猫のやつ": what is left besides the place
const extra = (s) => String(s).replace(DO, '').replace(new RegExp(PLACE.source, 'g'), 'の').replace(new RegExp(`(?:画面|ホーム|ページ|ユーチューブ|今|その|この|あの|一番|いちばん|段目|側|方)`, 'g'), '').replace(new RegExp(`${VIDEO}`, 'g'), '').replace(/^[のをがはにでと、\s]+|[のをがはにでと、\s]+$/g, '').replace(/^[左右上下]$/, '');
function place(s, l) { // → the video, or null
  const short = /ショート/.test(s), g = grid(short ? l.filter((x) => x.s) : l); if (!g.length || !isPlace(s)) return null; const one = g.every((r) => r.length === 1), all = g.flat(); let r = null, m;
  if ((m = s.match(new RegExp(`(?:上から)?${D}(?:段目|行目|列目)`)))) r = g[num(m[1]) - 1]; else if ((m = s.match(new RegExp(`下から${D}段目`)))) r = g.at(-num(m[1])); if (m && !r) return null;
  const rest = m ? s.replace(m[0], '') : s; if ((m = rest.match(new RegExp(`(左|右|上|下)から${D}`)))) { const n = num(m[2]) - 1, row = r || (one ? all : g[/下/.test(rest.replace(m[0], '')) ? g.length - 1 : 0]); if (m[1] === '左') return (one ? all : row)[n] || null; if (m[1] === '右') return row.at(-n - 1) || null; const c = g.map((q) => q[/右/.test(rest) ? q.length - 1 : 0]); return (m[1] === '上' ? c[n] : c.at(-n - 1)) || null; }
  if ((m = rest.match(new RegExp(`${D}(?:番目|つ目|個目)`)))) return (r || all)[num(m[1]) - 1] || null; if (!r) r = /左下|右下|下/.test(rest) ? g.at(-1) : /左上|右上|上/.test(rest) ? g[0] : /真ん中|まんなか|中央/.test(rest) && !/左|右/.test(rest) ? g[one ? Math.floor((g.length - 1) / 2) : 0] : /最後/.test(rest) ? g.at(-1) : g[0];
  return /右/.test(rest) ? r.at(-1) : /真ん中|まんなか|中央/.test(rest) ? r[Math.floor((r.length - 1) / 2)] : /最後/.test(rest) ? r.at(-1) : r[0];
}
function named(s, l) { // by title or channel; null when two fit equally well
  const q = String(s).replace(DO, '').replace(new RegExp(`(?:についての|っていう|という|みたいな|の|って)*${VIDEO}$`), '').replace(/(?:の|って)$/, '').trim(), f = T.flat(q); if (f.length < 2 && !/^[一-龯]$/.test(f)) return null; const parts = q.split(/の|と|[\s　、]+/).map(T.flat).filter((x) => x.length > 1);
  const k = l.map((v) => { const n = T.flat(v.name), b = T.flat(v.by); let p = 0; if (n.includes(f)) p = 6; else if (b && (b.includes(f) || (b.length > 3 && f.includes(b)))) p = 5; else if (parts.length > 1 && parts.every((x) => (n + b).includes(x))) p = 5; else { const w = bones(q); if (w.length > 2 && /[ァ-ヶ]/.test(q)) { if (bones(v.by) === w) p = 4; else if ((v.name + ' ' + v.by).split(/[\s,.|:!?*'"’()【】]+/).some((x) => /[a-z]/i.test(x) && x.length > 3 && bones(x) === w)) p = 4; } } return [p, v]; }).filter((x) => x[0]).sort((a, b) => b[0] - a[0]); return k.length && (k.length === 1 || k[0][0] > k[1][0]) ? k[0][1] : null;
}
const list = (l) => grid(l).flatMap((r, y) => r.map((v, x) => `${v.i}|${y + 1}段目の左から${x + 1}番目|${v.name}|${v.by}`)).concat(l.filter((x) => x.s && l.some((y) => !y.s)).map((v) => `${v.i}|ショート|${v.name}|${v.by}`));
// Buttons with the same name: how she asks, and what his answer picks. Buttons are small, so their rows lie closer together than those of videos.
const near = (l) => l.map((x) => ({ ...x, t: x.t * 6, b: x.b * 6 })), COUNT = ['', '', '二つ', '三つ', '四つ', '五つ', '六つ', '七つ', '八つ', '九つ', '十個'];
function which(l) { const g = grid(near(l)), n = COUNT[l.length] || 'たくさん'; return l.length === 2 ? `${n}あるよ。${g.length === 1 ? '左の？それとも右の' : '上の？それとも下の'}？` : `${n}あるよ。${g.length === 1 ? '左' : '上'}から何番目？`; }
const LEAD = /^(?:(?:えっと|えーと|うーん|ううん|うん|あ|あー|じゃあ|じゃ|たぶん|多分|もちろん|その)[、。\s]*)+/, AFTER = /(?:の(?:方|ほう|やつ|ボタン)?|側|がわ|やつ|ほう|方)?(?:で|を|が|かな|だよ|だね|です|ね|よ|でいい|がいい|(?:を)?押して|(?:を)?おして|にして|お願い(?:します)?|頼む)*$/;
function answer(s, l) { // → the button, 'any' = first, 'no' = he let it go, null = he is talking about something else
  s = String(s).normalize('NFKC').replace(/[。、！!？?\s]+$/g, '').replace(LEAD, ''); if (/^(?:どっちでも|どれでも|どちらでも|なんでも)(?:いい|大丈夫)?(?:よ|から|です)*$/.test(s)) return 'any'; if (/^(?:やっぱ(?:り)?)?、?(?:いい(?:や|よ)?|なし(?:で)?|やめ(?:とく|て|た|よう)?|いらない|大丈夫|キャンセル)$/.test(s)) return 'no';
  const c = s.replace(AFTER, ''); if (c.length > 10) return null; const p = /^(?:上|下|左|右)$/.test(c) ? c + 'の' : /^(?:最初|最後)$/.test(c) ? c + 'の' : c; return new RegExp(`^(?:${PLACE.source})$`).test(p) || new RegExp(`^(?:上|左|右|下)から${D}(?:番目|つ目|個目)?$`).test(p) ? place(p, near(l)) : null;
}
module.exports = { which, answer, grid, place, named, list, isPlace, extra, DO };
