const options = { off: 'なし', usd: 'ドル（API の値段）', h5: '五時間の枠の何%', d7: '週の枠の何%' };
const number = n => n > 0 && n < .0001 ? '<0.0001' : String(+n.toFixed(4));
export function usage(b) {
  const NAME = { h5: '五時間の枠', d7: '週の枠' }, plan = k => b[k] == null ? '' : NAME[k] + 'の約' + number(b[k]) + '%';
  if (b.kind === 'off') return '今日は約 $' + number(b.usd) + '（API の値段なら）' + ['h5', 'd7'].map(plan).filter(Boolean).map(x => '、' + x).join('') + '。';
  const usd = b.kind === 'usd', value = n => usd ? '$' + number(n) : number(n) + '%';
  const today = b[b.kind] == null ? '今日はまだ数字が届いていない。上限は ' + value(b.limit) + '。' : '今日は ' + value(b.limit) + ' のうち、約 ' + value(b[b.kind]) + ' を使った。';
  return today + (b.override ? '今日だけ上限なし。' : b.level === 2 ? '今は、すぐできる頼みごとだけ。' : b.level === 1 ? '今は軽いモード。' : '夜の十二時に、ゼロに戻る。');
}

export function budgetPanel(el, send) {
  let current = { kind: 'off', limit: 0, usd: 0, level: 0 }, draft;
  const change = () => send({ t: 'budget', override: !current.override });
  const resume = el('button', { type: 'button', id: 'continueToday', hidden: true, onclick: change });
  document.querySelector('#words').append(resume);
  const button = (textContent, onclick) => el('button', { type: 'button', className: 'plain', textContent, onclick });
  function refresh() {
    const info = document.querySelector('#dailyUsage'), toggle = document.querySelector('#dailyOverride');
    if (info) info.textContent = usage(current) + (current.error ? '今日の分を保存できませんでした。' : '');
    if (toggle) {
      toggle.hidden = current.kind === 'off';
      toggle.textContent = current.override ? 'また上限を使う' : '今日は上限なしで続ける';
    }
    resume.hidden = !current.level;
    resume.textContent = (current.level === 2 ? '今日の分は終わり' : '軽いモード') + '　今日は上限なしで続ける';
  }
  return {
    get level() { return current.level; },
    update(b) {
      current = b;
      refresh();
    },
    section(group) {
      const choice = draft || current;
      const kind = el('select', { ariaLabel: '上限の決め方' }, ...Object.entries(options).map(([value, textContent]) =>
        el('option', { value, textContent, selected: choice.kind === value })));
      const amount = el('input', { type: 'number', min: '0.0001', step: 'any', value: choice.limit || '', required: true });
      const unit = el('span'), note = el('small'), label = el('label', { className: 'dailyAmount' }, unit, amount);
      const apply = button('決める', () => {
        if (kind.value !== 'off' && !amount.reportValidity()) return;
        draft = null;
        send({ t: 'budget', kind: kind.value, limit: amount.valueAsNumber });
        apply.disabled = true;
      });
      apply.className = 'dailySave';
      const edit = () => {
        const money = kind.value === 'usd', off = kind.value === 'off';
        amount.max = money ? '' : '100';
        amount.placeholder = money ? '例：1.50' : '例：10';
        unit.textContent = money ? '一日のドル' : '一日の %';
        label.hidden = off;
        note.hidden = off;
        note.textContent = (money ? 'トークンから計算した、だいたいの値段です。途中の返事の分だけ、少しこえることがあります。値段が分かるのは Claude だけです。' :
          'その日の最初の数字から、どれだけ増えたかを数えます。Claude Code など、ほかで使った分も入ります。') +
          '80%で軽いモードになり、自分からあまり話しません。100%で、音楽やタイマーなど、すぐできる頼みごとだけになります。';
      };
      kind.onchange = () => {
        amount.value = kind.value === current.kind ? current.limit || '' : '';
        draft = { kind: kind.value, limit: amount.value };
        edit(); apply.disabled = false;
      };
      amount.oninput = () => { draft = { kind: kind.value, limit: amount.value }; apply.disabled = false; };
      edit(); apply.disabled = !draft;
      const toggle = button(current.override ? 'また上限を使う' : '今日は上限なしで続ける', change);
      toggle.id = 'dailyOverride'; toggle.hidden = current.kind === 'off';
      return group('一日の上限', el('div', { className: 'f' },
        el('span', { id: 'dailyUsage', role: 'status', textContent: usage(current) + (current.error ? '今日の分を保存できませんでした。' : '') }),
        toggle, kind, label, note, apply));
    }
  };
}
