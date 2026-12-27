const mb = bytes => (bytes / 1e6).toFixed(1) + ' MB';
export function translationPanel(el, send) {
  let state = { active: 'off', choices: [] }, draft, box;
  const note = textContent => el('small', { textContent });
  const button = (textContent, onclick) => el('button', { type: 'button', className: 'plain', textContent, onclick });
  const change = (action, id, consent) => send({ t: 'localTranslation', action, id, consent });
  function draw() {
    if (!box) return;
    const { active, choices, loading, percent, error } = state;
    const find = id => choices.find(c => c.id === id);
    const status = find(active)?.title || '使わない（Claude）';
    box.replaceChildren(el('span', { role: 'status', textContent: '今は：' + status }));
    if (error) box.append(note(error));
    if (loading) {
      box.append(note(find(loading).title + ' を入れています　' + percent + '%'), button('やめる', () => change('cancel')));
      return;
    }
    const menu = el('select', { ariaLabel: '訳す場所' },
      el('option', { value: 'off', textContent: '使わない（Claude）' }),
      ...choices.map(c => el('option', { value: c.id, textContent: c.title + (c.installed ? '（入っている）' : '（' + mb(c.size + c.shared) + '）') })));
    menu.value = draft || active;
    menu.onchange = () => { draft = menu.value; draw(); };
    box.append(menu);
    const c = find(menu.value);
    if (!c) {
      if (active !== 'off') box.append(button('使うのをやめる', () => change('select', 'off')));
      return;
    }
    box.append(note('翻訳ボタンと英語の字幕を、Claude を使わずに、このパソコンで作ります。単語の説明は出ません。うまく訳せない時は、いつものAIに聞きます。'),
      note(c.title + '（作った人：' + c.author + '、' + c.license + '、Hugging Face の ' + c.repo + '）'));
    if (c.installed) {
      if (c.id !== active) box.append(button(c.title + ' を使う', () => change('select', c.id)));
      return;
    }
    if (c.size) box.append(note('ダウンロード：' + mb(c.size)));
    if (c.shared) box.append(note('ほかに ' + mb(c.shared) + '（python.org と PyPI の部品。二つのモデルで共通）'));
    box.append(button(mb(c.size + c.shared) + ' をダウンロードして使う', () => change('install', c.id, c.consent)));
  }
  return {
    update(next) { state = next; draft = null; draw(); },
    section() { box = el('div', { className: 'f' }); draw(); return box; }
  };
}
