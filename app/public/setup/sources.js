'use strict';
(function (root, make) { if (typeof module === 'object') module.exports = make(); else root.Sources = make(); })(this, () => {
// Where characters come from. No keys, no sign-ins. Terms are in NOTES.md.
// Runs in the page (Wikipedia allows a web page 200 requests a minute, an unnamed program only 10) and in Node for the tests.
//   anime  : AniList (names, titles, pictures, descriptions)
//   screen : Wikidata + Wikipedia (names, facts) and TVmaze (shows, casts, pictures)
const cache = new Map(), rest = {}; // rest: a source that said "slow down" is left alone until then
class Trouble extends Error { constructor(why, wait = 0) { super(why); this.why = why; this.wait = Math.ceil(wait); } } // offline | busy | slow | broken
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let contact = ''; // only if the person typed one: Wikipedia then allows 200 requests a minute instead of 10. Never sent to anybody else.
let net = (...a) => fetch(...a);
async function get(url, body, ms = 9000) {
  const key = url + (body || ''), old = cache.get(key), host = new URL(url).host;
  if (old && Date.now() - old.at < 36e5) return old.data;
  if (rest[host] > Date.now()) throw new Trouble('busy', (rest[host] - Date.now()) / 1000);
  let r, t;
  for (let n = 0; ; n++) {
    try {
      r = await net(url, { method: body ? 'POST' : 'GET', body, headers: { Accept: 'application/json', ...(contact && /\.(?:wikipedia|wikidata)\.org$/.test(host) && { 'Api-User-Agent': `CharacterPicker/0.1 (${contact})` }), ...(body && { 'Content-Type': 'application/json' }) }, signal: AbortSignal.timeout(ms) });
      t = await r.text();
    } catch (e) { throw new Trouble(/timeout|abort/i.test(e.name + e.message + (e.cause?.code || '')) ? 'slow' : 'offline'); }
    if (r.status !== 429 && r.status < 500) break;
    const wait = Math.min(60, +r.headers.get('retry-after') || (+r.headers.get('x-ratelimit-reset') ? Math.max(4, +r.headers.get('x-ratelimit-reset') - Date.now() / 1000) : n ? 20 : 1.5));
    if (n || wait > 3) { rest[host] = Date.now() + wait * 1000; throw new Trouble('busy', wait); }
    await pause(wait * 1000);
  }
  let data; try { data = JSON.parse(t); } catch { throw new Trouble('broken'); }
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), data }); return data;
}

// ---- how close is a name to what was typed (0 to 1); forgives typos, word order and missing words
const plain = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function dist(a, b) { let o, p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], o[j - 2] + 1); } o = p; p = c; } return p[b.length]; } // swapped letters count as one mistake
const near = (a, b) => (a === b ? 1 : b.startsWith(a) && a.length > 2 ? 0.92 : Math.max(0, 1 - dist(a, b) / Math.max(a.length, b.length)));
const every = (q, names) => { const have = names.flatMap((n) => plain(n).split(' ')).filter(Boolean); return plain(q).split(' ').filter((x) => x.length > 2).every((x) => have.some((y) => near(x, y) > 0.7)); };
function score(q, names) { const w = plain(q).split(' ').filter(Boolean), have = names.flatMap((n) => plain(n).split(' ')).filter(Boolean); if (!w.length || !have.length) return 0; return w.reduce((s, x) => s + Math.max(...have.map((h) => near(x, h))), 0) / w.length; }

const bare = (s) => plain(s).replace(/^(the|a|an) /, '');
const titled = (q, names, known) => Math.max(0, ...names.filter(Boolean).map((n) => { const a = score(bare(q), [n]), b = score(bare(n), [q]); return a > 0.9 && known ? 1 : (a + b) / 2; }));

