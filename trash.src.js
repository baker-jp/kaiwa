const types = { character: '性格', fact: '覚えたこと', diary: '日記', skill: '作業', habit: '言い方', app: 'アプリ', pictures: '姿' };
const notices = {
  moved: 'ゴミ箱に入れました。7日間は戻せます。', restored: '元に戻しました。', deleted: '完全に消しました。',
  empty: 'もうありません。', failed: 'ゴミ箱を変えられませんでした。ファイルが使われていないか、見てください。',
  conflict: '同じものがもうあります。古い方はゴミ箱に残っています。'
};
export function trashPanel(el, send, toast) {
  let items = [];
  const button = (textContent, onclick) => el('button', { type: 'button', className: 'plain', textContent, onclick });
  return {
    update(m) {
      items = m.list;
      if (m.result) toast(notices[m.result]);
    },
    section(group) {
      return group('ゴミ箱', el('small', { textContent: items.length ? '消したものは7日間ここに残ります。「さっき消したの戻して」と、声でも戻せます。' : '空です。' }),
        ...items.map(({ kind, name, days, id }) => el('div', { className: 'trash-row' },
          el('small', { textContent: types[kind] + '　' + (days ? 'あと' + days + '日' : '期限切れ') }),
          el('div', { textContent: name }),
          ...(days ? [button('元に戻す', () => send({ t: 'trash', action: 'restore', id }))] : []),
          button('今すぐ消す', () => {
            if (confirm('「' + name + '」を完全に消しますか。もう戻せません。')) send({ t: 'trash', action: 'purge', id });
          }))));
    },
    pictures(me, avatars) {
      if (!me?.own) return [];
      const folder = me.id.split('/')[0], n = avatars.filter(x => x.own && x.id.startsWith(folder + '/')).length;
      return [button('この姿をゴミ箱に入れる', () => {
        if (n === 1 || confirm('「' + folder + '」の' + n + '体を、全部ゴミ箱に入れますか。')) send({ t: 'forget', pictures: me.id });
      })];
    }
  };
}
