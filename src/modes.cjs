'use strict';
// 集中モード, 勉強モード and so on: a few settings changed together, and all put back when the mode ends.
const BASE = {
  focus: {
    name: '集中',
    set: { chime: 'off', anki: 'off', desk: 'off', bits: false },
    quiet: true,
    tell: '相手は集中モードに入った。話しかけられた時だけ、ひとことで短く返す。自分から話を広げない',
  },
  study: {
    name: '勉強',
    set: { desk: 'off', bits: false },
    open: ['アンキ'],
    quiet: true,
    tell: '相手は勉強モードに入った。返事は短め。聞かれたら、分かりやすく教える',
  },
  watch: {
    name: '動画',
    set: { chime: 'some', desk: 'off' },
    pause: true,
    quiet: true,
    tell: '一緒に動画を見る時間になった。感想は短く、じゃまをしない',
  },
  chat: {
    name: 'おしゃべり',
    set: { chime: 'lots', desk: 'some', bits: true },
    tell: '今日はたくさん話したい気分だと言われた。自分の話もして、話を広げる',
  },
  sleep: {
    name: 'おやすみ',
    set: { chime: 'off', anki: 'off', desk: 'off', bits: false, loud: 0.55 },
    quiet: true,
    pause: true,
    tell: '相手は寝る前。声は小さめで、ゆっくり、おだやかに話す',
  },
};
class Modes {
  constructor({ load, save, cfg, keep }) {
    Object.assign(this, { load, save, cfg, keep });
    const s = load('modes.json', {});
    this.own = s.own || {};
    this.now = 'normal';
    if (s.back) {
      Object.assign(cfg, s.back);
      keep();
      this.save_(null);
    }
  } // closed in the middle of a mode: back to how the user had it
  save_(back) {
    this.back = back;
    this.save('modes.json', { own: this.own, back });
  }
  get(k) {
    return k === 'normal' ? null : { ...(BASE[k] || { name: k, set: {}, tell: `相手は「${k}モード」に入った` }), ...(this.own[k] || {}) };
  }
  names() {
    return Object.keys(this.own).filter((k) => !BASE[k]);
  }
  quiet() {
    return !!this.get(this.now)?.quiet;
  }
  leave() {
    if (this.now === 'normal') return null;
    const was = this.get(this.now);
    if (this.back) {
      for (const [k, v] of Object.entries(this.back)) if (this.cfg[k] === was.set[k]) this.cfg[k] = v;
    }
    this.now = 'normal';
    this.save_(null);
    this.keep();
    return was;
  }
  enter(k) {
    const was = this.leave(),
      m = this.get(k);
    if (!m) return { was };
    const back = {};
    for (const x of Object.keys(m.set || {})) {
      back[x] = this.cfg[x];
      this.cfg[x] = m.set[x];
    }
    this.now = k;
    this.save_(back);
    this.keep();
    return { was, m };
  }
  teach(k, w) {
    const o = (this.own[k] ||= {});
    if (w.verb === 'play') o.play = w.what;
    else
      o.open = w.what
        .split(/[、,]|と(?=[^、]{2,})/)
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 5);
    this.save_(this.back || null);
    return o;
  }
}
module.exports = { Modes, BASE };
