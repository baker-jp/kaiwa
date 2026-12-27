// Declarative controls only. Plugin code never runs in the page.
let current = { list: [] };
export function updatePlugins(message) { current = message; }
export function pluginPanel(el, group, div, send, builtIn = []) { // builtIn: extras that belong to the program itself
  const note = textContent => el('small', { textContent });
  const rows = current.list.map(p => {
    if (p.invalid) return div(p.id, note(p.reason));
    const change = data => send({ t: 'plugin', id: p.id, revision: p.revision, ...data });
    const status = p.on ? p.ready ? '動いている' : '始めています…' : '切ってある';
    const row = div(`${p.name}（${status}）`, note(p.description),
      ...p.access.map(note));
    for (const a of p.actions) {
      if (a.phrase) row.append(note(`「${a.phrase}」で動く`));
      if (a.ai) row.append(note(`AIが自分で使う：${a.ai}`));
    }
    if (p.reason) row.append(note(p.reason));
    row.append(el('button', { type: 'button', className: 'plain', textContent: p.on ? 'オフにする' : '信用して使う', onclick: () => change({ on: !p.on }) }));
    if (p.fields.length) {
      const controls = new Map(), advanced = el('details', { className: 'skill' }, el('summary', { textContent: '設定' }));
      for (const { name, label, type } of p.fields) {
        const input = el('input', type === 'password'
          ? { type, maxLength: 2048, autocomplete: 'off', value: '', placeholder: p.values[name] ? '保存済み' : '入力してください' }
          : { type, maxLength: 100, [type === 'checkbox' ? 'checked' : 'value']: p.values[name] });
        controls.set(name, input);
        advanced.append(el('label', { className: 'f' }, el('b', { textContent: label }), input));
      }
      const secrets = [...controls.values()].filter(x => x.type === 'password');
      if (secrets.length) {
        advanced.append(note('秘密の欄は一緒に入れてください。全部空なら変わりません。このパソコンに暗号化せずに保存します。'));
        for (const input of secrets) input.oninput = () => {
          const editing = secrets.some(x => x.value.trim());
          for (const field of secrets) field.setCustomValidity(editing && !field.value.trim() ? '秘密の欄は全部入れてください。' : '');
        };
        advanced.append(el('button', { type: 'button', className: 'plain', textContent: '保存した秘密の情報を消す', onclick: () =>
          change({ values: { ...p.values, ...Object.fromEntries(p.fields.filter(f => f.type === 'password').map(f => [f.name, ''])), clear: true } }) }));
      }
      advanced.append(el('button', { type: 'button', className: 'plain', textContent: '保存', onclick: () => {
        const values = {};
        for (const [key, input] of controls) {
          if (!input.reportValidity()) return;
          values[key] = input.type === 'checkbox' ? input.checked : input.value.trim();
        }
        change({ values });
      } }));
      if (p.details?.length) {
        advanced.append(note(p.details[0]));
        if (p.details.length > 1) advanced.append(el('details', {}, el('summary', { textContent: '見つかった機器' }),
          ...p.details.slice(1).map(note)));
      }
      row.append(advanced);
    }
    return row;
  });
  return group('追加の機能（プラグイン）', ...builtIn, div('信用できるものだけ使ってください', note('プラグインは、ふつうのプログラムと同じで、ファイルもネットも使えます。'),
    el('button', { type: 'button', className: 'plain', textContent: 'フォルダーを開く', onclick: () => send({ t: 'pluginbox' }) }), note('自分のプラグインは、このフォルダーに入れて、起動し直すと出ます。')),
    ...(current.error ? [div(current.error)] : []), ...rows);
}