// ---- the built-in list (known.json, from Wikidata, free for any use): there at once, also when a source is down or says wait
const alike = (a, b) => score(a, [b]) > 0.85 && score(b, [a]) > 0.6;
let book = [], vocab = [], shelf = [], lastQ = null, lastA = null;
function setKnown({ titles, kinds, rows }) { // every word once, so a search compares 20,000 characters in a few milliseconds
  const at = new Map(), num = (w) => { if (!at.has(w)) { at.set(w, vocab.length); vocab.push(w); } return at.get(w); }, split = (t) => plain(t).split(' ').filter(Boolean).map(num);
  vocab = []; lastQ = null; shelf = titles.map((t) => ({ title: t, w: split(t), who: [] }));
  book = rows.map(([name, ja, ts, kind, art, fame, al]) => { const c = { id: al ? 'anilist:' + al : 'known:' + name + '|' + titles[ts[0]], src: 'Wikidata', url: '', name, native: ja, from: titles[ts[0]], titles: ts.map((t) => titles[t]), kind: kinds[kind], img: '', actor: '', gender: '', fame, names: [name, ja].filter(Boolean), wiki: art === 1 ? name : art || '', text: '', hint: '', w: [...split(name), ...split(ja)] }; for (const t of ts) shelf[t].who.push(c); return c; });
}
function lookup(q) { // -> { names: people called that, casts: titles called that, with their people }
  const w = plain(q).split(' ').filter(Boolean); if (w.join('').length < 2 || !book.length) return { names: [], casts: [] }; if (lastQ === q) return lastA; lastQ = q;
  const v = w.map((x) => vocab.map((y) => (x === y ? 1 : Math.abs(x.length - y.length) > 0.3 * Math.max(x.length, y.length) ? (x.length > 2 && y.startsWith(x) ? 0.92 : 0) : near(x, y))));
  const fit = (ids) => { let sum = 0; for (let k = 0; k < w.length; k++) { let m = 0; for (const i of ids) if (v[k][i] > m) m = v[k][i]; if (m <= 0.7 && w[k].length > 2) return 0; sum += m; } return sum / w.length; };
  const names = []; for (const c of book) { const p = fit(c.w); if (p > 0.85) names.push({ c, p }); }
  const casts = shelf.filter((t) => t.who.length && t.w.length && fit(t.w) > 0.8).map((t) => ({ t, p: Math.max(titled(q, [t.title]), titled(q, [t.title], w.length > 1 || t.who.length > 7) * 0.95) })).filter((x, i, all) => x.p > 0.9 && (x.p > 0.97 || !all.some((y) => y.p > 0.97))).sort((x, y) => y.p - x.p || y.t.who.length - x.t.who.length).slice(0, 2).map(({ t }) => ({ title: t.title, kind: t.who[0].kind, list: t.who.slice(0, 14) }));
  return lastA = { names: names.sort((x, y) => y.p - x.p || y.c.fame - x.c.fame).slice(0, 14).map((x) => x.c), casts };
}
const known = (q, n = 8) => { const r = lookup(q); return only([...r.names, ...r.casts.flatMap((g) => g.list)]).slice(0, n); };
const same = (a, b) => a.id === b.id || (alike(a.name, b.name) && alike(b.name, a.name));
function others(c) { // who else is in it, from the built-in list
  const t = [...new Set([c.from, ...(c.titles || [])])].map((x) => shelf.find((y) => plain(y.title) === plain(x))).find((x) => x && x.who.some((y) => !same(c, y))); return t ? { title: t.title, kind: t.who[0].kind, more: true, list: t.who.filter((y) => !same(c, y)).slice(0, 12) } : null;
}

