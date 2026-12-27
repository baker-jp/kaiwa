// "Make your character": pick, why, make, meet. Picks stay in this browser; the program only gets them when the AI is asked.
import { h, own, post } from './wizard.js';
const WHY = { like: ['おもしろい', 'いい意味で変', '思ったことを言う', 'からかいがいがある', 'さりげなくやさしい', 'あきらめない', '落ち着いている', '弱いところがある', '何かがすごく得意'], dislike: ['うるさくてうっとうしい', '完璧すぎる', 'いい子すぎる', '声が大きい', '冷たい', 'えらそう', '文句が多い', 'うそっぽい', 'べたべたする'] };
const START = ['Violet Evergarden', 'Breaking Bad', 'Hermione Granger', '綾波レイ', 'The Office'], KIND = { Anime: 'アニメ', Manga: 'マンガ', Novel: '小説', 'TV show': 'ドラマ', Movie: '映画', Game: 'ゲーム', Book: '本', Comic: 'コミック', Fiction: '作品' };
const SRC = { anime: 'アニメとマンガ', screen: 'ドラマ、映画、ゲーム' };
const TROUBLE = { offline: 'インターネットにつながらないか、このサイトが止まっています。', slow: 'このサイトの返事がおそすぎます。', broken: 'このサイトから、読めない返事が来ました。' };
const RUN = { none: 'AIが見つかりません。「ほかのAIを使う」で作れます。', auth: 'AIにサインインしていません。サインインしてから、もう一度試してください。', limit: '使える量を使い切りました。あとで試すか、ほかのAIを使ってください。', net: 'AIの返事がおそすぎます。もう一度試してください。', fail: 'AIが途中で止まりました。もう一度試してください。', stopped: '止めました。' };
const PLAN = { Shared: '共通点', Avoid: '入れないもの', Idea: 'この人らしさ', Fault: '欠点' }, FACE = { happy: 'うれしい', laugh: '笑う', tease: 'からかう', surprised: 'びっくり', sad: 'かなしい', angry: '怒る', shy: '照れる', think: '考える', neutral: '' };
const MAIL = 'kaiwa-setup-mail', FIRST = 'kaiwa-setup-first';
let ready = null; // the search and the built-in list are only loaded by who makes a character
const sources = () => (ready ||= new Promise((ok, no) => document.head.append(h('script', { src: '/setup/sources.js', onload: ok, onerror: () => { ready = null; no(); } }))).then(async () => { try { Sources.setContact(localStorage.getItem(MAIL) || ''); } catch { /* private window */ } try { Sources.setKnown(await (await fetch('/setup/known.json')).json()); } catch { /* search works without it */ } }));
const credits = () => h('p', { class: 'su-credits' }, h('span', {}, 'キャラクターの情報：'), [['AniList', 'https://anilist.co', ''], ['Wikipedia', 'https://en.wikipedia.org', 'CC BY-SA 4.0'], ['TVmaze', 'https://www.tvmaze.com', 'CC BY-SA 4.0'], ['Wikidata', 'https://www.wikidata.org', 'CC0']].map(([t, u, l]) => own('span', {}, h('a', { href: u, target: '_blank', rel: 'noreferrer noopener' }, t), l ? ` (${l}) ` : ' ')));

