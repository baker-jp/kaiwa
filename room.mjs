import { daylight } from './daylight.mjs';
import cities from './cities.cjs';

// ::before stays below the stage even when it returns from the mini window.
// The same translucent colour over both pictures gives a single wash after
// compositing. No filter, CSS animation, ticking canvas or extra Pixi pass.
const css = '.roomFade::before{content:"";position:absolute;inset:0;pointer-events:none;background:var(--nextRoom) center/cover;opacity:var(--roomMix)}';
const styled = new WeakSet();
const background = (image, color) => (color ? 'linear-gradient(' + color + ',' + color + '),' : '') + 'url("' + image.src + '")';
function paint(body, frame) {
  const { style, classList, ownerDocument: doc } = body;
  const { base, top, mix, color } = frame || {};
  style.backgroundImage = base ? background(base, color) : '';
  classList.toggle('pic', !!base);
  if (top && !styled.has(doc)) {
    const rule = doc.createElement('style');
    rule.textContent = css;
    doc.head.append(rule);
    styled.add(doc);
  }
  classList.toggle('roomFade', !!top);
  style.setProperty('--nextRoom', top ? background(top, color) : '');
  style.setProperty('--roomMix', top ? String(mix) : '');
}

function load(url) {
  const img = new Image();
  img.decoding = 'async';
  return new Promise(resolve => {
    img.onerror = () => resolve(null);
    img.onload = async () => {
      try { await img.decode?.(); } catch { /* already loaded */ }
      resolve(img);
    };
    img.src = url;
  });
}

export function room(body, avatar, refreshMini, onTime) {
  let frame, selection, lastMinute, timer, tint, revision = 0;
  const cache = new Map();
  function render(date) {
    const { scene, bg, smooth } = selection;
    const light = daylight(scene?.v || [], bg, date, smooth);
    const url = f => '/scenes/' + f + '.jpg';
    const from = light.from ? url(light.from) : bg && typeof bg !== 'string' ? '/background.jpg?' + bg : '';
    const to = light.to ? url(light.to) : '';
    const id = ++revision;
    for (const key of cache.keys()) if (key !== from && key !== to) cache.delete(key);
    const picture = key => {
      if (!key) return null;
      if (!cache.has(key)) cache.set(key, load(key));
      return cache.get(key);
    };
    const [r,g,b,a] = light.wash;
    const color = a ? 'rgba(' + [r,g,b,a / 100].join(',') + ')' : '';
    const mix = light.mix;
    Promise.all([picture(from), picture(to)]).then(([first, second]) => {
      if (id !== revision) return;
      if (from && !first) cache.delete(from);
      if (to && !second) cache.delete(to);
      const base = first || second, top = first && second;
      if (tint !== light.tint) avatar.light(tint = light.tint);
      if (frame && frame.base === base && frame.top === top && frame.color === color && frame.mix === mix) return;
      frame = { base, top, mix, color };
      paint(body, frame);
      refreshMini?.();
    });
  }
  function sync() {
    if (!selection) return;
    clearTimeout(timer);
    const pc = new Date(), now = cities.local(selection.city, pc, selection.pcZone);
    if (selection.city) onTime?.(now);
    const minute = now.getMonth() * 1440 + now.getHours() * 60 + now.getMinutes();
    if (lastMinute !== minute) {
      lastMinute = minute;
      render(now);
    }
    if (selection.city || selection.scene && !selection.scene.v.some(v => v.f === selection.bg))
      timer = setTimeout(sync, 60000 - pc.getTime() % 60000);
  }
  const refresh = () => { if (!body.ownerDocument.hidden) sync(); };
  body.ownerDocument.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', sync);
  window.addEventListener('focus', sync);
  return {
    sync,
    select(scene, bg, smooth, city, pcZone) {
      if (scene?.id === bg && scene?.v.length === 1) bg = null;
      if (selection && selection.scene === scene && selection.bg === bg && selection.smooth === smooth && selection.city === city && selection.pcZone === pcZone) return;
      selection = { scene, bg, smooth, city, pcZone };
      lastMinute = null;
      sync();
    },
    mini(target) {
      paint(target, frame);
      return !!frame?.base;
    },
    photo(g) {
      if (!frame?.base) return false;
      const { width, height } = g.canvas;
      const draw = i => {
        const k = Math.max(width / i.naturalWidth, height / i.naturalHeight);
        const w = i.naturalWidth * k, h = i.naturalHeight * k;
        g.drawImage(i, (width - w) / 2, (height - h) / 2, w, h);
      };
      g.save();
      draw(frame.base);
      if (frame.top) { g.globalAlpha = frame.mix; draw(frame.top); g.globalAlpha = 1; }
      if (frame.color) { g.fillStyle = frame.color; g.fillRect(0, 0, width, height); }
      g.restore();
      return true;
    }
  };
}
