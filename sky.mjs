// One transparent, low-resolution layer between the room and the avatar.
export function weatherLayer(stage) {
  const main = stage.ownerDocument;
  let doc, canvas, ctx, kind = null, observer, timer, raf, previous, slowUntil = 0, dots, haze, reduced;
  let visible = [true, true];

  function stop() {
    clearTimeout(timer);
    if (raf != null) doc.defaultView?.cancelAnimationFrame(raf);
    raf = timer = null;
  }
  function resize() {
    const w = doc.defaultView;
    const k = Math.min(1, 480 / Math.max(w.innerWidth,w.innerHeight));
    canvas.width = Math.max(1, Math.round(w.innerWidth*k));
    canvas.height = Math.max(1, Math.round(w.innerHeight*k));
    const r = canvas.width * .44;
    haze = ctx.createRadialGradient(0,0,0,0,0,r);
    haze.addColorStop(0, 'rgba(120,140,168,.25)');
    haze.addColorStop(1, 'rgba(120,140,168,0)');
    resume();
  }
  function paint(t, low) {
    const g = ctx, w = canvas.width, h = canvas.height;
    g.clearRect(0,0,w,h);
    const storm = kind === 'thunder', cloud = kind === 'clouds';
    g.fillStyle = storm ? 'rgba(28,38,75,.19)' : 'rgba(80,103,140,.075)';
    g.fillRect(0,0,w,h);
    if (cloud || storm) {
      g.fillStyle = haze;
      g.save();
      g.scale(1,.55);
      for (let i=0; i<(low ? 3 : 6); i++) {
        const x = w * ((i * .37 + t * .009) % 2 - .5), y = h * (.05 + i % 3 * .16);
        g.translate(x,y);
        g.fillRect(-w/2,-w/2,w,w);
        g.translate(-x,-y);
      }
      g.restore();
      if (cloud) return;
      // A distant glow with a slow rise and fall, never a strobe.
      const glow = Math.max(0, Math.sin(t * .48)) ** 10;
      g.fillStyle = 'rgba(208,219,255,' + glow * .12 + ')';
      g.fillRect(0,0,w,h);
    }
    const snow = kind === 'snow';
    const count = (low ? 18 : 46) + (storm && !low ? 14 : 0);
    g.beginPath();
    for (let i=0; i<count; i++) {
      const [u,v,k] = dots[i];
      const y = (v + t * k * (snow ? .10 : .85)) % 1 * (h+20) - 10;
      const x = (u + t * (snow ? .02 : .11) + .04 * Math.sin(t + i)) % 1 * w;
      if (snow) {
        g.moveTo(x + k,y);
        g.arc(x,y,k,0,Math.PI*2);
      } else {
        g.moveTo(x,y);
        g.lineTo(x + k * 1.4, y + k * 8);
      }
    }
    if (snow) { g.fillStyle = 'rgba(248,252,255,.66)'; g.fill(); }
    else { g.strokeStyle = 'rgba(209,230,252,.38)'; g.lineWidth = .72; g.stroke(); }
  }
  function frame(now) {
    raf = null;
    if (!doc || doc.hidden) return;
    const gap = previous == null ? 0 : now - previous;
    const cloud = kind === 'clouds';
    if (previous != null && gap < 1000/30) { raf = doc.defaultView.requestAnimationFrame(frame); return; }
    const budget = cloud ? 230 : 64;
    if (gap > budget + (now < slowUntil ? cloud ? 130 : 86 : 0)) slowUntil = now + 5000;
    previous = now;
    const low = now < slowUntil;
    paint(now/1000, low);
    if (!reduced.matches) {
      timer = setTimeout(() => {
        if (doc.defaultView && !doc.hidden) raf = doc.defaultView.requestAnimationFrame(frame);
      }, cloud ? low ? 270 : 145 : low ? 90 : 26);
    }
  }
  function resume() {
    stop();
    if (doc?.defaultView && !doc.hidden && visible[doc === main ? 0 : 1]) raf = doc.defaultView.requestAnimationFrame(frame);
  }
  function mount() {
    stop();
    doc?.removeEventListener('visibilitychange',resume);
    doc?.defaultView?.removeEventListener('resize',resize);
    doc = null;
    canvas?.remove();
    if (!kind || stage.parentNode !== stage.ownerDocument.body) return;
    doc = stage.ownerDocument;
    previous = null;
    reduced = doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
    doc.body.insertBefore(canvas,stage);
    doc.addEventListener('visibilitychange',resume);
    doc.defaultView.addEventListener('resize',resize);
    resize();
  }
  return {
    visibility({ mini, shown }) {
      visible[mini ? 1 : 0] = shown;
      if (doc && mini === (doc !== main)) resume();
    },
    show(next) {
      const value = ['snow','rain','thunder','clouds'].includes(next) ? next : null;
      if (kind === value) return;
      kind = value;
      if (kind && !canvas) {
        canvas = main.createElement('canvas');
        canvas.setAttribute('aria-hidden','true');
        canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
        ctx = canvas.getContext('2d');
        dots = Array.from({length:60}, () => [Math.random(),Math.random(),.55+Math.random()*.8]);
        observer = new MutationObserver(records => {
          if (records.some(r => [...r.addedNodes,...r.removedNodes].includes(stage))) mount();
        });
        observer.observe(main.body,{childList:true});
      }
      mount();
      if (!kind) {
        observer?.disconnect();
        canvas = ctx = dots = haze = observer = null;
      }
    }
  };
}
