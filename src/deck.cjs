'use strict';
// Knowing the user's Anki: which decks there are, what is waiting, which words the user keeps missing, whether a word already has a card. Looks things up freely; changes a card only when the user has just asked, never deletes one.
const D = require('./dict.cjs'),
  { strip } = require('./anki.cjs'),
  { flat, bones } = require('./hands.cjs');
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
const kana = (s) => D.hira(D.reading(String(s))).replace(/[^ぁ-んー]/g, ''),
  field = (n, ...k) => {
    for (const x of k) {
      const v = strip(n.fields?.[x]?.value);
      if (v) return v;
    }
    return '';
  };
const ALIAS = {
  listening: ['リスニング', '聴解', '聞き取り', 'メイン', '単語'],
  grammar: ['文法', 'グラマー'],
  counters: ['助数詞', 'カウンター', '数え方', '数'],
  culture: ['文化', 'カルチャー'],
  vocabulary: ['単語', '語彙', 'ボキャブラリー'],
  vocab: ['単語', '語彙'],
  kanji: ['漢字'],
  reading: ['読解', 'リーディング'],
  test: ['テスト'],
  default: ['デフォルト'],
  mining: ['マイニング'],
  core: ['コア'],
  sentences: ['例文', '文章'],
  pitch: ['アクセント', 'ピッチ'],
};
const FLAG = { 赤: 1, オレンジ: 2, 橙: 2, 緑: 3, 青: 4, ピンク: 5, 水色: 6, 紫: 7 };
class Deck {
  constructor({ anki, load, save, cfg, now = Date.now }) {
    Object.assign(this, { anki, load, save, cfg, now });
    this.decks = [];
    this.at = 0;
    this.weakL = [];
    this.weakAt = 0;
    this.nick = load('decks.json', {});
    this.quiz = null;
    this.hinted = 0;
    this.used = new Set();
  }
  ask(a, p) {
    return this.anki.ask(a, p);
  }
  async refresh(force) {
    if (!force && this.now() - this.at < 120e3 && this.decks.length) return this.decks;
    const l = await this.ask('deckNames').catch(() => null);
    if (l) {
      this.decks = l;
      this.at = this.now();
    }
    return this.decks;
  }
  short(n) {
    return n
      .split('::')
      .at(-1)
      .replace(/\s*[—–|(（-]\s.*$/, '')
      .trim();
  }
  spoken(n) {
    const s = this.short(n),
      k = s.toLowerCase(),
      one = (w) => ALIAS[w]?.[0];
    const own = Object.entries(this.nick).find(([, v]) => v === n)?.[0];
    return (
      own ||
      one(k) ||
      (/^[a-z ]+$/i.test(s) && s.split(' ').every((w) => one(w.toLowerCase()))
        ? s
            .split(' ')
            .map((w) => one(w.toLowerCase()))
            .join('')
        : s)
    );
  }
  match(text) {
    // the deck the user means, or null. Same word in either language, or the same sound.
    const t = String(text || '')
      .replace(/^(?:アンキ|私|俺|僕)の/, '')
      .replace(/(?:の)?(?:デッキ|単語帳|カード)$/, '')
      .replace(/の$/, '')
      .trim();
    if (!t || t.length > 24) return null;
    const f = flat(t);
    if (this.nick[f] && this.decks.includes(this.nick[f])) return this.nick[f];
    let best = null,
      top = 0;
    for (const d of this.decks) {
      const s = this.short(d),
        ws = s
          .toLowerCase()
          .split(/[^a-zぁ-んァ-ヶ一-龯ー]+/)
          .filter(Boolean),
        al = ws.map((w) => [w, ...(ALIAS[w] || [])].map(flat)),
        sf = flat(s),
        depth = d.split('::').length;
      let k = 0;
      if (sf === f || (al.length === 1 && al[0].includes(f)) || flat(this.spoken(d)) === f) k = 10;
      else if (al.length > 1 && al.every((a) => a.some((x) => f.includes(x)))) k = 9;
      else if (depth > 1 && d.split('::').every((p) => [p, ...(ALIAS[p.toLowerCase()] || [])].some((x) => f.includes(flat(x))))) k = 9.5;
      else if (al.some((a) => a.includes(f))) k = 5 - al.length * 0.5;
      else if (
        f.length > 2 &&
        (sf.startsWith(f) || (/[一-龯]/.test(f) && sf.includes(f)) || (/[一-龯]{2}/.test(this.short(d)) && f.includes(flat(this.short(d)))))
      )
        k = 4;
      else if (/^[ァ-ヶー]{4,}$/.test(t) && bones(t).length > 2 && bones(t) === bones(s)) k = 6;
      if (k) k -= depth * 0.3;
      if (k > top) {
        top = k;
        best = d;
      }
    }
    return best;
  }
  async stats() {
    const l = await this.refresh(),
      r = await this.ask('getDeckStats', { decks: l }).catch(() => null);
    if (!r) return [];
    const ids = (await this.ask('deckNamesAndIds').catch(() => null)) || {},
      by = Object.fromEntries(Object.entries(ids).map(([n, i]) => [i, n]));
    return Object.values(r)
      .map((x) => ({
        name: by[x.deck_id] || l.find((n) => n === x.name) || x.name,
        left: x.new_count + x.learn_count + x.review_count,
        fresh: x.new_count,
        due: x.review_count + x.learn_count,
        all: x.total_in_deck,
      }))
      .filter((x) => x.all);
  }
  async open(name) {
    this.anki.deck = name;
    this.anki.scope = null;
    return (await this.ask('guiDeckReview', { name })) !== null;
  }
  /* ---- how it is going ---- */
  async days() {
    const l = (await this.ask('getNumCardsReviewedByDay')) || [],
      m = new Map(l),
      key = (t) => {
        const d = new Date(t);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
    let run = 0,
      t = this.now() - 4 * 3600e3;
    const done = m.get(key(t)) || 0;
    if (!done) t -= 864e5;
    while (m.get(key(t))) {
      run++;
      t -= 864e5;
    }
    const week = [...Array(7)].map((_, i) => m.get(key(this.now() - 4 * 3600e3 - (i + 1) * 864e5)) || 0);
    return { today: done, run, mean: Math.round(week.reduce((a, b) => a + b, 0) / 7) };
  }
  async tomorrow() {
    const l = await this.ask('findCards', { query: 'prop:due=1' });
    return l ? l.length : null;
  }
  async words(query, n = 60) {
    const ids = ((await this.ask('findCards', { query })) || []).slice(-n);
    if (!ids.length) return [];
    const c = (await this.ask('cardsInfo', { cards: ids })) || [];
    return c
      .map((x) => ({
        id: x.cardId,
        note: x.note,
        deck: x.deckName,
        word: field(x, 'Expression', 'Pattern', 'Word', 'Front') || strip(Object.values(x.fields || {})[0]?.value),
        read: field(x, 'ExpressionReading', 'Standard').replace(/\[[^\]]*\]/g, ''),
        mean: field(x, 'MainDefinition', 'Meaning', 'Back'),
        line: field(x, 'Sentence', 'Ex1Plain'),
        lapses: x.lapses,
        ivl: x.interval,
        reps: x.reps,
      }))
      .filter((x) => x.word && x.word.length < 16);
  }
  async weak() {
    // what the user has missed this week, worst first; kept for twenty minutes
    if (this.now() - this.weakAt < 20 * 60e3 && this.weakL.length) return this.weakL;
    const l = await this.words('rated:7:1', 90),
      seen = new Set();
    this.weakL = l
      .sort((a, b) => b.lapses - a.lapses || a.ivl - b.ivl)
      .filter((x) => !seen.has(x.word) && seen.add(x.word))
      .slice(0, 30);
    this.weakAt = this.now();
    return this.weakL;
  }
  // Once in a while one of those words goes along to the AI, who may use it if it fits. Meeting a word in a real talk is worth more than another card.
  hint() {
    if (this.now() - this.hinted < 25 * 60e3 || !this.weakL.length) return '';
    const w = this.weakL.slice(0, 12).filter((x) => !this.used.has(x.word) && !/^[ぁ-ん]{1,3}$/.test(x.word))[0];
    if (!w) {
      this.used.clear();
      return '';
    }
    this.hinted = this.now();
    this.used.add(w.word);
    return `相手がまだ覚えきれていない言葉「${w.word}」。話に合うときだけ、さりげなく使う。合わなければ使わない。このことは言わない`;
  }
  async has(word) {
    // is there a card for it already?
    const e = D.look(word),
      l = [...new Set([word, e?.term].filter(Boolean))];
    for (const w of l) {
      const c = await this.words(`"Expression:${w.replace(/["*_:\\]/g, '')}"`, 5);
      if (c.length) return c.sort((a, b) => b.reps - a.reps)[0];
    }
    return null;
  }
  async known() {
    if (this.now() - (this.knownAt || 0) < 30 * 60e3) return this.knownS;
    const ids = (await this.ask('findNotes', { query: 'Expression:_* -is:new' })) || [];
    const s = new Set();
    for (let i = 0; i < ids.length; i += 1500) {
      const n = (await this.ask('notesInfo', { notes: ids.slice(i, i + 1500) })) || [];
      for (const x of n) {
        const w = field(x, 'Expression');
        if (w) s.add(w);
      }
      await zz(30);
    }
    this.knownAt = this.now();
    return (this.knownS = s);
  }
  /* ---- the card in front of the user ---- */
  async current() {
    const c = await this.ask('guiCurrentCard');
    if (!c?.cardId) return null;
    const i = (await this.ask('cardsInfo', { cards: [c.cardId] }))?.[0];
    return {
      id: c.cardId,
      note: i?.note,
      deck: c.deckName,
      word: field({ fields: c.fields }, 'Expression', 'Pattern') || strip(Object.values(c.fields || {})[0]?.value),
    };
  }
  async edit() {
    const c = await this.current();
    return c?.note ? (await this.ask('guiEditNote', { note: c.note }), c) : null;
  }
  async flag(color) {
    const c = await this.current();
    if (!c) return null;
    const n = FLAG[color] ?? 1;
    const r = await this.ask('setSpecificValueOfCard', { card: c.id, keys: ['flags'], newValues: [n] });
    if (!r) return false;
    this.anki.held = { id: c.id, at: this.now(), back: () => this.ask('setSpecificValueOfCard', { card: c.id, keys: ['flags'], newValues: [0] }) };
    return c;
  }
  async later(days) {
    const c = await this.current();
    if (!c) return null;
    if ((await this.ask('setDueDate', { cards: [c.id], days: String(days) })) == null) return false;
    this.anki.held = { id: c.id, at: this.now(), back: () => this.ask('guiUndo') };
    await this.ask('guiDeckReview', { name: this.anki.scope || c.deck });
    this.anki.kick();
    return c;
  }
  browse(query) {
    return this.ask('guiBrowse', { query });
  }
  /* ---- a little quiz with the words the user keeps missing: she gives the meaning, the user says the word ---- */
  async startQuiz(n = 5) {
    const l = (await this.weak()).filter((x) => x.mean && x.mean.length > 5 && kana(x.read || x.word)),
      pick = l
        .slice(0, 14)
        .sort(() => Math.random() - 0.5)
        .slice(0, n);
    if (pick.length < 3) return null;
    this.quiz = { l: pick, i: 0, ok: 0, tries: 0, at: this.now() };
    return this.question();
  }
  question() {
    const q = this.quiz,
      c = q.l[q.i];
    let m = c.mean.split(/(?<=。)/)[0].replace(/^[\s\d①-⑩・.、]+/, '');
    for (const w of [c.word, c.read]) if (w && w.length > 1) m = m.split(w).join('なになに');
    return m.slice(0, 80).replace(/。$/, '');
  }
  answer(text) {
    // → null: not an answer. Otherwise { r: 'ok' | 'no' | 'hint' | 'give' | 'stop', c, next, done }
    const q = this.quiz;
    if (!q) return null;
    if (this.now() - q.at > 180e3) {
      this.quiz = null;
      return null;
    }
    q.at = this.now();
    const c = q.l[q.i],
      t = String(text).replace(/[、。？！?!\s]/g, ''),
      said = kana(text),
      want = kana(c.read || c.word),
      go = (r) => {
        q.i++;
        q.tries = 0;
        const done = q.i >= q.l.length;
        if (done) this.quiz = null;
        return { r, c, done, ok: q.ok, n: q.l.length, next: done ? '' : this.question() };
      };
    if (/^(?:もう)?(?:クイズ(?:は)?)?(?:やめ(?:る|よう|たい|とく)|終わり|おしまい|もういい|ストップ)(?:にする|にしよう|よ|で|です)?$/.test(t)) {
      this.quiz = null;
      return { r: 'stop', ok: q.ok, n: q.i };
    }
    if (/^(?:ヒント|ヒント(?:を)?(?:ちょうだい|出して|お願い|くれ)|最初の文字(?:は)?)$/.test(t))
      return { r: 'hint', c, x: want.match(/^.[ゃゅょっ]?/)?.[0] || '' };
    if (said && (said.includes(want) || (want.length > 3 && near(said, want)))) {
      q.ok++;
      return go('ok');
    }
    if (
      /(わからない|分からない|わかんない|分かんない|知らない|パス|ギブ|降参|答え(?:は|教えて)|次|出てこない|思い出せない|忘れた)/.test(t) &&
      t.length < 16
    )
      return go('give');
    if (t.length > 14 || /[？?]\s*$/.test(text)) return null;
    q.tries++;
    return q.tries > 1 ? go('give') : { r: 'no', c };
  }
}
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0,
    j = 0,
    d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++d > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
}
/* The orders, tried in orders.cjs. A deck counts only when the user really has one by that name. */
const NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function parse(s, q, c) {
  const deck = c.deck || (() => null);
  let m;
  if (!c.anki) return null;
  const GO =
      '(?:を|に|、|で)?(?:開いて|ひらいて|始めて|はじめて|始めよう|始める|やろう|やる|やろっか|やりたい|しよう|する|選んで|選択して|に?切り替えて|に?変えて|に?して|に?移って|行こう|復習しよう|復習したい|復習する|スタート|出して|お願い)',
    J = (...x) => new RegExp('^(?:' + x.join('') + ')$');
  if (
    /^(?:今、?)?(?:どんな|何の|どの|なんの)デッキ(?:が|を)?(?:ある|あるの|入ってる|持ってる)(?:っけ|の)?$/.test(s) ||
    /^デッキ(?:は|って)?(?:何が|なにが|どんなのが)(?:ある|あるの|入ってる)(?:っけ|の)?$/.test(s) ||
    /^デッキ(?:の)?(?:一覧|リスト)(?:を)?(?:見せて|教えて|出して)?$/.test(s) ||
    /^(?:どの|何の)デッキが(?:まだ)?(?:残ってる|終わってない|たまってる)(?:の|っけ)?$/.test(s) ||
    /^(?:今日(?:は|の)?、?)?(?:アンキ|復習)(?:は|が|って)?(?:どれくらい|どのくらい|どれぐらい|どんだけ|あと何枚)(?:残ってる|ある|たまってる|溜まってる)(?:の|っけ)?$/.test(
      s,
    )
  )
    return { do: 'decks' };
  if (
    (m = s.match(J('(?:今日は|じゃあ|次は|やっぱり|今から|先に)?、?(?:アンキの|アンキで)?(.{1,20}?)(?:の)?(?:デッキ|単語帳)', GO))) ||
    (m = s.match(J('(?:今日は|じゃあ|次は|やっぱり|今から|先に)?、?(?:アンキの|アンキで)(.{1,20}?)', GO))) ||
    (m = s.match(J('(?:今日は|じゃあ|次は|やっぱり|今から|先に)?、?(.{1,20}?)の(?:アンキ|復習|カード)', GO)))
  ) {
    const d = deck(m[1]);
    if (d) return { do: 'deck', deck: d };
    if (/デッキ|単語帳/.test(s) && !/^(?:この|その|新しい|木|船|ウッド)/.test(m[1]) && m[1].length < 12 && !/[をがはに]/.test(m[1]))
      return { do: 'nodeckname', what: m[1] };
  }
  if (
    (m = s.match(
      /^(?:これからは?|今度から|次から)?、?(?:マイニングした)?(?:新しい)?カード(?:は|を)、?(?:これから(?:は)?、?)?(.{1,20}?)(?:の)?(?:デッキ)?に(?:入れて|作って|追加して|して|保存して|入れるようにして)$/,
    )) ||
    (m = s.match(/^マイニング(?:先|用|の)?(?:の)?(?:デッキ)?(?:を|は)、?(.{1,20}?)(?:の)?(?:デッキ)?に(?:して|変えて|設定して)$/))
  ) {
    const d = deck(m[1]);
    if (d) return { do: 'minedeck', deck: d };
  }
  if (
    (m = s.match(
      /^(?:これ|それ|今の|さっきの|この文|今の文|その文|この単語|その単語|この言葉)(?:文|単語|言葉)?(?:を|は)?、?(.{1,20}?)(?:の)?デッキ(?:に|で)(?:入れて|追加して|カードにして|マイニングして|作って|保存して)$/,
    ))
  ) {
    const d = deck(m[1]);
    if (d) return { do: 'mine', what: '', word: /単語|言葉/.test(s), deck: d };
  }
  if (
    (m = s.match(
      /^「?(.{1,14}?)」?(?:っていう(?:単語|言葉)?|って(?:いう)?(?:単語|言葉)?|という(?:単語|言葉)|の)?(?:は|って|、)*(?:もう)?(?:アンキ|カード|デッキ)(?:の?カード)?(?:に|が|は|、)?(?:もう)?(?:ある|入ってる|入れた|入れてる|あったっけ|あるっけ|作った|作ってある)(?:っけ|の|かな|か)?$/,
    )) &&
    (q || /っけ$|の$|かな$|か$/.test(s)) &&
    D.look(m[1])
  )
    return { do: 'hascard', what: m[1] };
  if (
    /^(?:最近|今週)?(?:の|、)?(?:私の|俺の)?(?:苦手な|覚えられない|よく間違える|間違えてる|間違えた|難しい)(?:単語|言葉|カード)(?:って|は|を|、)?(?:何|なに|何がある|教えて|見せて|どれ|何だっけ)(?:だっけ|かな)?$/.test(
      s,
    )
  )
    return { do: 'weak', show: /見せて/.test(s) };
  if (
    /^(?:苦手な|覚えられない|間違えた|最近の|アンキの)?(?:単語|言葉)?(?:の|で|を使って)?(?:クイズ)(?:を|、)?(?:出して|やって|やろう|して|しよう|しようよ|やりたい|お願い)$/.test(
      s,
    ) &&
    (c.busy || /単語|言葉|アンキ|苦手|間違え/.test(s))
  )
    return { do: 'quiz' };
  if (/^(?:苦手な|覚えられない|よく間違える)(?:単語|言葉)(?:を|の)?(?:練習|復習|特訓)(?:しよう|したい|する|して|させて)?$/.test(s))
    return { do: 'quiz' };
  if (
    /^(?:アンキ|復習)(?:は|って|を)?(?:、)?(?:連続(?:で)?)?何日(?:連続(?:で)?)?(?:続いてる|続けてる|やってる)?(?:の|っけ|だっけ|かな)?$/.test(s) ||
    /^(?:今)?(?:連続何日|何日連続)(?:目)?(?:だっけ|かな|なの)?$/.test(s) ||
    /^アンキの(?:調子|記録|成績)(?:は|って)?(?:どう|どんな感じ|教えて)?$/.test(s)
  )
    return { do: 'ankirun' };
  if (/^明日(?:の)?(?:は|って)?、?(?:アンキ|復習|カード)?(?:は|が|って)?、?何枚(?:くらい|ぐらい)?(?:ある|来る|くる|出る)?(?:の|かな|っけ)?$/.test(s))
    return { do: 'tomorrow' };
  if (
    /^(?:最近|今週|昨日|今日)(?:に)?(?:入れた|追加した|作った|マイニングした)(?:カード|単語|言葉)(?:を|は|って)?(?:見せて|教えて|何|何だっけ|どれ)$/.test(
      s,
    )
  )
    return { do: 'newcards', days: /今日/.test(s) ? 1 : /昨日/.test(s) ? 2 : 7 };
  if (
    (m = s.match(
      /^(?:アンキ|カード|デッキ)(?:で|から|の中から)、?「?(.{1,16}?)」?(?:っていう(?:単語|言葉|カード)?|の(?:カード|単語))?(?:を|って)?(?:検索して|探して|さがして|調べて|見せて|出して)$/,
    ))
  )
    return { do: 'cardfind', what: m[1] };
  if (c.live) {
    if (
      /^(?:この|今の|その)?カード(?:を|の)?(?:ちょっと)?(?:編集(?:して|したい|させて|画面(?:開いて|出して))?|直したい|直させて|修正したい|書き換えたい)$/.test(
        s,
      )
    )
      return { do: 'cardedit' };
    if (
      (m = s.match(
        /^(?:この|今の|その)?カード(?:に|を)?(?:、)?(赤い?|青い?|緑の?|オレンジの?|紫の?|ピンクの?|水色の?)?(?:旗|フラグ|印|目印|マーク)(?:を)?(?:つけて|付けて|立てて|つけといて|して|しといて)$/,
      ))
    )
      return { do: 'cardflag', color: (m[1] || '赤').replace(/[いの]$/, '') };
    if (
      (m = s.match(
        /^(?:この|今の|その)カード(?:を|は|、)?(?:また)?(明日|明後日|来週|([\d一二三四五六七八九十]+)日後)(?:に|は)?(?:また)?(?:出して|見せて|回して|して|見たい|やる|やりたい)$/,
      ))
    )
      return { do: 'cardlater', days: m[1] === '明日' ? 1 : m[1] === '明後日' ? 2 : m[1] === '来週' ? 7 : Math.min(60, +m[2] || NUM[m[2]] || 1) };
  }
  return null;
}
module.exports = { Deck, parse, FLAG };
