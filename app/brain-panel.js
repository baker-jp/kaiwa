'use strict';
// Keep draft values when unrelated settings refresh (voices, decks, etc.).
let panel, refresh;
module.exports = function brainPanel(el) {
  if (panel) { refresh(); return panel; }
  panel = el('div', { className: 'f ai' });
  const note = textContent => el('small', { textContent });
  const result = el('div', { role: 'status' });
  const select = el('select', { onchange: render });
  const fields = el('div');
  const button = (textContent, action) => el('button', { type: 'button', textContent, onclick: () => submit(action) });
  const actions = el('div', { className: 'seg' }, button('試す', 'test'), button('これにする', 'save'));
  const label = (text, input) => el('label', {}, text, input);
  const input = (value, placeholder = '') => el('input', { type: 'text', value, placeholder, spellcheck: false, autocomplete: 'off' });
  let view, model, small, key, url, clear;
  function render() {
    const s = view.list.find(x => x.id === select.value);
    fields.replaceChildren();
    result.textContent = '';
    if (s.id === 'claude') {
      fields.append(note('いつものつなぎ方です。このパソコンの Claude Code で話します。会話は Sonnet、軽い仕事は Haiku。'));
      return;
    }
    const local = ['studio','ollama'].includes(s.id);
    const plan = s.plan;
    fields.append(note(plan ? '会話と記憶と、見せた画面が OpenAI へ送られ、ChatGPT プランの利用枠を使います。API キーは要りません。' : local ? '先にサーバーを動かして、モデルを読みこんでください。返事が遅い時は、小さいモデルに。'
      : '会話と記憶と、見せた画面がそこへ送られます。使った分だけお金がかかります。ChatGPT Plus などの月額とは別です。'));
    url = input(s.url, 'https://example.com/v1');
    const choose = (value, same = []) => el('select', {}, ...same,
      ...[...new Set([value, ...plan.models])].filter(Boolean).map(id => el('option', { value: id, textContent: id, selected: id === value })));
    model = plan ? choose(s.model) : input(s.model, 'モデルの ID');
    small = plan ? choose(s.small, [el('option', { value: '', textContent: '上と同じ' })]) : input(s.small, '上と同じ');
    key = el('input', { type: 'password', autocomplete: 'off', spellcheck: false });
    clear = el('input', { type: 'checkbox' });
    if (s.id === 'custom') {
      fields.append(label('アドレス', url), note('https か localhost だけ。後ろに /chat/completions がつきます。'));
      url.oninput = () => { key.value = ''; hint(); };
    } else if (!plan) fields.append(note(s.url));
    function hint() {
      key.placeholder = s.hasKey && url.value === s.url && !clear.checked ? '保存してある（入れると変わる）' : 'キーを入れる';
    }
    hint();
    if (plan) {
      fields.append(account(plan));
      if (plan.problem && !plan.paused) return;
    } else fields.append(label('API キー' + (s.optional ? '（なくてもいい）' : ''), key),
      note('キーは、このパソコンの中のファイルにだけ残ります。'));
    fields.append(label('話すモデル', model),
      note('画面を見せるなら、画像が分かるモデルにしてください。'));
    const advanced = el('details', { open: !!s.small }, el('summary', { textContent: 'くわしい設定' }),
      label('軽い仕事のモデル', small), note('翻訳、記憶、節約モードで使います。' + (plan ? '' : '空なら、話すモデルと同じ。')));
    if (s.hasKey && s.optional) {
      clear.onchange = hint;
      advanced.append(el('label', {}, clear, ' 保存したキーを消す'));
    }
    if (!['chatgpt','anthropic','openrouter'].includes(s.id)) advanced.append(note('このつなぎ方では、ネットの検索は使えません。'));
    fields.append(advanced);
  }
  function account(plan) {
    const signedOut = plan.problem && !plan.paused;
    return el('div', { className: 'plan' }, el('b', { textContent: plan.problem || 'ChatGPT プランにつながっています。' }),
      plan.email ? el('small', { translate: false, textContent: plan.email }) : '',
      el('div', { className: 'seg' }, signedOut ? button('Continue with ChatGPT', 'signin') : '',
        plan.paused ? button('もう一度使う', 'retry') : '', plan.signedIn ? button('サインアウト', 'signout') : ''),
      signedOut ? '' : el('a', { href: 'https://chatgpt.com/settings/usage', target: '_blank', rel: 'noreferrer', textContent: '利用状況を見る' }));
  }
  function load(data) {
    const chosen = select.value || data.id;
    view = data;
    select.replaceChildren(...data.list.map(s => el('option', { value: s.id, selected: s.id === chosen,
      textContent: s.name + (s.id === data.id ? '（今これ）' : '') })));
    render();
  }
  async function submit(action) {
    const id = select.value;
    const body = JSON.stringify({ action, id, ...(id !== 'claude' && {
      url: url.value, model: model.value, small: small.value, key: key.value, clear: clear.checked
    }) });
    const controls = panel.querySelectorAll('select,input,button');
    controls.forEach(x => x.disabled = true);
    result.textContent = action === 'test' ? '文字と絵を試しています…' : action === 'save' ? '保存しています…' : '';
    try {
      const r = await fetch('/brain-service', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, redirect: 'error' });
      const data = await r.json();
      if (data.view) { if (key) key.value = ''; load(data.view); }
      if (data.url) window.open(data.url, '_blank', 'noopener');
      result.textContent = data.message || '変えられませんでした。';
    } catch { result.textContent = 'つながりませんでした。もう一度試してください。'; }
    finally { controls.forEach(x => x.disabled = false); }
  }
  const get = () => fetch('/brain-service', { cache: 'no-store' }).then(r => r.json());
  // A sign-in ends in another window, and the plan can reach its limit during a talk.
  refresh = () => view && get().then(data => {
    if (!select.disabled && JSON.stringify(data) !== JSON.stringify(view)) load(data);
  }).catch(() => {});
  addEventListener('focus', refresh);
  panel.append(note('読みこんでいます…'));
  get().then(data => {
    load(data);
    panel.replaceChildren(label('使うAI', select), fields, actions, result,
      note('「試す」は、短い文と絵を一つ送ります。少しだけ使用量がかかります。変えると、新しい会話から始まります。'));
    fields.oninput = () => { result.textContent = ''; };
  }).catch(() => { panel.replaceChildren(note('読みこめませんでした。')); });
  return panel;
};
