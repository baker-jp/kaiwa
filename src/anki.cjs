'use strict';
// Sitting next to the user while the user does Anki. It looks on by itself, and presses something only when the user has just said so (order). No the AI involved.
const URL_ = process.env.KAIWA_ANKI || 'http://127.0.0.1:8765';
const strip = (s) =>
  String(s || '')
    .replace(/<rt>.*?<\/rt>/g, '')
    .replace(/<(?:style|script)[\s\S]*?<\/(?:style|script)>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[sound:[^\]]*\]/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const plain = (s) => s.replace(/[^ぁ-んァ-ヶー一-龯々A-Za-z0-9]/g, ''),
  hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const field = (f, res) => {
  for (const re of res)
    for (const k of Object.keys(f))
      if (re.test(k)) {
        const v = strip(f[k]?.value ?? f[k]);
        if (v) return v;
      }
  return '';
};
const ABOUT =
  /(この|今の|さっきの|その)(単語|言葉|カード|漢字|やつ|例文|文)|意味|読み方|何て読む|なんて読む|使い方|例文|違い|覚え方|覚えられない|どう使う|思い出せない|何だっけ|なんだっけ/;
class Anki {
  constructor({ say, mood, free, now = Date.now, rand = Math.random, gap = () => 200e3 }) {
    Object.assign(this, { say, mood, free, now, rand, gap });
    this.up = false;
    this.card = null;
    this.last = null;
    this.said = 0;
    this.clear();
  }
  clear() {
    this.t0 = 0;
    this.n0 = this.n = 0;
    this.streak = 0;
    this.marks = [];
    this.fails = new Map();
    this.names = new Map();
    this.told = 0;
    this.toldN = null;
    this.guess = null;
    this.once = new Set();
    this.scope = null;
    this.left = null;
    this.total = 0;
    this.active = 0;
    this.wait = null;
  }
  async ask(action, params) {
    try {
      const r = await fetch(URL_, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, version: 6, params }),
          signal: AbortSignal.timeout(2500),
        }),
        j = await r.json();
      return j.error ? null : j.result;
    } catch (e) {
      if (!/abort|timeout/i.test(String(e))) throw e;
      return null;
    }
  }
  start() {
    if (this.on) return;
    this.on = true;
    const loop = (this.loop = async () => {
      if (!this.on) return;
      let next = 1200;
      try {
        await this.tick();
        this.up = true;
      } catch {
        this.up = false;
        this.card = null;
        next = 6000;
      }
      this.timer = setTimeout(loop, next);
      this.timer.unref?.();
    });
    loop();
  }
  stop() {
    this.on = false;
    clearTimeout(this.timer);
  }
  /* ---- the user's voice on the buttons ---- */
  async press(action, params) {
    try {
      const r = await fetch(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, version: 6, params }),
        signal: AbortSignal.timeout(8000),
      });
      return !(await r.json()).error;
    } catch {
      return false;
    }
  }
  mark() {
    this.at = this.card
      ? this.ask('guiCurrentCard').then(
          (c) => c?.cardId || 0,
          () => 0,
        )
      : null;
  } // which card was open when the user started talking
  live() {
    return !!this.card && this.now() - Math.max(this.active, this.card.at) < 15 * 60e3;
  }
  async order(w) {
    // → 'ok', 'flip', 'none' (nothing to do) or 'no' (Anki refused)
    try {
      if (w.do === 'start') {
        const c = await this.ask('guiCurrentCard');
        if (c?.cardId) return 'already';
        const deck = this.scope || this.deck;
        if (!deck) return 'nodeck';
        return (await this.ask('guiDeckReview', { name: deck })) === false ? 'no' : 'ok';
      }
      if (w.do === 'sync') return (await this.press('sync')) ? 'ok' : 'no';
      if (w.do === 'stop') {
        this.scope && (this.deck = this.scope);
        return (await this.press('guiDeckBrowser')) ? 'ok' : 'no';
      }
      if (w.do === 'undo') {
        const s = this.held;
        this.held = null;
        if (s && this.now() - s.at < 60e3) {
          const y = s.back ? (await s.back()) !== null : await this.press('unsuspend', { cards: [s.id] });
          this.kick();
          return y ? 'ok' : 'no';
        }
        if (!this.n || this.n <= this.n0) return 'none';
        const r = await this.ask('guiUndo');
        if (!r) return 'no';
        this.undone = this.now();
        this.guess = null;
        this.marks.pop();
        this.streak = 0;
        this.n = Math.max(this.n0, this.n - 1);
        this.card = null;
        this.kick();
        return 'ok';
      }
      const at = this.at;
      this.at = null;
      const c = await this.ask('guiCurrentCard');
      if (!c?.cardId) return 'none';
      const from = at && (await at);
      if (from && from !== c.cardId) return 'late'; // the card changed while the user was talking: that word was not for this one
      if (w.do === 'audio') return (await this.ask('guiPlayAudio')) ? 'ok' : 'no';
      if (w.do === 'skip') {
        if (!(await this.press('suspend', { cards: [c.cardId] }))) return 'no';
        this.held = { id: c.cardId, at: this.now() };
        await this.ask('guiDeckReview', { name: c.deckName && this.scope ? this.scope : c.deckName });
        this.kick();
        return 'ok';
      }
      if (w.do === 'flip') {
        this.guess = null;
        return (await this.ask('guiShowAnswer')) ? 'flip' : 'no';
      }
      const g = this.guess?.id === c.cardId ? this.guess.ease : 0,
        ease = w.next && g ? g : w.ease,
        n = c.buttons?.length || 4,
        press = n === 4 ? ease : ease === 1 ? 1 : n === 3 ? Math.max(2, ease - 1) : 2;
      if ((await this.ask('guiAnswerCard', { ease: press })) === true) {
        this.guess = null;
        this.kick();
        return 'ok';
      } // refused while the answer is hidden
      if (!(await this.ask('guiShowAnswer'))) return 'no';
      this.guess = { id: c.cardId, ease: w.next ? 0 : w.ease };
      return 'flip'; // the user always sees the answer before it counts
    } catch {
      this.up = false;
      return 'none';
    }
  }
  kick() {
    if (!this.on) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.loop(), 120);
    this.timer.unref?.();
  }
  /* ---- now and then, something real for the AI ---- */
  story() {
    // null, or how it is going; the AI turns it into one short remark
    const t = this.now(),
      P = { lots: [12, 15], some: [25, 25] }[this.mood?.()];
    if (
      !P ||
      !this.live() ||
      !this.t0 ||
      t - (this.told || this.t0) < P[0] * 60e3 ||
      this.n - (this.toldN ?? this.n0) < P[1] ||
      t - this.said < 25e3 ||
      t - this.card.at > 40e3 ||
      this.wait
    )
      return null;
    this.told = t;
    this.toldN = this.n;
    this.said = t;
    const bad = [...this.names]
        .filter(([, v]) => v.bad > 1 && !v.got)
        .map(([w]) => w)
        .slice(-3),
      got = [...this.names].filter(([, v]) => v.got && !v.said).slice(-2);
    for (const [, v] of got) v.said = true;
    const l = this.marks.slice(-20),
      r = l.length ? l.filter(Boolean).length / l.length : 1;
    return `相手は単語カードを続けている。今日${this.n}枚${this.left == null ? '' : `、残り${this.left}枚`}、始めてから${Math.round((t - this.t0) / 60e3)}分。最近は${r > 0.9 ? 'とても調子がいい' : r > 0.75 ? 'いつも通り' : 'まちがいが多め'}${bad.length ? `。何度も間違えている言葉：${bad.join('、')}` : ''}${got.length ? `。やっと覚えた言葉：${got.map(([w]) => w).join('、')}` : ''}`;
  }
  busy() {
    return !!this.card && this.now() - this.active < 4 * 60e3;
  } // the user is in the middle of it
  async tick() {
    const c = await this.ask('guiCurrentCard'),
      t = this.now();
    if (!c?.cardId) {
      if (this.card) {
        this.gone = this.gone || t;
        if (t - this.gone > 3500) {
          const n = this.n - this.n0;
          this.card = null;
          this.gone = 0;
          if (n >= 10) {
            await this.count();
            if (this.left === 0) this.tell('done', String(this.n), '', 3);
          }
        }
      }
      return this.flush();
    }
    this.gone = 0;
    const n = await this.ask('getNumCardsReviewedToday'),
      f = c.fields || {},
      fresh = !this.t0 || t - this.active > 15 * 60e3;
    if (fresh) {
      const back = this.t0 && this.n > this.n0;
      this.clear();
      this.t0 = this.active = t;
      this.n0 = this.n = n ?? 0;
      this.scope = c.deckName;
      await this.count();
      this.total = this.left || 0;
      this.said = 0;
      const h = new Date(t).getHours();
      this.tell(h < 4 ? 'late2' : back ? 'back' : this.left > 5 ? 'startn' : 'start', String(this.left), '', 3);
    }
    if (this.card && (this.card.id !== c.cardId || (n != null && n > this.n))) {
      const old = this.card;
      this.active = t;
      if (c.deckName && this.scope !== c.deckName) {
        const a = this.scope.split('::'),
          b = c.deckName.split('::');
        let i = 0;
        while (i < a.length && a[i] === b[i]) i++;
        if (i) this.scope = a.slice(0, i).join('::');
      }
      this.n = n ?? this.n + 1;
      const r = (await this.ask('getReviewsOfCards', { cards: [old.id] }))?.[old.id]?.at?.(-1);
      if (r && Math.abs(t - r.id) < 120e3) this.judge(old, r);
      this.card = null;
    }
    if (!this.card)
      this.card = {
        id: c.cardId,
        at: t,
        deck: c.deckName,
        word: field(f, [/^expression$/i, /^(word|vocab|vocabulary|kanji|単語|表面|front|target)/i, /./]).slice(0, 60),
        read: field(f, [/^expressionreading$/i, /reading|kana|読み/i])
          .replace(/\[[^\]]*\]/g, '')
          .replace(/ /g, '')
          .slice(0, 40),
        mean: field(f, [/maindef|gloss|mean|defin|意味|english|^back$|裏/i]).slice(0, 260),
        line: field(f, [/^sentence$|^例文$|^context$/i]).slice(0, 120),
      };
    const s = t - this.card.at;
    if (s > 45e3 && s < 100e3) this.tell('slow1', '', '', 1, 10 * 60e3);
    else if (s > 150e3 && s < 200e3) this.tell('stop1', '', '', 1, 20 * 60e3);
    this.flush();
  }
  async count() {
    if (!this.scope) return;
    const r = await this.ask('getDeckStats', { decks: [this.scope] });
    const d = (r && Object.values(r).find((x) => x.name === this.scope || this.scope.endsWith('::' + x.name))) || (r && Object.values(r)[0]);
    if (d) this.left = d.new_count + d.learn_count + d.review_count;
  }
  judge(c, r) {
    const ok = r.ease > 1,
      nm = c.word.length <= 12 && c.word ? this.names.get(c.word) || { bad: 0 } : null;
    if (nm) {
      if (!ok) nm.bad++;
      else if (nm.bad > 1) nm.got = true;
      if (nm.bad) this.names.set(c.word, nm);
    }
    const w = c.word.length <= 12 && !/\s/.test(c.word) ? c.word : '',
      y = /^[ぁ-んァ-ヶー]+$/.test(c.read) ? c.read : w,
      k = this.fails.get(c.id) || 0,
      run = this.streak;
    this.last = { ...c, ok };
    this.marks.push(ok);
    if (this.marks.length > 400) this.marks.shift();
    this.streak = ok ? run + 1 : 0;
    if (!ok) this.fails.set(c.id, k + 1);
    if (this.left != null && ok) this.left = Math.max(0, this.left - 1);
    if (this.marks.length % 10 === 0) this.count().catch(() => {});
    const done = this.n,
      l = this.marks.slice(-15),
      mins = Math.round((this.now() - this.t0) / 60e3);
    if (this.left === 10 && this.total > 20) this.tell('last10', '10', '', 2, 0, 'last10');
    else if (this.total >= 40 && this.left <= this.total / 2 && this.left > 12) this.tell('half', String(this.left), '', 2, 0, 'half');
    if (done && done % 100 === 0) this.tell('n100', String(done), '', 2, 0, 'n' + done);
    else if (done && done % 50 === 0) this.tell('n50', String(done), '', 1, 0, 'n' + done);
    if (mins >= 30 && Math.floor(mins / 30) > (this.rests || 0)) {
      this.rests = Math.floor(mins / 30);
      this.tell('rest', String(mins), '', 2);
    }
    if (ok && k >= 2 && w) this.tell('got', w, y, 1, 7 * 60e3);
    else if (!ok && k + 1 === 2 && w) this.tell('again2', w, y, 1, 8 * 60e3);
    else if (!ok && k + 1 === 4 && w) this.tell('again3', w, y, 1, 12 * 60e3);
    else if (!ok && r.lastIvl >= 60 && w) this.tell('lost', w, y, 1, 5 * 60e3);
    if (this.streak === 50) this.tell('run50', '', '', 2);
    else if (this.streak === 25) this.tell('run25', '', '', 2);
    else if (this.streak === 10) this.tell('run10', '', '', 1, 8 * 60e3);
    else if (!ok && run >= 12) this.tell('broke', '', '', 1, 8 * 60e3);
    if (l.length === 15 && l.filter((x) => !x).length >= 7) this.tell('rough', '', '', 1, 0, 'rough');
    if (ok && r.time < 1400 && this.rand() < 0.06) this.tell('quick', '', '', 0, 15 * 60e3);
  }
  tell(id, x = '', y = '', rank = 1, rest = 0, once = '') {
    // keeps only the best thing to say; a small one never comes right after another
    const t = this.now();
    if (once) {
      if (this.once.has(once)) return;
      this.once.add(once);
    }
    if (rest) {
      this.rest ||= {};
      if (t - (this.rest[id] || -1e12) < rest) return;
    }
    if (this.wait && this.wait.rank > rank && t - this.wait.at < 8000) return;
    this.wait = { id, x, y, rank, rest, at: t };
  }
  flush() {
    const w = this.wait,
      t = this.now();
    if (!w || t - w.at < 700) return;
    if (t - w.at > (w.rank > 1 ? 45e3 : 9000)) {
      this.wait = null;
      return;
    }
    const g = this.gap();
    if (!g) {
      this.wait = null;
      return;
    }
    if (t - this.said < (w.rank === 3 ? 5000 : w.rank === 2 ? g * 0.4 : g) || !this.free()) return;
    this.wait = null;
    this.said = t;
    if (w.rest) this.rest[w.id] = t;
    this.say(w.id, w.x, w.y);
  }
  rate() {
    const l = this.marks.slice(-50);
    return l.length < 5 ? null : Math.round((l.filter(Boolean).length / l.length) * 100);
  }
  hint() {
    const r = hira(this.card?.read || (/^[ぁ-んァ-ヶー]+$/.test(this.card?.word || '') ? this.card.word : ''));
    return /^[ぁ-ん]/.test(r) ? r.match(/^.[ゃゅょぁぃぅぇぉ]?/)[0] : null;
  }
  about(text) {
    // for the AI, only when the user asks about the card
    if (!this.busy() && !(this.last && this.now() - this.active < 4 * 60e3)) return '';
    const c = /(さっき|前)の/.test(text) && this.last ? this.last : this.card || this.last;
    if (!c || !(ABOUT.test(text) || (c.word.length > 1 && text.includes(c.word)))) return '';
    return `相手はいま単語カードを復習中。${c === this.card ? '今' : 'さっき'}のカード：「${c.word}」${c.read && c.read !== c.word ? `（${c.read}）` : ''}${c.mean ? ` 意味：${c.mean.slice(0, 160)}` : ''}${c.line ? ` 例文：${c.line.slice(0, 80).replace(/。$/, '')}` : ''}。聞かれたことにだけ、短く、覚えやすく答える`;
  }
  brief() {
    return this.busy() && this.n > this.n0
      ? `相手は単語カードの復習中（今日${this.n}枚${this.rate() == null ? '' : `、正解率${this.rate()}パーセント`}）`
      : '';
  }
  echo(t) {
    const a = hira(plain(t));
    if (!this.busy() || a.length < 2) return false;
    for (const c of [this.card, this.last])
      if (c)
        for (const x of [c.word, c.read, c.line]) {
          const b = hira(plain(x || ''));
          if (b && (b === a || (a.length > 3 && b.includes(a)) || (b.length > 3 && a.includes(b) && a.length < b.length * 1.4))) return true;
        }
    return false;
  } // the card's own sound in the microphone, or the user reading it aloud
}
module.exports = { Anki, strip };
