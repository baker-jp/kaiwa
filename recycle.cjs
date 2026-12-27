'use strict';
const { Trash, conflict } = require('./trash.cjs'), C = require('./card.cjs'), A = require('./avatars.cjs');
const original = card => JSON.stringify(C.clean(card)) === JSON.stringify(C.clean(C.START));
const problem = e => e.message === 'conflict' ? 'conflict' : 'failed';

module.exports = function recycle({ data, pics, cfg, mind, habits, skills, soul, tx, memory, kept, save, changed }) {
  const bin = new Trash(data);
  mind.trash = habits.trash = skills.trash = bin;
  let shown;
  function show(result, pictures = false) {
    const list = bin.list();
    shown = JSON.stringify(list);
    tx({ t: 'trash', list, result: bin.blocked ? 'failed' : result, pictures });
  }
  const sweep = async () => {
    if (!bin.items.length) return;
    try { await bin.sweep(); } catch { return show('failed'); }
    if (shown !== JSON.stringify(bin.list())) show();
  };
  setImmediate(sweep);
  setInterval(sweep, 30 * 60e3).unref();

  function forget(m) {
    if (m.skill || m.app) {
      if (m.skill) skills.drop(m.skill);
      else skills.dropApp(m.app);
      kept();
    } else if (m.pictures) {
      const all = A.list(), model = all.find(x => x.own && x.id === m.pictures);
      if (!model) throw Error('unknown import');
      const name = model.id.split('/')[0], ids = all.filter(x => x.own && x.id.startsWith(name + '/')).map(x => x.id);
      const names = Object.fromEntries(Object.entries(cfg.avnames || {}).filter(([id]) => ids.includes(id)));
      bin.pictures(A.DIR, pics, name, ids, names);
      for (const id of ids) if (cfg.avnames) delete cfg.avnames[id];
      if (ids.includes(cfg.avatar) || !cfg.avatar) cfg.avatar = A.list()[0]?.id || null;
      if (ids.includes(cfg.avatarWas)) cfg.avatarWas = null;
      save(); changed('pictures');
    } else {
      if (m.habit) habits.drop(m.habit);
      else if (m.view) soul.unsee(m.view);
      else mind.forget(m.text, false, m.kind, m.date);
      memory();
    }
  }
  function apply(x) {
    switch (x.kind) {
      case 'fact': case 'diary':
        if (!mind.bringBack(x)) conflict();
        memory(); break;
      case 'habit':
        if (habits.list.some(h => h.say === x.name)) conflict();
        habits.list.splice(x.index, 0, x.value);
        habits.save(); memory(); break;
      case 'skill': case 'app':
        if (!skills.bringBack(x)) conflict();
        kept(); break;
      case 'character':
        if (!original(cfg.card)) conflict();
        cfg.card = C.clean(x.value);
        save(); changed('character'); break;
      case 'pictures':
        if (Object.keys(x.value.names).some(id => Object.hasOwn(cfg.avnames || {}, id))) conflict();
        bin.bringPictures(x, A.DIR, pics);
        cfg.avnames = { ...cfg.avnames, ...x.value.names };
        save(); changed('pictures'); break;
      default: throw Error('unknown item');
    }
  }
  function restore(id) {
    let result, pictures = false;
    try {
      result = bin.restore(id, x => { apply(x); pictures = x.kind === 'pictures'; }) ? 'restored' : 'empty';
    } catch (e) { result = problem(e); }
    show(result, pictures);
    return result;
  }
  function remember() {
    if (original(cfg.card)) return;
    bin.put('character', cfg.card.name, cfg.card);
    setImmediate(() => show('moved'));
  }
  return {
    show, remember,
    newest() {
      const result = restore(bin.list().find(x => x.days)?.id);
      return { say: { restored: 'うん、戻したよ。', empty: 'ゴミ箱、空だよ。', conflict: '今のがあるから、戻せなかったよ。', failed: 'ごめん、戻せなかった。' }[result], look: result === 'restored' ? 'happy' : 'neutral', miss: result !== 'restored' };
    },
    // Return false for ordinary settings updates, including after saving a reset.
    handle(m) {
      try {
        if (m.t === 'forget') {
          const n = bin.items.length;
          forget(m);
          show(bin.items.length > n ? 'moved' : 'empty', !!m.pictures);
        } else if (m.t === 'trash') {
          if (m.action === 'restore') restore(m.id);
          else if (m.action === 'purge') bin.purge(m.id).then(ok => show(ok ? 'deleted' : 'empty'), () => show('failed'));
          else show();
        } else {
          if (m.t === 'set' && m.v?.card && original(m.v.card)) remember();
          return false;
        }
      } catch (e) { show(problem(e)); }
      return true;
    }
  };
};
