'use strict';
// This readout is also the complete clipboard preview. No raw status or event objects leave the page.
module.exports = function diagnosticsPanel(el, fold, current) {
  const preview = el('pre', { translate: false, tabIndex: 0 });
  preview.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;max-height:310px;overflow:auto;background:var(--bg);padding:12px;border-radius:10px;font:12px/1.6 Consolas,monospace';
  const status = el('small', { role: 'status' });
  const button = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });
  const copy = button('診断をコピー', async () => {
    try { await navigator.clipboard.writeText(preview.textContent); status.textContent = '診断をコピーしました。'; }
    catch { status.textContent = '上の診断を選んでコピーしてください。'; }
  });
  const clear = button('履歴をクリア', () => update(true));
  const box = fold('開発者向け診断', el('div', { className: 'f ai' },
    el('small', { textContent: '直近32件をメモリ内だけに保持します。会話、画像、アドレス、アカウント情報は含みません。' }),
    preview, el('div', { className: 'seg' }, copy, clear), status));
  let timer, busy = false;
  copy.disabled = true;
  async function update(reset = false) {
    if (busy) return;
    busy = true;
    clear.disabled = true;
    try {
      const response = await fetch('/brain-service', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'diagnostics', clear: reset }), redirect: 'error', signal: AbortSignal.timeout(4000) });
      const d = await response.json(), s = current();
      const phase = ['idle','listening','thinking','speaking','phone','hearing','waiting'].includes(s.phase) ? s.phase : 'other';
      const voice = ['ready','off','loading','missing','error','failed'].includes(s.voice) ? s.voice : 'unknown';
      const lines = [
        'Kaiwa  /  Node ' + d.node + '  /  ' + d.memory + ' MiB',
        'AI ' + d.provider + (s.brain ? ' (configured)' : ' (unavailable)') + '  /  ' + (s.connected ? 'online' : 'disconnected'),
        'Phase ' + phase + '  /  Mic ' + s.mic + '  /  Voice ' + voice,
        'Uptime ' + Math.floor(d.uptime / 1000) + 's',
        '', 'Recent events · newest first'
      ];
      for (const r of d.rows) {
        lines.push(((d.uptime - r.at) / 1000).toFixed(1) + 's ago  ' + r.event + '  ' + r.detail);
        if (r.ms != null) lines.push('  ' + [r.first != null && 'first ' + r.first + 'ms', 'total ' + r.ms + 'ms',
          r.tokens != null && r.tokens + ' tokens'].filter(Boolean).join(' · '));
      }
      if (!d.rows.length) lines.push('—');
      const selected = getSelection();
      if (!selected || selected.isCollapsed || !preview.contains(selected.anchorNode) || reset) preview.textContent = lines.join('\n');
      copy.disabled = false;
      if (reset || status.dataset.failed) status.textContent = '';
      delete status.dataset.failed;
    } catch { status.dataset.failed = '1'; status.textContent = '診断を更新できませんでした。'; }
    finally { busy = false; clear.disabled = false; }
  }
  // Settings are rebuilt when the voice or language changes. Stop polling when this fold disappears.
  const observer = new IntersectionObserver(([e]) => {
    clearInterval(timer);
    if (!box.isConnected) return observer.disconnect();
    if (e.isIntersecting && box.open) { update(); timer = setInterval(update, 1500); }
  });
  observer.observe(preview);
  return box;
};