// ---- anime and manga
const CH = 'id name{full native alternative alternativeSpoiler}image{large medium}gender age favourites description(asHtml:false) siteUrl', MED = 'id title{romaji english native}format type isAdult';
const ask = (query, variables) => get('https://graphql.anilist.co', JSON.stringify({ query, variables }));
const title = (m) => m?.title?.english || m?.title?.romaji || '';
function anime(c, m) { // their main roles first, not the shows where they only drop by
  const ms = (m ? [m] : [...(c.media?.edges || [])].sort((a, b) => (b.characterRole === 'MAIN') - (a.characterRole === 'MAIN')).map((e) => e.node)).filter((x) => !x.isAdult); if (!ms.length) return null;
  const pic = c.image?.large || ''; const names = [c.name.full, c.name.native, ...(c.name.alternative || [])].filter(Boolean);
  return { id: 'anilist:' + c.id, src: 'AniList', in: ms[0].id, url: c.siteUrl, name: c.name.full, native: c.name.native || '', from: title(ms[0]), kind: ms[0].type === 'MANGA' ? (/NOVEL/.test(ms[0].format) ? 'Novel' : 'Manga') : 'Anime', img: /default\.jpg$/.test(pic) ? '' : pic, gender: c.gender || '', age: c.age || '', fame: c.favourites || 0, titles: [...new Set(ms.map(title).filter(Boolean))], names: [...names, ...ms.flatMap((x) => [x.title.english, x.title.romaji, x.title.native])].filter(Boolean), text: c.description || '' };
}
const crew = (m) => only(m.characters.nodes.map((c) => anime(c, m))).filter((x) => !/^narrator$/i.test(x.name));
function only(list) { const seen = new Set(); return list.filter((x) => x && !seen.has(x.id) && seen.add(x.id)); }
// AniList allows 30 lookups a minute and counts every Page or Media in a request. So the built-in list decides what is worth asking: a person costs 2, a title 1, an unknown word 2 or 3.
const LIST = `{${CH} media(perPage:8,sort:POPULARITY_DESC){edges{characterRole node{${MED}}}}}`, CAST = `characters(sort:[ROLE,FAVOURITES_DESC],perPage:14){nodes{${CH}}}`;
async function searchAnime(q) {
  const mine = lookup(q), here = (c) => c.kind === 'Anime', people = mine.names.filter(here), shows = mine.casts.filter(here), exact = people.length && score(q, people[0].names) > 0.9;
  const a = !shows.length || people.length, b = !(exact && plain(q).includes(' ') && !shows.length);
  const d = await ask(`query($s:String){${a ? `a:Page(perPage:12){characters(search:$s,sort:[SEARCH_MATCH,FAVOURITES_DESC])${LIST}}` : ''} ${b ? `b:Page(perPage:3){media(search:$s,isAdult:false,sort:[SEARCH_MATCH,POPULARITY_DESC]){${MED} popularity ${CAST}}}` : ''}}`, { s: q });
  const rank = (x) => score(q, [x.name, x.native, ...x.names.slice(0, 8)]) + Math.min(0.12, Math.log10(1 + x.fame) / 40);
  let byName = (d.data?.a?.characters || []).map((c) => anime(c)).filter(Boolean), works = (d.data?.b?.media || []).filter((m) => titled(q, [m.title.english, m.title.romaji, m.title.native], m.popularity > 5000 || q.includes(' ')) > 0.8);
  const words = [...new Set(plain(q).split(' ').filter((w) => w.length > 2))].slice(0, 2), ids = people.filter((c) => /^anilist:/.test(c.id)).slice(0, 8).map((c) => +c.id.slice(8));
  if (!byName.some((x) => score(q, x.names) > 0.8) && !works.length && !shows.length) { // a typo, or a nickname with a title
    const found = ids.length ? (await ask(`query($i:[Int]){a:Page(perPage:8){characters(id_in:$i)${LIST}}}`, { i: ids })).data?.a?.characters || [] : []; byName.push(...found.map((c) => anime(c)).filter(Boolean));
    if (!found.length && words.length) { // not in the built-in list either: look up every word and the start of the longest
      const long = [...words].sort((x, y) => y.length - x.length)[0], tries = [...new Set([...words, ...(long.length > 5 ? [long.slice(0, 4)] : [])])];
      const e = await ask(`query(${tries.map((_, i) => `$w${i}:String`).join(',')}){${tries.map((_, i) => `c${i}:Page(perPage:20){characters(search:$w${i},sort:[FAVOURITES_DESC])${LIST.replace('perPage:8', 'perPage:3')}}`).join(' ')}}`, Object.fromEntries(tries.map((w, i) => ['w' + i, w])));
      byName = only([...byName, ...Object.values(e.data || {}).flatMap((p) => (p.characters || []).map((c) => anime(c)))]).filter((x) => score(q, x.names) > 0.66);
    }
  }
  const best = Math.max(0, ...byName.map((x) => score(q, x.names))); byName = only(byName).filter((x) => score(q, x.names) > Math.max(0.78, best - 0.15) && every(q, x.names)).sort((a, b) => rank(b) - rank(a)).slice(0, 12);
  for (const x of byName) { const k = people.find((y) => same(x, y)); if (k) x.wiki = k.wiki; }
  byName = [...byName, ...people.filter((y) => !byName.some((x) => same(x, y)))].slice(0, 12);
  const named = byName[0] && score(q, [byName[0].name, byName[0].native]) > 0.9 && score(byName[0].name, [q]) > 0.8; // somebody's full name: a title that only contains it isn't what was meant
  if (named) works = works.filter((m) => titled(q, [m.title.english, m.title.romaji, m.title.native]) > 0.85);
  const groups = works.map((m) => ({ title: title(m), kind: m.type === 'MANGA' ? 'Manga' : 'Anime', list: crew(m) })).filter((g) => g.list.length);
  if (!groups.length) groups.push(...shows);
  const top = byName[0]; if (top && !groups.length && score(q, top.names) > 0.85) { // found by name: show who else is in it
    const m = top.in && await ask(`query($i:Int){Media(id:$i){${MED} ${CAST}}}`, { i: top.in }).then((x) => x.data?.Media, () => null); // the built-in list if that fails
    const list = m ? crew(m).filter((x) => x.id !== top.id) : [];
    const g = list.length ? { title: title(m), kind: m.type === 'MANGA' ? 'Manga' : 'Anime', more: true, list: list.slice(0, 12) } : others(top); if (g) groups.push(g);
  }
  return { list: byName, groups: groups.sort((a, b) => (a.kind === 'Manga') - (b.kind === 'Manga')).filter((g, i, all) => !all.slice(0, i).some((h) => g.list.filter((x) => h.list.some((y) => y.id === x.id)).length > g.list.length / 2)) };
}
async function popular() {
  const d = await ask(`{Page(perPage:36){characters(sort:FAVOURITES_DESC){${CH} media(perPage:2,sort:POPULARITY_DESC){edges{characterRole node{${MED}}}}}}}`, {});
  const seen = {}; return (d.data?.Page?.characters || []).map((c) => anime(c)).filter((x) => x && (seen[x.from] = (seen[x.from] || 0) + 1) < 2).slice(0, 18); // one per title, or it is all the same three shows
}

