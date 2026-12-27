const labels = { name: '名前', life: '毎日の生活', heart: '性格', likes: '好きなもの・苦手なもの',
  music: '音楽の好み', talk: '話し方', past: 'これまでのこと・秘密', tie: '二人の関係', call: 'あなたの呼び方',
  way: 'こんな時は、こうする', lines: '話し方の見本（八つ）' };
const MiB = 1024 * 1024;
function read(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
export function creator(el, send, toast, refresh) {
  let fields, expressions, card, id, busy = false, files = {}, mode = 'text', source = '', link = '', trials = [];
  const root = el('div', { className: 'f character-editor' });
  const note = textContent => el('small', { textContent });
  const status = el('span', { role: 'status' });
  const button = (textContent, onclick) => el('button', { type: 'button', className: 'plain', textContent, onclick });
  function wait(value, text = '') {
    busy = value;
    status.textContent = text;
    for (const x of root.querySelectorAll('input,button,textarea,select')) x.disabled = busy;
  }
  function request(action, data = {}) {
    if (busy) return;
    wait(true, action === 'save' ? '確かめています…' : '少し待ってください…');
    if (send({ t: 'character', action, ...data }) === false) wait(false, 'つながっていません。もう一度試してください。');
  }
  function clear() {
    for (const x of Object.values(files)) URL.revokeObjectURL(x.url);
    files = {}; card = id = null; trials = [];
  }
  function pack(showTrials) {
    const group = el('details', { open: !!Object.keys(files).length }, el('summary', { textContent: '表情の絵（なくてもいい）' }),
      note('まず neutral（ふつうの顔）を入れてください。足りない表情は、その絵になります。PNG、一枚 3 MB、2048 × 2048 まで。'));
    for (const key of ['neutral', ...expressions.filter(x => x !== 'neutral')]) {
      const thumb = el('img', { width: 56, height: 56, alt: key });
      thumb.style.objectFit = 'contain';
      const input = el('input', { type: 'file', accept: 'image/png', ariaLabel: key });
      const remove = button('外す', () => {
        URL.revokeObjectURL(files[key].url); delete files[key]; input.value = ''; update(); showTrials();
      });
      function update() {
        thumb.hidden = remove.hidden = !files[key];
        if (files[key]) thumb.src = files[key].url;
        else thumb.removeAttribute('src');
      }
      input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        if (file.size > 3 * MiB || file.type !== 'image/png') {
          input.value = ''; status.textContent = '3 MB までの PNG を選んでください。'; return;
        }
        const head = await file.slice(0, 29).arrayBuffer().catch(() => null);
        if (file !== input.files[0] || !root.contains(input)) return;
        const header = head?.byteLength === 29 && new DataView(head);
        if (!header || header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a ||
            header.getUint32(16) > 2048 || header.getUint32(20) > 2048 || header.getUint8(28) !== 0) {
          input.value = ''; status.textContent = '2048 × 2048 までの PNG を選んでください。'; return;
        }
        status.textContent = '';
        if (files[key]) URL.revokeObjectURL(files[key].url);
        files[key] = { file, url: URL.createObjectURL(file) };
        update(); showTrials();
      };
      update();
      group.append(el('div', { className: 'f' }, el('b', { textContent: key }), thumb, input, remove));
    }
    return group;
  }
  async function save() {
    const rows = Object.entries(files);
    if (rows.length && !files.neutral) { status.textContent = '先に neutral の絵を入れてください。'; return; }
    if (rows.reduce((n, [,x]) => n + x.file.size, 0) > 15 * MiB) { status.textContent = '全部で 15 MB までです。'; return; }
    wait(true, '絵を用意しています…');
    try {
      const pictures = rows.length ? Object.fromEntries(await Promise.all(rows.map(async ([key, x]) => [key, await read(x.file)]))) : null;
      wait(false);
      request('save', { id, card, pictures });
    } catch { wait(false, '絵を開けませんでした。もう一度選んでください。'); }
  }
  function draw() {
    root.replaceChildren();
    if (!card) {
      const select = el('select', { ariaLabel: 'もとになるもの' },
        el('option', { value: 'text', textContent: '自分で書く、または文を貼る' }),
        el('option', { value: 'url', textContent: 'ウェブのページ' }));
      select.value = mode;
      select.onchange = () => { mode = select.value; draw(); };
      const url = mode === 'url';
      const input = url ? el('input', { type: 'text', inputMode: 'url', ariaLabel: 'ページのアドレス', placeholder: 'https://…', value: link, maxLength: 2048, oninput: e => { link = e.target.value; } }) :
        el('textarea', { rows: 5, ariaLabel: 'もとの文', placeholder: 'どんな子かを書くか、ウィキなどの文を貼ってください。', value: source, maxLength: 18000, oninput: e => { source = e.target.value; } });
      root.append(note('架空のキャラクターだけです。本当にいる人、未成年の恋人役、性的な内容は作れません。'),
        select, input, note((url ? 'そのサイトが許していれば、ページを一回だけ読みます。' : '') +
          'AIが下書きを作ります。まだ何も保存されません。'),
        button('下書きを作る', () => request('draft', url ? { url: link.trim() } : { text: source })));
    } else {
      root.append(note('下書きは、ここで直せます。保存するまでは、今の子のままです。'));
      const sample = el('div', { className: 'f' });
      for (const [key, , rows] of fields) {
        const props = { rows, maxLength: rows === 1 ? 20 : 600, value: card[key],
          oninput: e => { card[key] = e.target.value; trials = []; sample.replaceChildren(); } };
        const field = el('label', { className: 'f' }, el('b', { textContent: labels[key] }), rows === 1 ? el('input', { ...props, type: 'text' }) : el('textarea', props));
        if (key === 'lines') field.append(note('一行に「表情|せりふ」を一つ、40文字まで。表情：' + expressions.join(', ')));
        root.append(field);
      }
      function showTrials() {
        sample.replaceChildren();
        for (const [q, answer] of trials) {
          const [look, words] = answer.split('|'), picture = files[look] || files.neutral;
          const row = el('div', { className: 'character-trial' });
          if (picture) row.append(el('img', { src: picture.url, width: 64, height: 64, alt: files[look] ? look : 'neutral' }));
          row.append(el('div', {}, note(q), el('span', { textContent: words }), note(look)));
          sample.append(row);
        }
      }
      showTrials();
      root.append(button('五つ話させてみる', () => request('try', { id, card })), sample, pack(showTrials),
        note('保存の前に、AIが内容を一度確かめます。前の性格はゴミ箱に入り、7日間は戻せます。'),
        button('保存して使う', save), button('下書きを捨てる', () => request('discard')));
    }
    root.append(status);
    wait(busy);
  }
  return {
    configure(m) { busy = false; fields = m.fields; expressions = m.expressions; draw(); },
    section(group, avatars) {
      const saved = avatars.filter(a => a.expressions);
      return group('新しいキャラクターを作る', ...saved.map(a => el('div', {}, button(a.name + ' に変える', () => request('use', { id: a.id })))), root);
    },
    update(m) {
      if (m.action === 'edit') { toast(m.error); refresh(); return; }
      wait(false);
      if (m.error) { status.textContent = m.error; status.scrollIntoView({ block: 'nearest' }); return; }
      if (m.action === 'draft') { card = m.card; id = m.id; }
      if (m.trials) trials = m.trials;
      if (m.action === 'discard' || m.action === 'save') clear();
      if (m.saved) { if (m.action === 'save') source = link = ''; toast('準備ができました。'); refresh(); }
      draw();
      if (m.action === 'draft') root.scrollIntoView({ block: 'start' });
      if (m.trials) root.querySelector('.character-trial')?.scrollIntoView({ block: 'nearest' });
    }
  };
}
