// The girl on screen: a Live2D model that breathes, blinks, looks at you, nods while you talk and moves her mouth with her voice.
import { Application, extensions, Rectangle, Assets, Sprite, Container, Graphics, Matrix } from 'pixi.js';
import { Live2DModel, Live2DPlugin, configureCubismSDK } from 'untitled-pixi-live2d-engine/cubism';
const FACE = {
  neutral: {},
  happy: { form: 0.8, smile: 0.35, brow: 0.25 },
  laugh: { form: 1, smile: 1, open: 0.12, brow: 0.5, cheek: 0.4 },
  tease: { form: 0.7, smile: 0.5, open: 0.75, brow: -0.1, tilt: 6 },
  surprised: { form: -0.1, open: 1.25, brow: 0.9, mouth: 0.3 },
  sad: { form: -1, open: 0.6, brow: -0.5, browForm: -0.7, tilt: -5, down: -8 },
  angry: { form: -1, open: 0.72, down: -4, brow: -0.7, browForm: -1, browAngle: -0.9 },
  shy: { form: 0.3, open: 0.7, smile: 0.3, cheek: 1, browForm: -0.3, tilt: 5, down: -7 },
  think: { form: -0.2, open: 0.85, brow: 0.2, eyeX: 0.6, eyeY: 0.7, tilt: 7 },
};
const FILES = {
  shy: /照|赤|頬|blush|てれ/i,
  angry: /怒|angry|ムカ|むか/i,
  sad: /涙|泣|悲|sad|cry|tear/i,
  surprised: /驚|びっくり|surpris/i,
  laugh: /笑|laugh/i,
  happy: /笑|smile|happy|joy|にこ|喜/i,
};
export class Avatar {
  constructor(el) {
    this.el = el;
    this.look = 'neutral';
    this.f = {};
    this.level = 0;
    this.mouth = 0;
    this.t = 0;
    this.blink = 0;
    this.next = 2;
    this.gaze = [0, 0];
    this.g = [0, 0];
    this.nod = 0;
    this.phase = 'idle';
    this.view = { z: 1, x: 0, y: 0 };
    this.items = new Map();
    this.editing = null;
    this.onfit = () => {}; // told whenever a thing gets a new place
  }
  async start() {
    configureCubismSDK({ memorySizeMB: 64 });
    extensions.add(Live2DPlugin);
    this.app = new Application();
    await this.app.init({
      resizeTo: this.el,
      preference: 'webgl',
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(2, devicePixelRatio),
    });
    this.el.append(this.app.canvas);
    this.app.ticker.maxFPS = 60;
    this.behind = new Container();
    this.front = new Container();
    this.app.stage.addChild(this.behind, this.front);
    this.app.ticker.add(() => this.hang());
    addEventListener('resize', () => setTimeout(() => this.fit(), 50));
    addEventListener('pointermove', (e) => {
      this.gaze = [(e.clientX / innerWidth - 0.5) * 1.4, (0.42 - e.clientY / innerHeight) * 1.2];
      this.moved = performance.now();
    });
    let d = null;
    this.el.addEventListener('pointerdown', (e) => {
      if (this.editing) {
        this.el.setPointerCapture(e.pointerId);
        this.hold(e);
        return;
      }
      d = [e.clientX - this.view.x, e.clientY - this.view.y];
      this.el.setPointerCapture(e.pointerId);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (this.editing) {
        if (this.grip) this.drag(e);
        return;
      }
      if (d) {
        this.view.x = e.clientX - d[0];
        this.view.y = e.clientY - d[1];
        this.fit();
      }
    });
    this.el.addEventListener('pointerup', () => {
      if (this.grip) {
        this.grip = null;
        this.stick();
        return;
      }
      d = null;
      this.keep();
    });
    this.el.addEventListener(
      'wheel',
      (e) => {
        if (this.editing) {
          this.editing.fit.w *= e.deltaY > 0 ? 0.94 : 1.06;
          this.onfit(this.editing.id, this.editing.fit);
          return;
        }
        this.view.z = Math.min(4, Math.max(0.35, this.view.z * (e.deltaY > 0 ? 0.93 : 1.07)));
        this.fit();
        this.keep();
      },
      { passive: true },
    );
    this.el.addEventListener('dblclick', () => {
      if (this.editing) return;
      this.view = { z: 1, x: 0, y: 0 };
      this.fit();
      this.keep();
    });
  }
  live(w) {
    // draw in step with the window she is in; a hidden page would freeze her
    const t = this.app.ticker;
    this.win = w;
    if (w) {
      t.stop();
      const go = () => {
        if (this.win !== w) return;
        t.update(performance.now());
        /* the small window has its own clock, starting at zero */ w.requestAnimationFrame(go);
      };
      w.requestAnimationFrame(go);
    } else t.start();
    this.resize();
  }
  resize() {
    setTimeout(() => {
      const b = this.el.getBoundingClientRect();
      this.app.renderer.resize(b.width, b.height);
      this.fit();
    }, 30);
  }
  keep() {
    localStorage['view2:' + this.id] = JSON.stringify(this.view);
  }
  async load(id) {
    const url = '/avatars/' + id.split('/').map(encodeURIComponent).join('/'),
      m = await Live2DModel.from(url, { autoFocus: false, autoHitTest: false, textureOptions: { lod: 'single-auto' } });
    if (this.m) {
      this.app.stage.removeChild(this.m);
      this.m.destroy();
    }
    this.m = m;
    this.id = id;
    this.app.stage.addChildAt(m, 1); // things behind her, she, things in front
    this.plain = [...m.textures];
    const r = m.resolveTextureForRender ? m : m.internalModel,
      shrink = r.resolveTextureForRender?.bind(r),
      full = this.plain.map((t) => t.source.pixelWidth);
    if (shrink) r.resolveTextureForRender = (i, t, k) => shrink(i, t, (k * full[i]) / t.source.pixelWidth); // clothes painted at another size stay sharp
    this.wearing = null;
    const im = m.internalModel,
      c = im.coreModel;
    this.core = c;
    const raw = c.getModel?.() ?? c._model;
    this.ids = new Map([...(raw?.parameters?.ids || [])].map((x, i) => [x, i]));
    this.range = raw?.parameters;
    // most models open their mouth with ParamMouthOpenY; the others name their control in the model file
    const groups = [im.settings?.groups, im.settings?.json?.Groups].find(Array.isArray) || [];
    this.lips = this.ids.has('ParamMouthOpenY') ? ['ParamMouthOpenY'] : groups.find((g) => g.Name === 'LipSync')?.Ids?.slice(0, 1) || ['ParamA'];
    this.exps = (im.settings?.expressions || []).map((x) => x.Name || x.name || '');
    this.own = await fetch('/avatars/' + id.split('/').slice(0, -1).map(encodeURIComponent).join('/') + '/kaiwa.json')
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({})); // see "Your own character" in the README
    this.view = { z: 1, x: 0, y: 0, ...this.own.view };
    try {
      Object.assign(this.view, JSON.parse(localStorage['view2:' + id]));
    } catch {
      /* not moved yet */
    }
    im.on('afterMotionUpdate', () => this.body());
    im.on('beforeModelUpdate', () => this.face());
    m.visible = true;
    m.update?.(16);
    this.rest();
    await new Promise((r) => setTimeout(r, 60));
    this.measure();
    this.fit();
    this.set(this.look, true);
    if (this.wardrobe) await this.dress(this.wardrobe);
    return m;
  }
  /* ---- your own things and clothes ---- */
  rest() {
    // every piece of the model as it lies at rest; what is put on it moves as the piece moves away from that
    const im = this.m.internalModel,
      c = this.core.getModel?.() ?? this.core._model,
      d = c.drawables;
    this.draw = d;
    this.order = () => d.renderOrders ?? c.renderOrders ?? c.getRenderOrders?.();
    const touch = new Set((im.settings?.hitAreas || []).map((x) => x.Id || x.id)); // unseen shapes that only catch clicks
    this.pieces = [...d.ids]
      .map((id, i) => ({ id, i, v: Float32Array.from(im.getDrawableVertices(i)) }))
      .filter((p) => !touch.has(p.id) && !/hit_?area/i.test(p.id));
  }
  now(p) {
    return this.m.internalModel.getDrawableVertices(p.i);
  }
  matrix(p) {
    // best fit of move, turn and size from the piece at rest to the piece now
    const u = p.v,
      v = this.now(p),
      n = u.length / 2;
    let ax = 0,
      ay = 0,
      bx = 0,
      by = 0,
      d = 0,
      a = 0,
      b = 0;
    for (let i = 0; i < u.length; i += 2) {
      ax += u[i];
      ay += u[i + 1];
      bx += v[i];
      by += v[i + 1];
    }
    ax /= n;
    ay /= n;
    bx /= n;
    by /= n;
    for (let i = 0; i < u.length; i += 2) {
      const x = u[i] - ax,
        y = u[i + 1] - ay,
        X = v[i] - bx,
        Y = v[i + 1] - by;
      d += x * x + y * y;
      a += x * X + y * Y;
      b += x * Y - y * X;
    }
    if (!d) return new Matrix();
    a /= d;
    b /= d;
    return new Matrix(a, b, -b, a, bx - a * ax + b * ay, by - b * ax - a * ay);
  }
  under(x, y) {
    // the topmost piece of some size at this point: hair or a sleeve, not an eyelash. Nothing there: the nearest one
    const o = this.order(),
      all = (this.box.w * this.box.h) / this.unit() ** 2;
    let top = null,
      high = -1e9,
      near = null,
      far = 1e18;
    for (const p of this.pieces) {
      if (this.draw.opacities[p.i] < 0.1 || !(this.draw.dynamicFlags[p.i] & 1)) continue;
      const v = this.now(p),
        t = this.draw.indices[p.i];
      let l = 1e9,
        r = -1e9,
        a = 1e9,
        b = -1e9;
      for (let i = 0; i < v.length; i += 2) {
        l = Math.min(l, v[i]);
        r = Math.max(r, v[i]);
        a = Math.min(a, v[i + 1]);
        b = Math.max(b, v[i + 1]);
      }
      if ((r - l) * (b - a) < all * 0.01) continue;
      const q = Math.hypot(Math.max(l - x, 0, x - r), Math.max(a - y, 0, y - b));
      if (q < far) {
        far = q;
        near = p;
      }
      if (q || (o?.[p.i] ?? p.i) <= high) continue;
      for (let i = 0; i < t.length; i += 3) {
        const s = (j, k) => (v[t[k] * 2] - v[t[j] * 2]) * (y - v[t[j] * 2 + 1]) - (v[t[k] * 2 + 1] - v[t[j] * 2 + 1]) * (x - v[t[j] * 2]),
          e = [s(i, i + 1), s(i + 1, i + 2), s(i + 2, i)];
        if (e.every((z) => z >= 0) || e.every((z) => z <= 0)) {
          top = p;
          high = o?.[p.i] ?? p.i;
          break;
        }
      }
    }
    return top || near;
  }
  unit() {
    return Math.abs(this.m.internalModel.localTransform.a) || 1;
  }
  async dress(w) {
    // w comes from the server: which things there are, which are on and where, and which clothes
    this.wardrobe = w;
    if (!this.m || w.girl !== this.id) return;
    const m = this.m,
      turn = (this.turn = (this.turn || 0) + 1);
    const set = w.outfits.find((o) => o.name === w.outfit) || null,
      key = set ? JSON.stringify(set) : null;
    if (key !== this.wearing) {
      const t = await Promise.all((set?.files || []).map(async ([i, url]) => [i, await Assets.load({ src: url, parser: 'loadTextures' })])).catch(
        () => null,
      );
      if (turn !== this.turn || m !== this.m) return;
      if (t) {
        this.plain.forEach((x, i) => (m.textures[i] = x));
        for (const [i, x] of t) if (m.textures[i]) m.textures[i] = x;
        this.wearing = key;
      }
    }
    const on = w.things.filter((t) => t.on);
    for (const [id, c] of this.items)
      if (!on.some((t) => t.id === id)) {
        c.destroy({ children: true });
        this.items.delete(id);
        if (this.editing === c) this.edit(null);
      }
    for (const t of on) {
      let c = this.items.get(t.id);
      if (!c) {
        const x = await Assets.load({ src: t.url, parser: 'loadTextures' }).catch(() => null);
        if (turn !== this.turn || m !== this.m) return;
        if (!x) continue;
        c = new Container();
        c.pic = new Sprite(x);
        c.pic.anchor.set(0.5);
        c.addChild(c.pic);
        c.id = t.id;
        this.items.set(t.id, c);
      }
      if (this.editing === c) continue;
      const p = t.fit && this.pieces.find((q) => q.id === t.fit.part);
      c.fit = p ? { ...t.fit } : this.first();
      (c.fit.back ? this.behind : this.front).addChild(c);
      if (!p) this.onfit(t.id, c.fit);
    }
    this.hang();
  }
  first() {
    // a new thing starts on her head; from there it is dragged to its place
    const k = this.unit(),
      l = this.m.internalModel.localTransform,
      b = this.box,
      tall = b.h / b.w > 1.7,
      at = l.applyInverse({ x: b.x + b.w / 2, y: b.y + b.h * (tall ? 0.05 : 0.1) }),
      p = this.under(at.x, at.y),
      o = this.matrix(p).applyInverse(at);
    return { part: p.id, x: o.x, y: o.y, w: (Math.min(b.w, b.h / 2) * 0.4) / k, r: 0, back: false };
  }
  hang() {
    if (!this.m || !this.items.size || !this.pieces) return;
    const base = new Matrix().copyFrom(this.m.internalModel.localTransform).prepend(this.m.localTransform);
    for (const x of [this.behind, this.front]) x.setFromMatrix(base);
    for (const c of this.items.values()) {
      const p = c.fit && this.pieces.find((q) => q.id === c.fit.part);
      if (!p) continue;
      c.setFromMatrix(this.matrix(p));
      c.pic.position.set(c.fit.x, c.fit.y);
      c.pic.rotation = c.fit.r;
      c.pic.scale.set(c.fit.w / c.pic.texture.width);
      if (c.frame) {
        const w = c.fit.w,
          h = (w * c.pic.texture.height) / c.pic.texture.width;
        c.frame
          .clear()
          .rect(-w / 2, -h / 2, w, h)
          .stroke({ width: Math.max(w / 90, 2 / Math.abs(base.a)), color: 0xf7a8cb });
        c.frame.position.copyFrom(c.pic.position);
        c.frame.rotation = c.fit.r;
      }
    }
  }
  edit(id) {
    if (this.editing) {
      this.editing.frame?.destroy();
      this.editing.frame = null;
    }
    const c = (this.editing = this.items.get(id) || null);
    if (c) {
      c.frame = new Graphics();
      c.addChild(c.frame);
    }
    this.el.classList.toggle('edit', !!c);
    return c?.fit || null;
  }
  point(e) {
    const b = this.app.canvas.getBoundingClientRect();
    return this.front.localTransform.applyInverse({ x: e.clientX - b.left, y: e.clientY - b.top });
  }
  hold(e) {
    const c = this.editing,
      p = this.pieces.find((q) => q.id === c.fit.part),
      at = this.matrix(p).applyInverse(this.point(e));
    this.grip = { p, x: c.fit.x - at.x, y: c.fit.y - at.y };
  }
  drag(e) {
    const at = this.matrix(this.grip.p).applyInverse(this.point(e)),
      f = this.editing.fit;
    f.x = at.x + this.grip.x;
    f.y = at.y + this.grip.y;
  }
  stick() {
    // let go: it now belongs to the piece under its middle, without moving on the screen
    const f = this.editing?.fit;
    if (!f) return;
    const old = this.matrix(this.pieces.find((q) => q.id === f.part)),
      at = old.apply({ x: f.x, y: f.y }),
      p = this.under(at.x, at.y),
      m = this.matrix(p),
      o = m.applyInverse(at),
      size = (z) => Math.hypot(z.a, z.b) || 1,
      turn = (z) => Math.atan2(z.b, z.a);
    Object.assign(f, { part: p.id, x: o.x, y: o.y, w: (f.w * size(old)) / size(m), r: f.r + turn(old) - turn(m) });
    this.onfit(this.editing.id, f);
  }
  layer(back) {
    const c = this.editing;
    if (!c) return;
    c.fit.back = back;
    (back ? this.behind : this.front).addChild(c);
  }
  measure() {
    // where she really is inside her file: many models have a lot of empty space around them
    const m = this.m,
      im = m.internalModel,
      w = im.width || im.originalWidth,
      h = im.height || im.originalHeight,
      k = 480 / Math.max(w, h);
    this.box = { x: 0, y: 0, w, h };
    m.scale.set(k);
    m.position.set(0, 0);
    try {
      const c = this.app.renderer.extract.canvas({
          target: this.app.stage,
          frame: new Rectangle(0, 0, Math.ceil(w * k), Math.ceil(h * k)),
          resolution: 1,
        }),
        W = c.width,
        H = c.height,
        d = c.getContext('2d').getImageData(0, 0, W, H).data;
      let a = W,
        b = H,
        r = 0,
        t = 0;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (d[(y * W + x) * 4 + 3] > 60) {
            a = Math.min(a, x);
            r = Math.max(r, x);
            b = Math.min(b, y);
            t = Math.max(t, y);
          }
      if (r - a > 20 && t - b > 20) this.box = { x: a / k, y: b / k, w: (r - a) / k, h: (t - b) / k };
    } catch (e) {
      console.warn(e);
    }
  }
  fit() {
    const m = this.m;
    if (!m) return;
    const V = this.win ? { z: 1, x: 0, y: 0 } : this.view,
      W = this.app.screen.width,
      H = this.app.screen.height,
      b = this.box,
      tall = b.h / b.w > 1.7,
      s = Math.min((H * (tall ? 1.6 : 1.02)) / b.h, (W * 1.15) / b.w) * V.z;
    m.scale.set(s);
    m.position.set(W / 2 - (b.x + b.w / 2) * s + V.x, H * 0.07 - b.y * s + V.y);
  }
  put(id, v, w = 1) {
    const i = this.ids.get(id);
    if (i == null) return;
    const lo = this.range.minimumValues[i],
      hi = this.range.maximumValues[i];
    this.core.setParameterValueByIndex(i, Math.min(hi, Math.max(lo, v)), w);
  }
  has(id) {
    return this.ids.has(id);
  }
  wear(name) {
    this.set('neutral', true);
    this.m.expression(name);
    this.worn = name;
  } // one of her own extra faces, for photos
  set(look, now) {
    this.worn = null;
    if (look === this.look && !now) return;
    this.look = FACE[look] ? look : 'neutral';
    const own = this.own?.looks,
      re = FILES[this.look],
      hit = own ? own[this.look] : re && this.exps.find((x) => re.test(x));
    const em = this.m?.internalModel?.motionManager?.expressionManager;
    if (hit) this.m.expression(hit);
    else em?.resetExpression?.();
  }
  body() {
    // before the hair physics, so hair follows the head
    const dt = Math.min(0.05, this.app.ticker.deltaMS / 1000),
      T = (this.t += dt),
      F = FACE[this.look],
      idle = performance.now() - (this.moved || 0) > 4000,
      peek = this.peek && performance.now() < this.peek.until ? this.peek.at : null,
      look = peek || (this.phase === 'listening' || idle ? [0, 0.05] : this.gaze);
    for (let i = 0; i < 2; i++) this.g[i] += (look[i] - this.g[i]) * Math.min(1, dt * 5);
    this.tilt = (this.tilt || 0) + ((F.tilt || 0) - (this.tilt || 0)) * Math.min(1, dt * 4);
    this.down = (this.down || 0) + ((F.down || 0) - (this.down || 0)) * Math.min(1, dt * 4);
    this.nod = Math.max(0, this.nod - dt * 2.2);
    const n = Math.sin(this.nod * Math.PI * 2) * -9 * Math.min(1, this.nod * 2),
      talk = this.mouth * Math.sin(T * 5.3) * 3;
    this.put('ParamAngleX', this.g[0] * 26 + Math.sin(T * 0.53) * 4 + Math.sin(T * 1.27) * 1.5);
    this.put('ParamAngleY', this.g[1] * 22 + Math.sin(T * 0.71) * 3 + n + talk + this.down);
    this.put('ParamAngleZ', this.tilt + Math.sin(T * 0.43) * 3 + (this.phase === 'listening' ? 2 : 0));
    this.put('ParamBodyAngleX', this.g[0] * 7 + Math.sin(T * 0.39) * 2.5);
    this.put('ParamBodyAngleZ', Math.sin(T * 0.31) * 2);
    this.put('ParamBreath', (Math.sin(T * 1.9) + 1) / 2);
  }
  face() {
    const dt = Math.min(0.05, this.app.ticker.deltaMS / 1000),
      F = FACE[this.look],
      k = Math.min(1, dt * 9),
      f = this.f;
    for (const [n, base] of [
      ['form', 0.15],
      ['smile', 0],
      ['open', 1],
      ['brow', 0],
      ['browForm', 0],
      ['browAngle', 0],
      ['cheek', 0],
      ['mouth', 0],
      ['eyeX', 0],
      ['eyeY', 0],
    ])
      f[n] = (f[n] ?? base) + ((F[n] ?? base) - (f[n] ?? base)) * k;
    this.next -= dt;
    if (this.next < 0) {
      this.blink = 1;
      this.next = Math.random() < 0.15 ? 0.22 : 1.8 + Math.random() * 3.6;
    }
    this.blink = Math.max(0, this.blink - dt * 6.5);
    const lid = 1 - Math.sin(Math.min(1, this.blink) * Math.PI),
      eye = f.open * lid;
    this.mouth += (this.level - this.mouth) * Math.min(1, dt * (this.level > this.mouth ? 32 : 18));
    this.put('ParamEyeLOpen', eye);
    this.put('ParamEyeROpen', eye);
    this.put('ParamEyeLSmile', f.smile);
    this.put('ParamEyeRSmile', f.smile);
    this.put('ParamEyeBallX', f.eyeX + this.g[0] * 0.6);
    this.put('ParamEyeBallY', f.eyeY + this.g[1] * 0.6);
    for (const s of 'LR') {
      this.put(`ParamBrow${s}Y`, f.brow);
      this.put(`ParamBrow${s}Form`, f.browForm);
      this.put(`ParamBrow${s}Angle`, f.browAngle);
    }
    for (const id in this.own?.fixed) this.put(id, this.own.fixed[id]);
    const open = Math.max(this.mouth, f.mouth * (this.phase === 'speaking' ? 0.3 : 1));
    for (const id of this.lips) this.put(id, open);
    if (this.has('ParamMouthForm')) this.put('ParamMouthForm', f.form * (1 - this.mouth * 0.35));
    else {
      // some models have one control for a smiling mouth and one for a sad one
      this.put('ParamMouthUp', Math.max(0, f.form));
      this.put('ParamMouthDown', Math.max(0, -f.form));
    }
    if (this.has('ParamCheek')) this.put('ParamCheek', f.cheek);
  }
  agree() {
    this.nod = 1;
  }
  glance(x, y, ms) {
    this.peek = { at: [(x - 0.5) * 2, (0.42 - y) * 1.3], until: performance.now() + ms };
  }
  light(t) {
    const c = { night: 0xd9def2, eve: 0xffeadc }[t] ?? 0xffffff;
    for (const x of [this.m, this.behind, this.front]) if (x) x.tint = c;
  }
  photo() {
    return this.app.renderer.extract.canvas({
      target: this.app.stage,
      frame: new Rectangle(0, 0, this.app.screen.width, this.app.screen.height),
      resolution: 2,
    });
  }
}