export function making(C) {
  const S = () => C.S(), ja = () => C.app.cfg().ui !== 'en', $ = (s) => document.querySelector('#setup ' + s);
  let busy = null, query = '', turn = 0, timer = 0, found = {}, firsts = null, part = '', reading = 0, pasting = 0, pack = '';
  const job = new Map(), jobs = new Set(); // id -> 'text' | 'web', what is being read right now
  const letter = (c) => h('div', { class: 'su-face su-letter', 'aria-hidden': 'true', translate: 'no' }, [...(c.name || '?')][0]);
  const face = (c) => { if (!c.img) return letter(c); const i = h('img', { class: 'su-face', src: c.img, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: () => i.replaceWith(letter(c)) }); return i; };
  const pileOf = (c) => ['like', 'dislike'].find((p) => S()[p].some((x) => x.id === c.id || (c.name && x.name === c.name && x.from === c.from)));
  function put(c, pile) { // the same button again takes the character out
    const s = S(), was = pileOf(c); if (was) s[was] = s[was].filter((x) => x.id !== c.id && !(x.name === c.name && x.from === c.from));
    if (was !== pile) { if (s[pile].length >= 8) { C.toast('8人までです。先に一人はずしてください。'); if (was) s[was].push(c); return; } const mine = { id: c.id, name: c.name, native: c.native, from: c.from, kind: c.kind, img: c.img, url: c.url, src: c.src, wiki: c.wiki || '', titles: (c.titles || []).slice(0, 6), hint: c.hint || '', text: (c.text || '').slice(0, 4000), tags: [], why: c.why || '', facts: '' }; s[pile].push(mine); learn(mine); }
    C.save(); marks(); piles(); pickFoot();
  }
  async function learn(c, tries = 3) { // facts come in the background; when a source says wait, ask again later
    if (c.facts || c.page || /^own:/.test(c.id)) return; try { await sources(); const r = await Sources.learn(c); Object.assign(c, { facts: r.facts, page: r.page, by: r.by, text: '' }); if (r.img && !c.img) { c.img = r.img; piles(); } C.save(); } catch (e) { if (e.why === 'busy' && tries) setTimeout(() => learn(c, tries - 1), (e.wait + 1) * 1000); }
  }
  // The small AI turns texts into habits. Nothing on the sites: it searches the web itself.
  async function batch(list, look) {
    const parts = [], n = look ? 3 : 8, empty = []; for (let i = 0; i < list.length; i += n) parts.push(list.slice(i, i + n));
    for (const c of list) { job.set(c.id, look ? 'web' : 'text'); showHabits(c); }
    await Promise.all([0, 1].map(async () => { for (let p; (p = parts.shift());) {
      let r = null; try { r = await post('habits', { look, ja: ja(), people: p.map(({ id, name, from, page }) => ({ id, name, from, page: look ? '' : page })) }); } catch { /* the package still has the facts */ }
      for (const c of p) { const x = r?.habits?.find((y) => y.id === c.id); job.delete(c.id); if (x?.habits.length) { c.habits = x.habits; c.page = ''; if (look) c.by = ['a web search']; } else if (r?.ok) { if (look) c.none = true; else empty.push(c); } showHabits(c); } C.save(); } }));
    return empty;
  }
  function habits() {
    if (!C.info.ai) return Promise.resolve(); const all = [...S().like, ...S().dislike].filter((c) => !c.habits && !c.none && !job.has(c.id)); for (const c of all) { job.set(c.id, 'text'); showHabits(c); }
    if (all.length) { const p = (async () => { await Promise.race([Promise.all(all.map((c) => learn(c))), new Promise((r) => setTimeout(r, 5000))]); const have = all.filter((c) => (c.page || '').length > 150), not = all.filter((c) => !have.includes(c)); await Promise.all([batch(have, false).then((e) => batch(e, true)), batch(not, true)]); })().finally(() => jobs.delete(p)); jobs.add(p); }
    return Promise.all(jobs);
  }
  const tag = (c, t, theirs) => { const on = () => c.tags.includes(t), b = h('button', { class: on() ? 'on' : '', 'aria-pressed': String(on()), translate: theirs ? 'no' : null, onclick: () => { c.tags = on() ? c.tags.filter((x) => x !== t) : [...c.tags, t]; b.className = on() ? 'on' : ''; b.setAttribute('aria-pressed', String(on())); C.save(); } }, t); return b; };
  function showHabits(c) {
    const box = $(`[data-habits="${CSS.escape(c.id)}"]`); if (!box) return; const at = job.get(c.id), say = (t) => h('small', {}, t);
    box.replaceChildren(...(c.habits ? [...c.habits.map((t) => tag(c, t.replace(/[.。]$/, ''), true)), c.by?.length ? say(c.by[0] === 'a web search' ? 'ウェブ検索より' : c.by[0] === 'your text' ? 'あなたが貼った文より' : 'サイトの情報より') : ''] : at ? [say(at === 'web' ? 'ウェブで調べています…' : '読んでいます…')] : c.none ? [say('何も見つかりませんでした。自分の言葉で書くか、説明の文を貼ってください。')] : []));
  }
  function pasted(c, text) { // somebody's own text, for example from a wiki, beats everything else
    if (text.trim().length < 80) return; Object.assign(c, { page: text.replace(/\s+/g, ' ').trim().slice(0, 12000), facts: Sources.trim(text), by: ['your text'], habits: null, none: false, tags: c.tags.filter((t) => [...WHY.like, ...WHY.dislike].includes(t)) }); C.save(); habits();
  }

  // ---- 1. pick
  const marks = () => { for (const e of document.querySelectorAll('#setup .su-card[data-id]')) { const p = pileOf({ id: e.dataset.id, name: e.dataset.name, from: e.dataset.from }); e.classList.toggle('like', p === 'like'); e.classList.toggle('dislike', p === 'dislike'); e.querySelectorAll('.su-vote button').forEach((b, i) => { const on = p === (i ? 'dislike' : 'like'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); } };
  const card = (c) => h('div', { class: 'su-card', 'data-id': c.id, 'data-name': c.name, 'data-from': c.from }, face(c), h('div', { class: 'su-t' }, own('b', {}, c.name), own('span', {}, c.from), c.kind ? h('span', {}, KIND[c.kind] || c.kind) : '', c.actor && c.img ? own('span', {}, `Photo: ${c.actor}`) : ''), h('div', { class: 'su-vote' }, h('button', { class: 'up', onclick: () => put(c, 'like') }, '好き'), h('button', { class: 'down', onclick: () => put(c, 'dislike') }, '苦手')));
  const ghosts = (n) => h('div', { class: 'su-grid', 'aria-label': '探しています' }, Array.from({ length: n }, () => h('div', { class: 'su-card su-ghost' }, h('div', { class: 'su-face' }), h('div', { class: 'su-t' }, h('b', {}, '　')))));
  const ask = (q) => { const i = $('#su-q'); query = q; if (i) i.value = q; clearTimeout(timer); search(); };
  function piles() {
    const p = $('#su-piles'); if (!p) return; const one = (k, t) => h('div', { class: 'su-pile ' + k }, h('b', {}, t), S()[k].length ? S()[k].map((c) => h('button', { title: 'はずす', onclick: () => put(c, k) }, face(c), own('span', {}, c.name), h('i', { 'aria-hidden': 'true' }, '×'))) : h('small', {}, 'まだいません'));
    p.replaceChildren(one('like', '好き'), one('dislike', '苦手'));
  }
  async function search() {
    const q = query.trim(), my = ++turn; if (q.length < 2) { found = {}; return results(); }
    found = { anime: 'wait', screen: 'wait' }; results(); await sources().catch(() => {}); if (my !== turn) return;
    const go = async (k) => { let r; try { r = await (k === 'anime' ? Sources.searchAnime : Sources.searchScreen)(q); } catch (e) { r = { why: e.why || 'broken', wait: e.wait }; }
      if (my !== turn) return; found[k] = r; results();
      if (r.why === 'busy' || r.partial === 'busy') setTimeout(() => { if (my === turn && C.at() === 'pick') go(k); }, (r.wait + 1) * 1000); };
    go('anime'); go('screen');
  }
  function results() {
    const box = $('#su-found'); if (!box) return; const up = typeof Sources !== 'undefined';
    if (!found.anime) { // nothing typed yet: a few everybody knows, so the first click needs no typing
      box.replaceChildren(firsts?.length ? h('div', { class: 'su-src' }, h('h2', {}, 'よく選ばれる人'), h('div', { class: 'su-grid' }, firsts.map(card))) : firsts ? '' : ghosts(4)); marks();
      if (!firsts) try { const k = JSON.parse(localStorage.getItem(FIRST)); if (Date.now() - k.at < 6e8 && k.list.length) { firsts = k.list; return results(); } } catch { /* ask for them */ }
      if (!firsts) sources().then(() => Sources.popular()).then((l) => { firsts = l; try { localStorage.setItem(FIRST, JSON.stringify({ at: Date.now(), list: l })); } catch { /* full */ } if (!found.anime) results(); }, () => { firsts = []; if (!found.anime) $('#su-found')?.replaceChildren(h('p', { class: 'su-note' }, '今、キャラクターのリストにつながりません。下で手で足すか、次の画面で言葉だけで書けます。')); });
      return;
    }
    const known = found.anime.list ? [...found.anime.list, ...found.anime.groups.flatMap((g) => g.list)] : [], twice = (c) => known.some((k) => Sources.score(c.name, [k.name]) > 0.9 && Sources.score(k.name, [c.name]) > 0.9);
    const one = (k) => { const r = found[k], head = h('h2', {}, SRC[k]);
      const mine = up ? Sources.known(query.trim(), 14).filter((c) => (c.kind === 'Anime') === (k === 'anime')) : [];
      if (r === 'typing' || r === 'wait') return mine.length ? h('div', { class: 'su-src' }, head, h('div', { class: 'su-grid' }, mine.map(card))) : r === 'wait' ? h('div', { class: 'su-src' }, head, ghosts(3)) : null;
      if (r.why) return h('div', { class: 'su-src' }, head, mine.length ? h('div', { class: 'su-grid' }, mine.map(card)) : '', h('div', { class: 'su-note' }, h('span', {}, r.why === 'busy' ? `少し待ってと言われました。${r.wait}秒後にもう一度探します。` : TROUBLE[r.why]), r.why === 'busy' ? '' : h('button', { class: 'su-side', onclick: search }, 'もう一度')));
      const list = k === 'screen' ? r.list.filter((c) => !twice(c)) : r.list, groups = r.groups.filter((g) => g.list.length), some = r.partial && !(found.anime?.list?.length || found.anime?.groups?.length || list.length || groups.length), more = some ? h('p', { class: 'su-note' }, 'Wikipedia から返事がないので、足りない人がいるかもしれません。') : null; if (!list.length && !groups.length && !more) return null;
      return h('div', { class: 'su-src' }, head, list.length ? h('div', { class: 'su-grid' }, list.map(card)) : '', list.length ? titles(list[0], !groups.length) : '', groups.map((g) => h('div', {}, h('h3', {}, h('span', {}, g.more ? 'ほかの出演者' : '登場する人'), own('small', {}, g.title)), h('div', { class: 'su-grid' }, g.list.map(card)))), more);
    };
    const parts = ['anime', 'screen'].map(one).filter(Boolean), typing = found.anime === 'typing';
    box.replaceChildren(...(parts.length ? parts : [typing ? ghosts(4) : h('p', { class: 'su-note' }, '見つかりませんでした。つづりを確かめるか、作品の名前で探すか、下で手で足してください。')])); marks();
  }
  const titles = (c, few) => (c.titles?.length > (few ? 0 : 1) && Sources.score(query, [c.name, c.native]) > 0.85 ? h('div', { class: 'su-try' }, h('span', {}, '出ている作品'), c.titles.slice(0, 6).map((t) => own('button', { onclick: () => ask(t) }, t))) : '');
  function byHand() {
    const f = {}, inp = (k, p) => (f[k] = h('input', { type: 'text', placeholder: p, 'aria-label': p, maxLength: k === 'why' ? 300 : 80 })), add = (pile) => { const name = f.name.value.trim(); if (!name) { f.name.focus(); return C.toast('先に名前を書いてください。'); } put({ id: 'own:' + Date.now(), name, from: f.from.value.trim(), kind: '', img: '', why: f.why.value.trim(), src: 'you' }, pile); f.name.value = f.from.value = f.why.value = ''; };
    return h('details', { 'data-k': 'hand' }, h('summary', {}, '見つからない人を手で足す'), h('div', { class: 'su-panel' }, h('div', { class: 'su-ln' }, inp('name', '名前'), inp('from', 'どの作品の人か')), inp('why', 'どんな人？'), h('div', { class: 'su-ln' }, h('button', { class: 'su-side', onclick: () => add('like') }, '好きに入れる'), h('button', { class: 'su-side', onclick: () => add('dislike') }, '苦手に入れる'))));
  }
  function faster() { // optional, only for Wikipedia
    let mail = ''; try { mail = localStorage.getItem(MAIL) || ''; } catch { /* private window */ }
    const say = h('small', { role: 'status' }), f = h('input', { type: 'email', autocomplete: 'off', spellcheck: false, value: mail, placeholder: 'メールアドレス', 'aria-label': 'メールアドレス' });
    const keep = async () => { await sources(); const m = f.value.trim(), ok = Sources.setContact(m); if (m && !ok) { say.textContent = 'メールアドレスの形ではありません。'; return; } try { if (m) localStorage.setItem(MAIL, m); else localStorage.removeItem(MAIL); } catch { /* private window */ } say.textContent = m ? '保存しました。' : '消しました。'; if (found.screen?.why === 'busy') search(); };
    return h('details', {}, h('summary', {}, '検索を速くする（なくても使えます）'), h('div', { class: 'su-panel' }, h('small', {}, 'Wikipedia は、連絡先が分かると、たくさん検索させてくれます。メールはこのパソコンに残り、Wikipedia にだけ送ります。'), h('div', { class: 'su-ln' }, f, h('button', { class: 'su-side', onclick: keep }, '保存')), say));
  }
  const pickFoot = () => { if (C.at() !== 'pick') return; const s = S(), n = s.like.length + s.dislike.length; C.foot({ next: n ? '次へ' : '飛ばす', on: () => C.go('why'), hint: s.like.length && !s.dislike.length ? '苦手な人も一人いると、うまくいきます。' : '' }); };
  function pick() {
    const q = h('input', { id: 'su-q', type: 'search', value: query, placeholder: 'キャラクターか作品の名前', autocomplete: 'off', spellcheck: false, 'aria-label': 'キャラクターか作品の名前', oninput: (e) => { clearTimeout(timer); query = e.target.value; turn++; found = query.trim().length > 1 ? { anime: 'typing', screen: 'typing' } : {}; results(); timer = setTimeout(search, 900); }, onkeydown: (e) => { if (e.key === 'Enter') { clearTimeout(timer); search(); } } });
    $('.su-page').append(h('h1', { tabIndex: -1 }, '好きな人と苦手な人'), h('p', { class: 'su-lead' }, 'アニメやドラマの登場人物を選びます。二、三人ずつで十分です。'), q, h('div', { class: 'su-try' }, h('span', {}, '例'), START.map((x) => own('button', { onclick: () => ask(x) }, x))), h('div', { id: 'su-piles', class: 'su-piles' }), h('div', { id: 'su-found', 'aria-live': 'polite' }), byHand(), faster(), credits());
    piles(); sources().then(results, results); results(); pickFoot();
  }

  // ---- 2. why
  const can = () => { const s = S(); return !!(s.like.length || s.dislike.length || s.yes.trim() || s.no.trim()); };
  const whyFoot = () => C.foot(can() ? { on: () => C.go('make') } : { next: '飛ばす', on: () => { S().made = ''; C.go('done'); }, hint: '一人選ぶか、少し書くと作れます。' });
  function why() {
    const s = S(), any = s.like.length + s.dislike.length;
    const one = (p) => (c) => h('div', { class: 'su-about ' + p }, face(c), h('div', {}, h('p', {}, h('b', {}, p === 'like' ? 'どこが好き？' : 'どこが苦手？'), own('span', {}, c.name)), h('div', { class: 'su-chips' }, WHY[p].map((t) => tag(c, t))), h('div', { class: 'su-chips', 'data-habits': c.id }), h('input', { type: 'text', value: c.why, maxLength: 300, placeholder: '自分の言葉でも', 'aria-label': '自分の言葉でも', oninput: (e) => { c.why = e.target.value; C.save(); } }), h('details', {}, h('summary', {}, '説明の文を貼る'), h('textarea', { rows: 3, maxLength: 20000, placeholder: 'ウィキの「性格」の部分など', 'aria-label': '説明の文', oninput: (e) => { clearTimeout(pasting); const v = e.target.value; pasting = setTimeout(() => pasted(c, v), 700); } }))));
    const area = (k, t, p) => h('label', {}, h('b', {}, t), h('textarea', { rows: 3, value: s[k], maxLength: 1500, placeholder: p, 'data-k': k, oninput: (e) => { s[k] = e.target.value; C.save(); whyFoot(); } }));
    $('.su-page').append(h('h1', { tabIndex: -1 }, any ? 'どんなところ？' : 'どんな人と話したい？'), h('p', { class: 'su-lead' }, any ? '書かなくても大丈夫です。一人に一つ押すだけでも、ずっとよくなります。' : '少し書くだけで大丈夫です。'), h('div', { class: 'su-whys' }, s.like.map(one('like')), s.dislike.map(one('dislike'))),
      h('div', { class: 'su-two' }, area('yes', 'こういう人が好き', 'くだらないことで笑う、まちがいはまちがいと言う'), area('no', 'こういう人は苦手', '何でも賛成する、聞いていないアドバイスをする')));
    [...s.like, ...s.dislike].forEach(showHabits); habits(); whyFoot();
  }

  // ---- 3. make
  const send = (a) => a.map(({ name, native, from, kind, tags, why, facts, hint, habits }) => ({ name, native, from, kind, tags, why, habits, facts: facts || hint }));
  const input = () => { const s = S(); return { like: send(s.like), dislike: send(s.dislike), yes: s.yes, no: s.no, basics: s.basics, seed: s.seed, ja: ja(), ...(s.change && s.result ? { change: s.change.fresh ? '' : s.change.text, previous: { card: s.result.card, samples: s.result.samples } } : {}) }; };
  const seg = (opts, val, on) => { const e = h('div', { class: 'su-seg' }, opts.map(([v, t]) => h('button', { class: v === val ? 'on' : '', 'aria-pressed': String(v === val), 'data-k': v, onclick: (ev) => { on(v); for (const b of e.children) { b.className = b === ev.currentTarget ? 'on' : ''; b.setAttribute('aria-pressed', String(b === ev.currentTarget)); } } }, t))); return e; };
  async function refresh() { try { pack = (await post('package', { input: input() })).text; } catch { pack = ''; } const p = $('#su-pack'); if (p) p.textContent = pack; }
  async function copy(text, b, done = 'コピーしました') { const was = b.textContent; try { await navigator.clipboard.writeText(text); } catch { const t = h('textarea', { value: text }); $('.su-page').append(t); t.select(); document.execCommand('copy'); t.remove(); } b.textContent = done; setTimeout(() => { b.textContent = was; }, 2200); }
  const skip = () => { S().made = ''; C.go('done'); };
  function make() {
    if (busy) return waiting(); const s = S(); refresh();
    const heads = (k, t, words) => h('div', {}, h('h2', {}, t), h('div', { class: 'su-heads' }, s[k].map((c) => h('span', {}, face(c), own('i', {}, c.name)))), s[words].trim() ? own('p', { class: 'su-small' }, s[words].trim()) : s[k].length ? '' : h('p', { class: 'su-small' }, 'なし'));
    const box = h('textarea', { rows: 4, value: s.paste, placeholder: '答えを全部ここに貼る', 'aria-label': 'ほかのAIの答え', 'data-k': 'answer', oninput: (e) => { s.paste = e.target.value; C.save(); clearTimeout(reading); reading = setTimeout(check, 350); } });
    const other = h('details', { open: !C.info.ai || !!s.paste }, h('summary', {}, 'ほかのAIを使う（ChatGPT、Gemini など）'), h('div', { class: 'su-panel' }, h('div', { class: 'su-ln' }, h('button', { class: 'su-side', 'data-k': 'copy', onclick: (e) => copy(pack, e.currentTarget) }, 'AIに送る文をコピー')), h('small', {}, 'ほかのAIに貼って送り、答えをコピーして下に貼ります。'), box, h('div', { id: 'su-verdict' })));
    $('.su-page').append(h('h1', { tabIndex: -1 }, s.change ? 'もう一度作る' : '作る準備ができました'), h('p', { class: 'su-lead' }, s.change ? (s.change.fresh ? '同じ選び方から、まったく別の人を作ります。' : '同じ人を、書いたとおりに直します。') : '選んだ人たちの共通点から、新しい一人を考えます。だれかのコピーではありません。'),
      h('div', { class: 'su-two' }, heads('like', 'こういう人', 'yes'), heads('dislike', 'こうではない人', 'no')),
      h('div', { class: 'su-ln su-mid' }, seg([['woman', '女性'], ['man', '男性'], ['any', 'どちらでも']], s.basics.sex, (v) => { s.basics.sex = v; C.save(); refresh(); }), h('input', { type: 'text', maxLength: 20, value: s.basics.name, placeholder: '名前（空ならAIが決める）', 'aria-label': '名前', oninput: (e) => { s.basics.name = e.target.value; C.save(); clearTimeout(reading); reading = setTimeout(refresh, 400); } })),
      C.info.ai ? h('div', { class: 'su-ln su-mid' }, seg(C.info.use === 'claude' ? [['sonnet', 'ていねいに（Sonnet）'], ['haiku', '軽く（Haiku）']] : [['sonnet', 'ていねいに'], ['haiku', '軽く']], s.model, (v) => { s.model = v; C.save(); }), h('small', {}, '三十秒くらいかかります。')) : h('p', { class: 'su-note' }, 'AIがつながっていません。下の方法で作れます。'),
      other, h('details', {}, h('summary', {}, 'AIに送る文を見る'), h('pre', { id: 'su-pack', translate: 'no' }, pack)));
    C.foot(C.info.ai ? { next: '作る', on: run, extra: h('button', { class: 'su-quiet', 'data-k': 'skip', onclick: skip }, '飛ばす') } : { next: '飛ばす', on: skip }); if (s.paste) check();
  }
  async function check() { // a pasted answer
    const v = $('#su-verdict'), s = S(); if (!v) return; if (!s.paste.trim()) return v.replaceChildren();
    let r; try { r = await post('read', { text: s.paste, input: input(), base: s.half || undefined }); } catch { return v.replaceChildren(h('div', { class: 'su-trouble' }, h('b', {}, 'うまくいきませんでした。もう一度貼ってください。'))); }
    if (r.ok) { s.half = null; s.paste = ''; return finish(r); }
    const some = r.card && r.card.heart; v.replaceChildren(h('div', { class: 'su-trouble' }, h('b', {}, some ? 'あと少しです。' : '読めませんでした。'), h('ul', {}, r.problems.map((p) => h('li', {}, p.say))), r.ask ? h('div', { class: 'su-ln' }, h('button', { class: 'su-side', onclick: (e) => { s.half = { card: r.card, samples: r.samples, plan: r.plan, about: r.about }; s.paste = ''; C.save(); copy(r.ask, e.currentTarget, 'コピーしました。同じ会話に送ってください'); } }, '足りない所を頼む文をコピー'), some ? h('button', { class: 'su-quiet', onclick: () => { s.half = null; s.paste = ''; finish(r); } }, 'このまま使う') : '') : ''));
  }
  function waiting() {
    const tags = ['READ', 'PLAN', ...C.info.fields.map((f) => f.tag)], at = part === 'FIX' ? 99 : tags.indexOf(part === 'ABOUT' ? 'NAME' : part), say = [['READ', '選んだ人を読んでいます'], ['PLAN', '共通点を考えています'], ['NAME', '名前と暮らし'], ['HEART', '性格'], ['WAY', 'こんな時は、こうする'], ['TALK', '話し方'], ['LIKES', '好きなもの・苦手なもの'], ['PAST', 'これまでのこと']];
    const now = part === 'FIX' ? 99 : say.reduce((n, [t], i) => (tags.indexOf(t) <= Math.max(0, at) ? i : n), 0);
    $('.su-page').append(h('h1', { tabIndex: -1 }, part === 'FIX' ? '足りない所を聞いています' : '新しい人を作っています'), h('ul', { class: 'su-wait' }, say.map(([, t], i) => h('li', { class: i < now ? 'done' : i === now ? 'now' : '' }, t))));
    C.foot({ next: '', noBack: true, extra: h('button', { class: 'su-side', 'data-k': 'stop', onclick: () => busy?.abort() }, '止める') });
  }
  async function run() {
    const mine = (busy = new AbortController()); part = ''; C.draw(true); let done = null, error = '';
    try {
      await Promise.race([habits(), new Promise((r) => setTimeout(r, 25000))]); if (mine.signal.aborted) throw new DOMException('', 'AbortError');
      const r = await fetch('/setupapi/make', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: input(), model: S().model }), signal: mine.signal }), rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
      for (;;) { const { value, done: end } = await rd.read(); if (end) break; buf += value; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.part) { part = m.part; if (C.at() === 'make' && busy === mine) C.draw(); } if (m.error) error = m.say || RUN[m.error] || RUN.fail; if (m.done) done = { ...m.done, ms: m.ms, model: S().model }; } }
    } catch (e) { error = e.name === 'AbortError' ? RUN.stopped : RUN.fail; }
    if (busy !== mine) return; busy = null; if (done?.card && !done.blocked) return finish(done); if (C.at() !== 'make') return; C.draw(); C.toast(error || done?.problems?.[0]?.say || RUN.fail);
  }

  // ---- 4. meet
  function finish(r) { const s = S(); s.last = s.result && s.change ? s.result : null; s.result = { card: r.card, samples: r.samples || [], plan: r.plan || '', about: r.about || '', notes: [...(r.problems || []).map((p) => p.say), ...(r.notes || [])] }; s.change = null; C.go('meet'); }
  function meet() {
    const s = S(), r = s.result, c = r.card, name = own('h1', { tabIndex: -1, lang: 'ja' }, c.name);
    const change = h('textarea', { rows: 2, maxLength: 800, placeholder: 'もっと騒がしく、あまり甘くなく', 'aria-label': 'どこを変えたいか', 'data-k': 'change' }), again = (fresh) => { const t = change.value.trim(); if (!fresh && !t) { change.focus(); return C.toast('どこを変えたいか書いてください。'); } s.change = { text: t, fresh }; if (fresh) s.seed = Math.floor(Math.random() * 997); C.go('make'); if (C.info.ai) run(); };
    const talk = () => h('div', { class: 'su-talk', translate: 'no' }, r.samples.map((x) => [h('div', { class: 'you', lang: 'ja' }, x.you), h('div', { class: 'they' }, h('span', { lang: 'ja' }, x.ja), FACE[x.look] ? h('i', { translate: 'yes' }, ja() ? FACE[x.look] : x.look) : '', x.en && !ja() ? h('small', {}, x.en) : '')])); let bubbles = talk();
    const field = (f) => { const on = (e) => { c[f.key] = e.target.value.slice(0, f.max); if (f.key === 'name') name.textContent = c.name; if (f.key === 'lines') { const old = r.samples; r.samples = c.lines.split('\n').map((l) => l.match(/「(.+?)」\s*→\s*([a-z]+)\|(.+)/)).filter(Boolean).map((m) => ({ you: m[1], look: m[2], ja: m[3], en: old.find((o) => o.ja === m[3])?.en || '' })); const n = talk(); bubbles.replaceWith(n); bubbles = n; } C.save(); }, short = f.max <= 20;
      return h('label', {}, h('b', {}, f.ja), h(short ? 'input' : 'textarea', { ...(short ? { type: 'text' } : { rows: { way: 11, lines: 8, past: 6 }[f.key] || 3 }), value: c[f.key], maxLength: f.max, lang: 'ja', 'data-f': f.key, oninput: on })); };
    const use = async () => { let x; try { x = await post('save', { card: c }); } catch { x = {}; } if (!x.ok) return C.toast(x.say || '保存できませんでした。もう一度試してください。'); s.made = c.name; C.go('done'); };
    $('.su-page').append(name, r.about ? own('p', { class: 'su-lead' }, r.about) : '', r.notes?.length ? h('div', { class: 'su-panel' }, h('b', {}, '確かめてください'), r.notes.map((n) => h('p', {}, n))) : '', bubbles,
      h('details', {}, h('summary', {}, 'ぜんぶ読んで直す'), h('div', { class: 'su-edit' }, C.info.fields.map(field))),
      r.plan ? h('details', {}, h('summary', {}, '選んだ人から来たもの'), h('div', { class: 'su-panel', translate: 'no' }, r.plan.split('\n').map((l) => { const m = l.match(/^["“*]*([A-Z][a-z]+)["”*]*[:：]["”*]*\s*(.*)$/); return h('p', {}, m ? [h('b', { translate: 'yes' }, ja() ? PLAN[m[1]] || m[1] : m[1]), ' ', m[2]] : l); }))) : '',
      h('div', { class: 'su-panel' }, h('b', {}, 'ちょっと違う？'), change, h('div', { class: 'su-ln' }, h('button', { class: 'su-side', 'data-k': 'change-it', onclick: () => again(false) }, 'この人を直す'), h('button', { class: 'su-quiet', 'data-k': 'other', onclick: () => again(true) }, 'まったく別の人にする')), s.last ? h('button', { class: 'su-link', onclick: () => { [s.result, s.last] = [s.last, s.result]; C.save(); C.draw(true); } }, `前の人（${s.last.card.name}）に戻す`) : ''),
      credits());
    C.foot({ next: 'この人にする', on: use, extra: h('button', { class: 'su-quiet', 'data-k': 'skip', onclick: skip }, 'この人は使わない') });
  }
  const stop = () => { const b = busy; busy = null; b?.abort(); clearTimeout(timer); clearTimeout(reading); clearTimeout(pasting); turn++; };
  return { steps: { pick, why, make, meet }, stop };
}