// ---- shows, movies, games, books. One Wikipedia request per search: strangers get only 10 a minute, a normal browser 200.
const WP = (l, q) => 'https://' + l + '.wikipedia.org/w/api.php?origin=*&action=query&format=json&formatversion=2&' + q, TV = 'https://api.tvmaze.com/';
const KIND = [[/video game|visual novel|playable/i, 'Game'], [/anime|manga/i, 'Anime'], [/television|\btv\b|sitcom|drama series/i, 'TV show'], [/\bfilms?\b|movie/i, 'Movie'], [/novel|book|literature|\bplay\b|stor(y|ies)/i, 'Book'], [/comic/i, 'Comic'], [/series/i, 'TV show']];
const kindOf = (...t) => { for (const x of t) { const k = KIND.find(([re]) => re.test(x || '')); if (k) return k[1]; } return 'Fiction'; };
const FILL = '(?:(?:the|an?|\\d{4}|American|British|Japanese|animated|television|TV|video|game|film|movie|literature|book|novel|comic|crime|drama|comedy|fantasy|horror|media|web|streaming|science|fiction|anime|manga|series|franchise|sitcom|show|universe|mockumentary|stage|play|role-playing|action|adventure) )*';
function fromOf(title, d, text) { // "Fictional character in the Yakuza video game series" -> Yakuza
  const tail = new RegExp('(?: (?:television|TV|video|game|film|movie|literature|animated|book|novel|comic|anime|manga|media|drama|comedy))* (?:series|franchise|films?|novels?|books?|sitcom|universe|trilogy|saga|games?|musical|show)$', 'i'), tidy = (x) => x.replace(/^(?:[A-Z]{2,5}|(?!The |A )\S+(?: \S+)+?)['’]s (?=\p{Lu})/u, '').replace(tail, '').replace(/ (?:US|UK)$/, '').replace(/^[\s"“']+|[\s"”',.]+$/g, '');
  for (const [src, re] of [[d, new RegExp('\\b(?:in|from|of|by) ' + FILL + '["“]?([\\p{Lu}\\d].+)$', 'u')], [d, /^(\p{Lu}.+?) (?:character|enemy|protagonist|antagonist)$/u], [title, /\(([^)]+)\)$/], [text, new RegExp('character (?:in|from|of) ' + FILL + '(\\p{Lu}[^,.;(]{2,50}?)(?=,|\\.|;| \\(| (?:created|portrayed|played|who|and|by|series|franchise)\\b)', 'u')]]) { const m = (src || '').match(re); if (m && !/^(?:character|given name|name)$/i.test(m[1])) return tidy(m[1]); }
  return '';
}
function person(p) {
  const d = p.description || '', text = (p.extract || '').replace(/\s+/g, ' '), name = p.title.replace(/ \([^)]*\)$/, ''); if (/^(list|characters) of |^characters /i.test(p.title)) return null;
  return { id: 'wikipedia:' + p.pageid, src: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')), name, native: '', from: fromOf(p.title, d, text), kind: kindOf(d.replace(/^Fictional \S+/i, ''), text), img: p.thumbnail?.source || '', actor: '', gender: '', fame: 0, names: [name], wiki: p.title, text: '', hint: text.slice(0, 260), about: plain([p.title, d, text].join(' ')) };
}
async function wiki(q) { const d = await get(WP('en', 'generator=search&gsrlimit=20&prop=description|pageimages|extracts&exintro=1&explaintext=1&exlimit=20&exchars=300&piprop=thumbnail&pithumbsize=240&pilimit=20&gsrsearch=' + encodeURIComponent(q + ' hastemplate:"Infobox character"'))); return (d.query?.pages || []).sort((x, y) => x.index - y.index).map(person).filter(Boolean); }
const casting = (s) => (s?._embedded?.cast || []).filter((c) => c.character?.name);
const fromCast = (s) => { const seen = new Set(); return casting(s).filter((c) => !seen.has(c.character.id) && seen.add(c.character.id)).slice(0, 16).map((c) => ({ id: 'tvmaze:' + c.character.id, src: 'TVmaze', url: c.character.url, name: c.character.name, native: '', from: s.name, kind: 'TV show', img: c.character.image?.medium || c.person?.image?.medium || '', actor: c.character.image ? '' : c.person?.name || '', gender: '', fame: 0, names: [c.character.name, s.name], text: '', hint: 'character in the TV show ' + s.name })); };
const oneShow = (q) => get(TV + 'singlesearch/shows?embed=cast&q=' + encodeURIComponent(q)).catch((e) => { if (e.why === 'broken') return null; throw e; });
async function japanese(q) { // names in Japanese script: Wikidata knows them
  const WD = 'https://www.wikidata.org/w/api.php?origin=*&format=json&formatversion=2&action=', types = ['Q15632617', 'Q95074', 'Q15773317', 'Q15773347', 'Q1569167', 'Q80447738', 'Q87576284', 'Q3658341', 'Q15711870'].map((x) => 'P31=' + x).join('|');
  const ids = ((await get(WD + 'query&list=search&srlimit=8&srprop=&srsearch=' + encodeURIComponent(q + ' haswbstatement:' + types))).query?.search || []).map((x) => x.title); if (!ids.length) return [];
  const d = await get(WD + 'wbgetentities&languages=en|ja&sitefilter=enwiki&props=labels|descriptions|sitelinks&ids=' + ids.join('|'));
  return ids.map((i) => d.entities?.[i]).filter(Boolean).map((e) => { const ja = e.labels?.ja?.value || '', name = e.labels?.en?.value || ja, t = e.descriptions?.en?.value || ''; return { id: 'wikidata:' + e.id, src: 'Wikidata', url: 'https://www.wikidata.org/wiki/' + e.id, name, native: ja, from: fromOf('', t, ''), kind: kindOf(t), img: '', actor: '', gender: '', fame: 0, names: [name, ja].filter(Boolean), wiki: e.sitelinks?.enwiki?.title || '', text: '', hint: t }; }).filter((x) => x.name);
}
async function searchScreen(q) {
  // sure: the built-in list knows them, so Wikipedia isn't needed
  const latin = /^[\x20-\x7e\u00c0-\u024f]+$/.test(q), mine = lookup(q), here = (c) => c.kind !== 'Anime', sure = mine.casts.some((g) => g.list.length > 3) || (mine.names.length > 0 && (plain(q).includes(' ') || mine.names[0].fame > 9) && score(q, mine.names[0].names) > 0.9); let trouble; const safe = (p, none) => p.catch((e) => { trouble = e; return none; });
  let [pages, shows] = await Promise.all([sure ? [] : safe(latin ? wiki(q) : japanese(q), null), safe(get(TV + 'search/shows?q=' + encodeURIComponent(q)).then((a) => a.filter((x) => /Scripted|Animation/.test(x.show.type) && titled(q, [x.show.name], x.show.weight > 85) > 0.8 && !(x.show.type === 'Animation' && x.show.language === 'Japanese')).sort((x, y) => y.show.weight - x.show.weight).slice(0, 2).map((x) => x.show)), null)]);
  if (pages === null && shows === null) throw trouble;
  const hit = (x) => score(q, x.names), key = bare(q), inside = (x) => (' ' + x.about + ' ').includes(' ' + key + ' ');
  if (latin && !sure && pages && !shows?.length && !pages.some((x) => hit(x) > 0.8 || inside(x))) { const f = plain(q).split(' ').map((w) => (w.length > 4 ? w + '~1' : w)).join(' '); pages = await safe(wiki(f), pages); }
  pages ||= [];
  const list = pages.filter((x) => hit(x) > 0.78).sort((x, y) => hit(y) - hit(x)); list.push(...mine.names.filter((y) => here(y) && !list.some((x) => same(x, y)))); const casts = (await Promise.all((shows || []).map((s) => safe(get(TV + 'shows/' + s.id + '?embed=cast'), null)))).filter((s) => casting(s).length);
  const near2 = pages.filter((x) => !list.includes(x) && key.length > 3 && inside(x)), groups = [];
  for (const [i, s] of casts.entries()) { // a show: its cast with pictures; Wikipedia adds the facts
    const cast = fromCast(s); if (cast.length < 2 && !near2.length && list.length) continue; for (const c of cast) { const w = [...(i ? [] : pages), ...mine.casts.flatMap((g) => g.list)].find((x) => alike(x.name, c.name)); if (w) c.wiki = w.wiki; } groups.push({ title: s.name + (casts.length > 1 && s.premiered ? ' (' + s.premiered.slice(0, 4) + ')' : ''), kind: 'TV show', list: cast });
  }
  const rest2 = [...near2, ...mine.casts.filter(here).flatMap((g) => g.list)].filter((x, i, all) => all.findIndex((y) => same(x, y)) === i).filter((x) => !groups.some((g) => g.list.some((c) => alike(x.name, c.name) || alike(c.name, x.name)))), top = rest2.map((x) => x.from).find((f) => titled(q, [f], true) > 0.8);
  const home = groups.find((g) => titled(top || q, [g.title.replace(/ \(\d{4}\)$/, '')]) > 0.95);
  if (home) home.list.push(...rest2.slice(0, 10)); else if (rest2.length && (top || (rest2.length > 1 && !(list[0] && hit(list[0]) > 0.9)))) groups.push({ title: top || q.trim(), kind: rest2.every((x) => x.kind === rest2[0].kind) ? rest2[0].kind : '', list: rest2.slice(0, 14) });
  // a character found by name gets the picture from the show
  const need = [...new Set(list.filter((x) => x.kind === 'TV show' && x.from && !x.img).map((x) => x.from))].slice(0, 2), more = await Promise.all(need.map((n) => safe(oneShow(n), null)));
  for (const x of list) { const c = [...casts, ...more].flatMap((s) => casting(s)).find((y) => alike(x.name, y.character.name)); if (c?.character.image) x.img = c.character.image.medium; }
  const best = list[0], lead = best && !groups.some((g) => titled(q, [g.title.replace(/ \(\d{4}\)$/, '')]) > 0.95) && hit(best) > 0.85;
  if (lead) { // found by name: show who else is in it
    const s = best.kind === 'TV show' && best.from ? await safe(oneShow(best.from), null) : null, cast = s && titled(best.from, [s.name], true) > 0.8 ? fromCast(s).filter((c) => !alike(best.name, c.name)) : [], g = cast.length ? { title: s.name, kind: 'TV show', more: true, list: cast.slice(0, 12) } : others(best); if (g) groups.push(g);
  }
  const exact = list.some((x) => hit(x) > 0.95) && !casts.some((s) => titled(q, [s.name]) > 0.95);
  return { list: only(list).slice(0, 12), groups: exact ? groups.filter((g) => g.more || titled(q, [g.title.replace(/ \(\d{4}\)$/, '')]) > 0.95) : groups, partial: trouble ? trouble.why : '', wait: trouble?.wait || 0 };
}

// ---- facts: the few sentences that say how somebody is, not what happens to them
const TRAIT = /personalit|behav|temper|shy|timid|quiet|loud|cheer|energetic|kind|gentle|caring|warm|cold|aloof|stoic|calm|serious|strict|stubborn|proud|arrogan|confiden|insecur|clumsy|lazy|smart|intelligen|genius|naive|innocen|honest|blunt|rude|sarcas|teas|playful|mischie|jok|humou?r|witty|selfish|selfless|loyal|jealous|possessive|manipulat|ruthless|violent|angry|hot-?headed|impulsiv|reckless|brave|coward|anxious|awkward|lonel|social|polite|optimis|pessimis|cynical|determin|ambitio|perfection|obsess|love[sd]?\b|likes?\b|hates?\b|dislikes?\b|enjoys?|afraid|fear|tends? to|often|always|never|despite|although|pretend|hides?|secretly|speaks?|talks?|manner|attitude|eccentric|weird|strange|childish|mature|protective|friendly|delusion|imagin|emotion|feelings/gi;
const OUTSIDE = /\b(?:prais|critic|review|voiced|portray|actor|actress|award|poll|popularity|fans?\b|merchandis|cosplay|author|writer|creator|designed|Hepburn|serving as|fictional character)/i; // about the making of, not about the person
const strip = (s) => String(s || '').replace(/~!([\s\S]*?)!~/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)\s]*\)?/g, '$1').replace(/https?:\/\/\S+/g, ' ').replace(/<[^>]+>/g, ' ').replace(/^\s*[_*]{1,3}[^_*\n]{1,40}:[_*]{0,3}.*$/gm, ' ').replace(/[_*~#`]{1,3}/g, '').replace(/&[a-z]+;/g, ' ').replace(/\((?:Source|Note)[^)]*\)/gi, ' ').replace(/\[(?:\d+|edit|[a-z])\]/g, '');
const sentences = (s) => strip(s).replace(/\s+/g, ' ').split(/(?<=[.!?。！？]["”']?)\s*(?=[A-Z"“'\u3040-\u9fff])/).map((x) => x.trim()).filter((x) => x.length > 15);
function trim(text, max = 420) {
  const all = sentences(text).filter((s) => !OUTSIDE.test(s)).slice(0, 160).map((s, i) => ({ s: s.length > 230 ? s.slice(0, 225).replace(/\s\S*$/, '') + ' …' : s, i, v: (s.match(TRAIT) || []).length / Math.sqrt(s.length / 80 + 0.5) - i * 0.004 + (i === 0 ? 0.4 : 0) }));
  let left = max; const pick = [...all].sort((a, b) => b.v - a.v).filter((x) => (x.v > 0.3 || left > max - 160) && (left -= x.s.length + 1) >= 0 || (x.i === 0 && all.length === 1));
  return pick.sort((a, b) => a.i - b.i).map((x) => x.s).join(' ').replace(/[<>{}\u0000-\u001f\u200b-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
async function page(t) { return (await get(WP('en', 'prop=extracts&explaintext=1&redirects=1&titles=' + encodeURIComponent(t)))).query?.pages?.[0]?.extract || ''; }
function part(text) { // the intro, then the sections about character; without those, everything except reviews and lists
  const bits = text.split(/^(={2,4})\s*(.+?)\s*\1\s*$/m), own = [], rest = []; for (let i = 1; i + 1 < bits.length; i += 3) (/personalit|characteri[sz]|characteristics|traits|temperament|attributes/i.test(bits[i + 1]) ? own : /recept|reference|link|develop|creation|award|legacy|merch|cast|see also|note|adapt|concept|design|music|appearances|critic|in other/i.test(bits[i + 1]) ? [] : rest).push(bits[i + 2] || '');
  return [bits[0], ...(own.length ? own : rest)];
}
const roma = (s) => plain(s).replace(/ou|oo/g, 'o').replace(/uu/g, 'u');
function cut(text, name) { // a page about the whole title: only the paragraphs about this person, their own section first
  const ws = roma(name).split(' ').filter((w) => w.length > 2), first = ws[0] || roma(name), has = (t, w) => (' ' + roma(t) + ' ').includes(' ' + w + ' ');
  const bits = text.split(/^(={2,6})\s*(.+?)\s*\1\s*$/m), own = [], other = []; for (let i = 0; i < bits.length; i += 3) { const head = i ? bits[i - 1] : '', t = bits[i] || ''; if (/recept|reference|link|develop|award|merch|see also|note|music|volumes|episodes|chapters|staff/i.test(head)) continue; if (head && ws.length && ws.every((w) => has(head, w))) own.push(t); else other.push(...t.split('\n').filter((x) => x.length > 40 && has(x, first))); }
  return [...own, ...other].join(' ').replace(/\s+/g, ' ').trim().slice(0, 9000);
}
const base = (t) => bare(String(t || '').split(/[:(]| - /)[0]);
async function fromWiki(c) { // -> [start, rest] of what Wikipedia says about somebody. Costs one or two requests.
  if (c.wiki) { const t = await page(c.wiki); if (score(c.name, [t.slice(0, 600)]) > 0.8) return part(t); const p = cut(t, c.name); if (p.length > 300) return ['', p]; }
  const d = (await get(WP('en', 'prop=extracts&explaintext=1&redirects=1&titles=' + encodeURIComponent(c.name)))).query?.pages?.[0], t = d?.extract || '', right = !c.from || (' ' + plain(d?.title + ' ' + t) + ' ').includes(' ' + base(c.from) + ' ');
  if (t && right) { if (alike(c.name, d.title)) return part(t); const p = cut(t, c.name); if (p.length > 300) return ['', p]; }
  if (!c.from) return []; const p = cut(await page(c.from), c.name); return p.length > 120 ? ['', p] : [];
}
// -> { facts: the best sentences, page: longer text that the person's own AI can boil down to habits, by: where it is from, img }
async function learn(c) {
  if (/^own:/.test(c.id)) return { facts: '', page: '', by: [] };
  let raw = c.text || '', img = '';
  if (!raw && /^anilist:/.test(c.id)) try { const x = (await ask(`query($i:Int){Character(id:$i){${CH}}}`, { i: +c.id.slice(8) })).data?.Character; raw = x?.description || ''; img = /default\.jpg$/.test(x?.image?.large || '') ? '' : x?.image?.large || ''; } catch { /* Wikipedia may still know them */ }
  const text = trim(raw), full = strip(raw).replace(/\s+/g, ' ').trim(), by = full.length > 60 ? ['AniList'] : []; if (full.length > 700 && text.length >= 200) return { facts: text, page: full.slice(0, 6000), by, img };
  try {
    const bits = await fromWiki(c); if (!bits.length) return { facts: text || c.hint || '', page: full, by, img };
    const extra = trim(bits.slice(1).join(' '), 330), start = trim(bits[0], extra ? 160 : 420);
    return { facts: text.length >= 200 ? text : [text, start, extra].filter(Boolean).join(' ').slice(0, 520), page: [full, ...bits].join(' ').replace(/\s+/g, ' ').trim().slice(0, 12000), by: [...by, 'Wikipedia'], img };
  } catch (e) { if (e.why === 'busy') throw e; return { facts: text || c.hint || '', page: full, by, img }; } // no facts is fine: the AI looks them up itself, or works with the person's own words
}
const facts = async (c) => (await learn(c)).facts;
const setContact = (m) => { contact = /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i.test(m) && /^[\x21-\x7e]+$/.test(m) ? m : ''; for (const k in rest) if (/wiki/.test(k)) delete rest[k]; return !!contact; };
return { fromOf, setContact, searchAnime, searchScreen, popular, learn, facts, setKnown, known, cut, trim, score, Trouble, _net: (f) => { net = f; cache.clear(); for (const k in rest) delete rest[k]; } };
});
