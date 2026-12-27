// The setup stream ends here. Only a completed set goes to the loopback handler.
export function voiceSetup({ el, capture, pause, resume, calling, refresh, toast }) {
  const box = el('dialog', { id: 'voiceSetup', ariaLabel: '声に慣れてもらう', lang: 'ja' });
  document.body.append(box);
  const text = (tag, textContent, className = '') => el(tag, { textContent, className });
  const button = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });
  const action = (...children) => el('div', { className: 'sampleActions' }, ...children);
  const message = el('p', { role: 'status', className: 'sampleStatus' });
  const privacy = '声を聞くのは、このパソコンの中だけです。残すと決めない限り、終わったら消えます。';
  let state, lines, order, step, keep, recording, busy = false;
  async function request(body) {
    if (!['127.0.0.1', 'localhost'].includes(location.hostname)) throw Error('このパソコンで開いてください。');
    const r = await fetch('/voice-sample', { method: 'POST', redirect: 'error', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await r.json();
    if (!r.ok || result.error) throw Object.assign(Error(result.error || 'もう一度録音してください。'), { retry: result.retry });
    const { lines: comparisons, ...next } = result;
    state = next;
    refresh();
    return comparisons;
  }
  function stop(discard = false) {
    const r = recording;
    if (!r) return;
    recording = null;
    clearTimeout(r.timer);
    r.close?.();
    if (discard) return;
    const line = lines[order[step]];
    if (r.frames.length < 16 || r.peak < 100) {
      draw('よく聞こえませんでした。マイクを見て、もう一度お願いします。');
      return;
    }
    line.audio = new Blob(r.frames);
    draw('録音しました。もう一度読んでも、次へ進んでもいいです。');
  }
  function leave() {
    if (busy) return;
    stop(true);
    lines = null;
    box.close();
    box.replaceChildren();
    resume();
    if (state.first) {
      state.first = false;
      request({ action: 'skip' }).catch(() => toast('保存できませんでした。'));
    }
  }
  box.oncancel = e => { e.preventDefault(); leave(); };
  function show(...children) {
    box.replaceChildren(...children);
    box.scrollTop = 0;
    if (!box.open) box.showModal();
    box.querySelector('.samplePrimary')?.focus({ preventScroll: true });
  }
  function begin() {
    if (calling()) return toast('先に電話を切ってね');
    pause();
    lines = state.prompts.map(([kind, expected]) => ({ kind, expected }));
    const home = el('select', { ariaLabel: '自分の言葉' },
      ...[['en', '英語'], ['ja', '日本語'], ['other', 'ほかの言葉']].map(([value, textContent]) => el('option', { value, textContent })));
    const target = text('small', '英語、日本語、まぜた文の順に読みます。');
    home.onchange = () => {
      target.textContent = home.value === 'other' ? '文は自分で入れてください。聞き取れるのは日本語と英語だけです。' :
        home.value === 'ja' ? '日本語、英語、まぜた文の順に読みます。' : '英語、日本語、まぜた文の順に読みます。';
    };
    keep = el('input', { type: 'checkbox' });
    const start = () => {
      order = home.value === 'ja' ? [2, 3, 0, 1, 4] : [0, 1, 2, 3, 4];
      if (home.value === 'other') for (const l of lines) if (l.kind !== 'ja') {
        if (l.kind === 'en') l.kind = 'home';
        l.expected = '';
      }
      step = 0;
      draw();
    };
    show(text('h2', 'あなたの声を聞かせてください'), text('p', '短い文を五つ、いつもの速さで読みます。聞こえた言葉と比べて、聞き取り方をあなたに合わせます。'),
      el('label', { className: 'f' }, text('b', '自分の言葉'), home, target),
      ...(!state.english ? [text('p', '英語を聞く部品がないので、日本語だけ合わせます。')] : []),
      text('p', privacy), el('label', { className: 'sampleKeep' }, keep, ' 録音をこのパソコンに残す'),
      ...(state.kept ? [text('small', '終わると、前の録音と入れかわります。')] : []),
      action(button(state.first ? 'あとで' : 'やめる', leave), button('始める', start, 'samplePrimary')));
  }
  async function record(input, meter, control, next, back) {
    if (recording) return stop();
    const r = recording = { frames: [], peak: 0 };
    input.disabled = next.disabled = back.disabled = control.disabled = true;
    message.textContent = 'マイクを開いています…';
    try {
      const close = await capture(buffer => {
        if (recording !== r) return;
        r.frames.push(buffer);
        let peak = 0;
        for (const v of new Int16Array(buffer)) peak = Math.max(peak, Math.abs(v));
        r.peak = Math.max(r.peak, peak);
        meter.value = Math.min(1, peak / 10000);
        if (r.frames.length >= 300) stop();
      });
      if (recording !== r) return close();
      r.close = close;
      r.timer = setTimeout(() => stop(), 9600);
      control.disabled = false;
      control.textContent = '止める';
      meter.hidden = false;
      message.textContent = '録音中。読み終わったら「止める」。';
    } catch {
      if (recording !== r) return;
      stop(true);
      draw('マイクを使えませんでした。');
    }
  }
  function draw(status = '') {
    const line = lines[order[step]], last = step === lines.length - 1;
    const title = { en: '英語', ja: '日本語', mix: '英語と日本語', home: '自分の言葉' }[line.kind];
    const input = el('textarea', { value: line.expected, rows: 2, maxLength: 100, ariaLabel: '読む文', placeholder: '短い文を入れてください' });
    const meter = el('meter', { ariaLabel: 'マイクの音', hidden: true, min: 0, max: 1 });
    const back = button('戻る', () => { step--; draw(); });
    back.hidden = !step;
    const next = button(last ? '比べて合わせる' : '次へ', () => { if (last) measure(); else { step++; draw(); } }, 'samplePrimary');
    next.disabled = !line.audio;
    const control = button(line.audio ? 'もう一度録音' : '録音', () => record(input, meter, control, next, back), line.audio ? '' : 'samplePrimary');
    input.oninput = () => {
      if (line.expected !== input.value) { line.audio = null; next.disabled = true; line.expected = input.value; control.textContent = '録音'; }
      control.disabled = input.value.replace(/[^\p{L}\p{N}]/gu, '').length < 3;
    };
    input.oninput();
    message.textContent = status || (line.audio ? '録音しました。' : '「録音」を押して、声に出して読んでください。');
    show(text('small', (step + 1) + ' / ' + lines.length), text('h2', title),
      text('p', '文は、録音の前に変えられます。'), input, meter, message,
      action(button('やめる', leave), back, control, next));
  }
  async function measure() {
    busy = true;
    show(text('h2', '比べています…'), text('p', 'このパソコンの中だけで比べています。'));
    try {
      const clips = await Promise.all(lines.map(async l => {
        const data = new Uint8Array(await l.audio.arrayBuffer());
        let s = '';
        for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192));
        return { expected: l.expected, pcm: btoa(s) };
      }));
      const results = await request({ action: 'measure', clips, keep: keep.checked });
      lines = null;
      show(text('h2', '終わりました'), ...summary(), text('p', state.kept ? '録音は、このパソコンに残してあります。' : '録音は消しました。'),
        el('details', {}, text('summary', '一つずつ見る'), ...results.map(l =>
          el('div', { className: 'sampleLine' }, text('b', l.expected), text('p', '前：' + (l.before || 'なし')),
            text('p', '後：' + (l.after || 'なし')), text('small', '最初に聞こえた言葉：' + (l.first || 'なし') + '（' + l.match + '% 同じ、自信 ' + l.sure + '）')))),
        action(button('もう一度', begin), button('閉じる', leave, 'samplePrimary')));
    } catch (e) {
      if (Number.isInteger(e.retry)) step = order.indexOf(e.retry);
      draw(e.message);
    } finally { busy = false; }
  }
  function summary() {
    const { profile: p, previous: old, before, after } = state.saved;
    const jp = !state.second ? '日本語は、一つの耳だけで聞きます。' : p.prefer ?
      '自信がない時は、二つ目の耳を信じます。' : '日本語は一つ目の耳で聞いて、自信がない時だけ二つ目で確かめます。';
    const en = !state.english ? '英語を聞く部品がありません。' : p.english < -.2 ?
      '英語は、少しあいまいでも受け取ります。' : p.english > -.2 ? '英語は、はっきり聞こえた時だけ受け取ります。' : '英語はいつも通りです。';
    const choice = x => x.prefer ? '二つ目' : '一つ目';
    return [text('b', '同じ言葉に聞こえた：' + before + '% → ' + after + '%'),
      text('p', jp + ' ' + en + (p.review < -.11 || p.unsure < -.25 ? 'あなたの日本語を、前より信じます。' : '')),
      el('details', {}, text('summary', 'くわしい数字'),
        ...[['日本語の確かめ', 'review'], ['英語も試す', 'unsure'], ['英語を受け取る', 'english']].map(([name, k]) => text('small', name + '：' + old[k] + ' → ' + p[k])),
        text('small', '信じる耳：' + choice(old) + ' → ' + choice(p)),
        text('small', 'ゼロに近いほど、自信があります。'))];
  }
  async function remove() {
    if (!confirm('合わせた聞き取り方と録音を消して、最初の状態に戻しますか。')) return;
    try { await request({ action: 'delete' }); toast('最初の状態に戻しました。'); } catch (e) { toast(e.message); }
  }
  return {
    get active() { return box.open; },
    update(s) { state = s; /* nothing opens by itself, it waits in the settings */ },
    section(group) {
      if (!state) return '';
      return group('声に慣れてもらう', el('div', { className: 'f voiceSummary' },
        ...(state.saved ? summary() : [text('p', '短い文を五つ読むと、聞き取り方をあなたの声に合わせます。一分くらい。')]),
        ...(state.kept ? [text('small', '録音は、このパソコンに残してあります。')] : []),
        action(button(state.saved ? 'もう一度合わせる' : '声を合わせる', begin, 'samplePrimary'),
          ...(state.saved || state.kept ? [button('最初の状態に戻す', remove)] : []))));
    }
  };
}
