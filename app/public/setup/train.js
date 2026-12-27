// A voice of one's own: drop recordings in, name it, press one button. Used by the first setup and by the voice settings. The browser reads the files (any kind it can play) and hands plain sound to the server.
const RATE = 48000, MOST = 118, el = (t, a = {}, ...k) => { const e = Object.assign(document.createElement(t), a); e.append(...k); return e; }; // the engine takes two minutes at most
let panel = null, after = () => {};
export function trainer(done) { // one panel, wherever it is shown: what was put in stays
  after = done; if (panel) return panel;
  const clips = []; let busy = false;
  const pick = el('input', { type: 'file', multiple: true, accept: 'audio/*,video/*,.wav,.mp3,.m4a,.ogg,.flac', hidden: true });
  const drop = el('button', { type: 'button', className: 'trainDrop', onclick: () => pick.click() }, el('b', { textContent: '録音をここに入れる' }), el('small', { textContent: 'ドラッグするか、押して選ぶ。MP3、WAV など。' }));
  const list = el('div', { className: 'trainList' }), say = el('div', { className: 'trainSay' }); say.setAttribute('role', 'status');
  const name = el('input', { type: 'text', maxLength: 30, placeholder: '声の名前' }); name.setAttribute('aria-label', '声の名前');
  const bar = el('progress', { max: 1, value: 0, hidden: true }), go = el('button', { type: 'button', className: 'trainGo', textContent: '自分の声を作る', onclick: train });
  const secs = () => clips.reduce((a, c) => a + c.sec, 0);
  function hint() {
    const s = secs(), n = clips.length;
    return !n ? '' : s > MOST ? '多すぎます。使うのは最初の2分までです。' : s < 10 ? 'かなり少なめです。作れますが、あまり似ないかもしれません。' : s < 60 ? '少なめです。作れますが、1分以上あるともっと似ます。' : n > 20 ? '細かく分かれすぎています。5〜12秒の録音がおすすめです。' : 'ちょうどいい量です。';
  }
  function draw() {
    list.replaceChildren(...clips.map((c) => { const t = el('span', { textContent: c.name }), x = el('button', { type: 'button', textContent: '×', title: '外す', disabled: busy, onclick: () => { clips.splice(clips.indexOf(c), 1); say.textContent = ''; draw(); } }); t.setAttribute('translate', 'no'); return el('div', {}, t, el('small', { textContent: `${Math.round(c.sec)}秒` }), x); }));
    if (clips.length) list.append(el('p', {}, el('b', { textContent: `${clips.length}個、合わせて${Math.round(secs())}秒` }), ' ', el('small', { textContent: hint() })));
    go.disabled = busy || !clips.length; drop.disabled = name.disabled = busy;
  }
  async function add(files) {
    if (busy) return; busy = true; draw(); let bad = 0;
    for (const f of files) {
      say.textContent = '読んでいます…';
      try {
        if (f.size > 300e6) throw 0; const b = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await f.arrayBuffer()), n = Math.min(b.length, MOST * RATE), pcm = new Int16Array(n), ch = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)); let top = 0;
        for (let i = 0; i < n; i++) { let v = 0; for (const c of ch) v += c[i]; v = Math.max(-1, Math.min(1, v / ch.length)); pcm[i] = v * 32767; if (Math.abs(v) > top) top = Math.abs(v); }
        if (n < RATE * .5 || top < .003) throw 0; clips.push({ name: f.name, sec: b.duration, pcm });
      } catch { bad++; }
    }
    busy = false; say.textContent = bad ? `${bad}個は、短すぎるか、読めませんでした。` : ''; draw();
  }
  async function train() {
    if (busy || !clips.length) return; const use = []; let left = MOST * RATE; for (const c of clips) { const p = c.pcm.subarray(0, left); if (p.length < RATE * .5) break; use.push(p); left -= p.length; }
    busy = true; draw(); say.textContent = '声を作っています。1、2分かかります。'; bar.hidden = false; bar.value = 0;
    const t0 = Date.now(), need = 4000 + (MOST * RATE - left) / RATE * 700, tick = setInterval(() => { bar.value = 1 - Math.exp(-1.8 * (Date.now() - t0) / need); }, 300); let r = null;
    try { const q = await fetch('/voice-train?name=' + encodeURIComponent(name.value.trim()) + '&n=' + use.map((p) => p.length).join(), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: new Blob(use) }); r = await q.json(); } catch { r = { error: 'つながりませんでした。もう一度試してください。' }; }
    clearInterval(tick); bar.hidden = true; busy = false;
    if (r.id) { clips.length = 0; name.value = ''; say.textContent = 'できました。今、この声で話します。'; after(r.id); } else say.textContent = r.error || 'うまくいきませんでした。別の録音で試してください。';
    draw();
  }
  pick.onchange = () => { const l = [...pick.files]; pick.value = ''; add(l); };
  panel = el('div', { className: 'train' }, el('p', {}, el('small', { textContent: 'おすすめは、5〜12秒の録音を8〜12個、合わせて1〜2分。1個でも作れます。' }), ' ', el('small', { textContent: '一人だけの声で、音楽や響きがないもの。使っていい声だけを入れてください。録音はこのパソコンから出ません。' })), pick, drop, list, name, go, bar, say);
  panel.ondragover = (e) => { e.preventDefault(); e.stopPropagation(); if (!busy) drop.classList.add('over'); }; panel.ondragleave = () => drop.classList.remove('over');
  panel.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); drop.classList.remove('over'); add([...e.dataTransfer.files]); };
  draw(); return panel;
}
