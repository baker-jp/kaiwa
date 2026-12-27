// Legs and arms her maker never animated: the points of the drawing itself are moved, after the model has done its own part.
// a = hip or shoulder, b = knee or elbow, c = foot or hand, in the model's own units (y goes up). m = the pieces that belong to the limb.
export const RIG = { 'my-model.model3.json': {
  legR: { m: ['ArtMesh94', 'ArtMesh92', 'ArtMesh96'], a: [.085, -.74], b: [.088, -.99], c: [.085, -1.38] }, legL: { m: ['ArtMesh95', 'ArtMesh93', 'ArtMesh97'], a: [-.085, -.74], b: [-.082, -.99], c: [-.085, -1.38] },
  armR: { m: ['ArtMesh90'], a: [.12, -.22], b: [.225, -.5], c: [.29, -.76] }, armL: { m: ['ArtMesh91'], a: [-.12, -.22], b: [-.225, -.5], c: [-.29, -.76] },
} };
const ease = (t) => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return x * x * (3 - 2 * x); };
export class Limbs {
  constructor(core, rig) {
    this.core = core; this.plain = core.update; this.raw = core.getModel?.() ?? core._model; this.l = {}; const d = this.raw.drawables, up = core.update.bind(core);
    for (const [k, r] of Object.entries(rig || {})) {
      if (/^arm/.test(k)) { this.l[k] = this.arm(r, d); continue; }
      const L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), dir = [(r.b[0] - r.a[0]) / L, (r.b[1] - r.a[1]) / L], M = Math.hypot(r.c[0] - r.b[0], r.c[1] - r.b[1]), low = [(r.c[0] - r.b[0]) / M, (r.c[1] - r.b[1]) / M];
      const an = r.d || [r.b[0] + (r.c[0] - r.b[0]) * .64, r.b[1] + (r.c[1] - r.b[1]) * .64]; this.l[k] = { ...r, L, dir, low, an, L2: Math.hypot(an[0] - r.b[0], an[1] - r.b[1]), p: [0, 0, 1, 1], foot: [0, 0], parts: r.m.map((id) => d.ids.indexOf(id)).filter((i) => i >= 0).map((i) => {
        const v = d.vertexPositions[i], n = v.length / 2, w = new Float32Array(n * 3), foot = new Float32Array(n); for (let j = 0; j < n; j++) { const x = v[j * 2], y = v[j * 2 + 1]; foot[j] = ease((an[1] + .035 - y) / .07); const t = (x - r.a[0]) * dir[0] + (y - r.a[1]) * dir[1], u = (x - r.b[0]) * low[0] + (y - r.b[1]) * low[1]; w[j * 3] = ease((t + .02) / .1); w[j * 3 + 1] = ease((u + .07) / .14); w[j * 3 + 2] = Math.max(0, Math.min(L, t)); }
        return { i, w, foot, keep: new Float32Array(v.length), on: false };
      }) };
    }
    core.update = () => { this.undo(); up(); this.bend(); this.depth(); };
  }
  /* The leg for a foot that should be here: dx, dy = how far the ankle is from where it rests; way = side the knee goes to; side = how much of a bend is seen from the side (the rest is seen from the front, as a shorter leg); roll = turn of the shoe */
  reach(k, dx, dy, way = 1, side = .6, roll = 0) {
    const l = this.l[k]; if (!l) return null; const X = l.an[0] - l.a[0] + dx, Y = l.an[1] - l.a[1] + dy, D = Math.hypot(X, Y), full = l.L + l.L2, over = D / full, need = Math.min(1, over), s = over >= 1 ? Math.min(1.06, over) : 1 - (1 - need) * (1 - side), a = l.L * s, b = l.L2 * s, d = Math.min(D, a + b - 1e-5), c = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))) * way, to = Math.atan2(Y, X), up = to + c, kx = Math.cos(up) * a, ky = Math.sin(up) * a, lo = Math.atan2(Y - ky, X - kx), r = Math.atan2(l.dir[1], l.dir[0]), q = Math.atan2(l.low[1], l.low[0]), t1 = up - r, t2 = lo - q - t1; return { p: [t1, t2, s, s], foot: roll - t1 - t2 };
  }
  /* An arm is bent like a hose along its middle line, so a wide sleeve keeps its width at the elbow. s = how far down the arm a point is, o = how far off the middle line */
  arm(r, d) {
    const X = r.c[0] - r.a[0], Y = r.c[1] - r.a[1], A = Math.hypot(X, Y), dir = [X / A, Y / A], E = ((r.b[0] - r.a[0]) * dir[0] + (r.b[1] - r.a[1]) * dir[1]), l = { ...r, arm: true, dir, A, E, rest: Math.atan2(dir[0], -dir[1]), p: [0, 0, 1, 1], foot: [0, 0] };
    l.parts = r.m.map((id) => d.ids.indexOf(id)).filter((i) => i >= 0).map((i) => { const v = d.vertexPositions[i], n = v.length / 2, w = new Float32Array(n * 2); for (let j = 0; j < n; j++) { const x = v[j * 2] - r.a[0], y = v[j * 2 + 1] - r.a[1]; w[j * 2] = x * dir[0] + y * dir[1]; w[j * 2 + 1] = -x * dir[1] + y * dir[0]; } return { i, w, keep: new Float32Array(v.length), on: false }; }); return l;
  }
  /* The middle line of the arm now, in 48 steps from a little above the shoulder to past the fingers. The seam at the shoulder follows only partly, the elbow is a real corner, the hand turns on its own */
  hose(l) {
    const [t1, t2, k1, k2] = l.p, t3 = l.foot[0], N = 48, A = l.A, from = -.1 * A, len = 1.35 * A, h = len / N, W = A * .15, q = (l.q ||= new Float32Array((N + 1) * 5)), r = l.rest; let x = 0, y = 0; const at = (s) => { const e = ease((s - l.E + W) / (2 * W)), f = ease((s - A * .74) / (A * .14)), c = .62 + .38 * ease((s + A * .04) / (A * .24)); return [r + t1 * c + t2 * e + t3 * f, k1 + (k2 - k1) * e]; };
    { const [a, k] = at(0); x = Math.sin(a) * from * k; y = -Math.cos(a) * from * k; } for (let i = 0; i <= N; i++) { const s = from + h * i, [a, k] = at(s), g = (at(s + h)[0] - at(s - h)[0]) / (2 * h * k), b = ease((s / A - .22) / .34) * (1 - ease((s / A - .8) / .08)); q.set([x, y, a, g, b], i * 5); const [c, m] = at(s + h / 2); x += Math.sin(c) * h * m; y -= Math.cos(c) * h * m; } return { q, from, h, N };
  }
  bendArm(l, d) {
    const [t1, t2, k1, k2] = l.p, sag = (l.sag || 0) * l.A; if (Math.abs(t1) + Math.abs(t2) + Math.abs(l.foot[0]) < 1e-4 && k1 === 1 && k2 === 1) return; const { q, from, h, N } = this.hose(l), wide = (l.wide ||= Math.max(...l.parts.flatMap((p) => [...p.w].filter((_, i) => i % 2).map(Math.abs))));
    for (const p of l.parts) { const v = d.vertexPositions[p.i]; p.keep.set(v); p.on = true; for (let j = 0, n = v.length / 2; j < n; j++) { const ex = v[j * 2] - l.a[0], ey = v[j * 2 + 1] - l.a[1], s = ex * l.dir[0] + ey * l.dir[1], u = Math.max(0, Math.min(N - 1e-3, (s - from) / h)), i = u | 0, f = u - i, a = i * 5, b = a + 5, mix = (k) => q[a + k] + (q[b + k] - q[a + k]) * f, g = mix(2), bend = mix(3), over = s < from ? s - from : s > from + h * N ? s - from - h * N : 0, sn = Math.sin(g), cs = Math.cos(g); let o = -ex * l.dir[1] + ey * l.dir[0]; if (o * bend > .3) { const m = .95 / Math.abs(bend); o = Math.sign(o) * m * Math.tanh(Math.abs(o) / m); } /* the cloth bunches up inside the elbow and does not fold over */
      const low = Math.max(-1, Math.min(1, -sn * o / wide)); v[j * 2] = l.a[0] + mix(0) + sn * over + cs * o; v[j * 2 + 1] = l.a[1] + mix(1) - cs * over + sn * o - sag * mix(4) * (.4 + .6 * low); } if (d.dynamicFlags) d.dynamicFlags[p.i] |= 32; }
  }
  off() { this.undo(); this.core.update = this.plain; }
  get any() { return Object.keys(this.l).length > 0; }
  undo() { const d = this.raw.drawables; for (const l of Object.values(this.l)) for (const p of l.parts) if (p.on) { d.vertexPositions[p.i].set(p.keep); p.on = false; } if (this.was) { const { ids, ro, mc } = this.was; ids.forEach((i, n) => { d.renderOrders[i] = ro[n]; }); if (mc) d.multiplyColors.set(mc.v, mc.at); this.was = null; } }
  /* Which leg is nearer to him: that one is drawn over the other, the far one a touch darker */
  depth() {
    const near = this.near, d = this.raw.drawables; if (!near || !d.renderOrders || !this.l.legR) return; const far = near === 'legR' ? 'legL' : 'legR', by = (k) => this.l[k].parts.map((p) => p.i).sort((a, b) => d.renderOrders[a] - d.renderOrders[b]), ids = [...by(far), ...by(near)], ro = ids.map((i) => d.renderOrders[i]), to = [...ro].sort((a, b) => a - b); this.was = { ids, ro }; ids.forEach((i, n) => { d.renderOrders[i] = to[n]; });
  }
  bend() { // p: turn at the hip, turn at the knee (radians, minus = outwards on her left), length of the upper and the lower half as seen from the front
    const d = this.raw.drawables; for (const l of Object.values(this.l)) { if (l.arm) { this.bendArm(l, d); continue; } const [t1, t2, k1, k2] = l.p, [t3, sh] = l.foot; if (!t1 && !t2 && k1 === 1 && k2 === 1 && !t3 && !sh) continue; const fc = Math.cos(t3), fs = Math.sin(t3), [ex, ey] = l.an; const [ax, ay] = l.a, [bx, by] = l.b, [ux, uy] = l.dir, [lx, ly] = l.low;
      for (const p of l.parts) { const v = d.vertexPositions[p.i]; p.keep.set(v); p.on = true; for (let j = 0, n = v.length / 2; j < n; j++) {
        const w1 = p.w[j * 3], w2 = p.w[j * 3 + 1], along = p.w[j * 3 + 2]; let x = v[j * 2], y = v[j * 2 + 1]; if (p.foot && p.foot[j] && (t3 || sh)) { const q = p.foot[j], X = x - ex + sh * (ey - y), Y = y - ey; x += (ex + X * fc - Y * fs - x) * q; y += (ey + X * fs + Y * fc - y) * q; } x -= bx; y -= by;
        if (w2) { const u = x * lx + y * ly, s = (k2 - 1) * Math.max(0, Math.min(l.L2, u)); x += lx * s; y += ly * s; const c = Math.cos(t2 * w2), q = Math.sin(t2 * w2); [x, y] = [x * c - y * q, x * q + y * c]; }
        x += bx - ax + ux * (k1 - 1) * along; y += by - ay + uy * (k1 - 1) * along; const c = Math.cos(t1 * w1), q = Math.sin(t1 * w1); v[j * 2] = ax + x * c - y * q; v[j * 2 + 1] = ay + x * q + y * c;
      } if (d.dynamicFlags) d.dynamicFlags[p.i] |= 32; } }
  }
}
// Another model. Arms by the names its maker gave the parts, legs by where they are: two narrow things side by side from under the skirt to the ground. What is not found stays as it is drawn, and she hops instead of walking.
const ARM = /うで|腕|手臂|胳膊|arm|そで|袖|(?:^|[^a-z])hand|手(?!足)/i, LEG = /あし|足|脚|腿|leg|foot|feet|くつ|靴|鞋|shoe|sock|袜|くつした/i, NOT = /hair|髪|发|髮|tail|尾|しっぽ|skirt|裙|スカート|cape|マント|披风|ear(?!r)|耳|影|shadow/i;
export function guess(raw, names, at) { // names: part id -> the name its maker gave it; at: hair, ground and middle of her in the drawing's own measure
  const d = raw.drawables, p = raw.parts, out = {}, T = at.top - at.ground, all = []; for (let i = 0; i < d.count; i++) { if (d.opacities[i] < .1) continue; const v = d.vertexPositions[i]; let a = 9, b = 9, c = -9, e = -9; for (let j = 0; j < v.length; j += 2) { a = Math.min(a, v[j]); c = Math.max(c, v[j]); b = Math.min(b, v[j + 1]); e = Math.max(e, v[j + 1]); } let q = d.parentPartIndices?.[i] ?? -1, n = d.ids[i]; while (q >= 0) { n += ' ' + p.ids[q] + ' ' + (names[p.ids[q]] || ''); q = p.parentIndices ? p.parentIndices[q] : -1; } all.push({ i, a, b, c, e, n }); }
  const ends = (l, f) => { let x = 0, n = 0; for (const q of l) { const v = d.vertexPositions[q.i]; for (let j = 0; j < v.length; j += 2) if (f(v[j + 1])) { x += v[j]; n++; } } return n ? x / n : null; }, span = (l) => ({ a: Math.min(...l.map((x) => x.a)), b: Math.min(...l.map((x) => x.b)), c: Math.max(...l.map((x) => x.c)), e: Math.max(...l.map((x) => x.e)) });
  for (const [side, s] of [['R', 1], ['L', -1]]) {
    const mine = (x) => ((x.a + x.c) / 2 - at.mid) * s > T * .012 && (s > 0 ? at.mid - x.a : x.c - at.mid) < T * .035, legs = all.filter((x) => mine(x) && (!NOT.test(x.n) || LEG.test(x.n)) && x.e < at.ground + T * .62 && x.b < at.ground + T * .2 && x.b > at.ground - T * .05 && x.c - x.a < T * .2 && Math.abs((x.a + x.c) / 2 - at.mid) < T * .2);
    if (legs.length) { const u = span(legs), more = all.filter((x) => !legs.includes(x) && mine(x) && !NOT.test(x.n) && x.a > u.a - T * .02 && x.c < u.c + T * .02 && x.b > u.b - T * .01 && x.e < u.e + T * .015), l = [...legs, ...more], h = u.e - u.b; if (h > T * .24 && l.length < 60) { const x1 = ends(legs, (y) => y > u.e - h * .15) ?? (u.a + u.c) / 2, x2 = ends(legs, (y) => y < u.b + h * .2) ?? x1, y1 = u.e - h * .04, y2 = u.b; out['leg' + side] = { m: l.map((x) => d.ids[x.i]), a: [x1, y1], b: [(x1 + x2) / 2, y1 + (y2 - y1) * .46], c: [x2, y2], d: [x1 + (x2 - x1) * .84, y1 + (y2 - y1) * .84], h }; } }
    let arms = all.filter((x) => ARM.test(x.n) && !LEG.test(x.n) && ((x.a + x.c) / 2 - at.mid) * s > T * .02); if (!arms.length) { /* no telling names: something long that hangs down beside the body */ const big = all.filter((x) => !NOT.test(x.n) && !LEG.test(x.n) && ((x.a + x.c) / 2 - at.mid) * s > T * .055 && (s > 0 ? x.a - at.mid : at.mid - x.c) > -T * .01 && x.e < at.top - T * .18 && x.e > at.top - T * .4 && x.b > at.ground + T * .36 && x.e - x.b > T * .12 && x.c - x.a < T * .17); if (big.length) { const u = span(big); arms = [...big, ...all.filter((x) => !big.includes(x) && !NOT.test(x.n) && x.a > u.a - T * .05 && x.c < u.c + T * .05 && x.b > u.b - T * .08 && x.e < u.e + T * .02 && ((x.a + x.c) / 2 - at.mid) * s > T * .055)]; } } if (!arms.length || arms.length > 60) continue; const u = span(arms), h = u.e - u.b; if (h < T * .16 || h < (u.c - u.a) * .9 || (s > 0 ? at.mid - u.a : u.c - at.mid) > T * .04) continue; const x1 = ends(arms, (y) => y > u.e - h * .18), x2 = ends(arms, (y) => y < u.b + h * .15), y1 = u.e - h * .08; out['arm' + side] = { m: arms.map((x) => d.ids[x.i]), a: [x1, y1], b: [(x1 + x2) / 2, (y1 + u.b) / 2], c: [x2, u.b] };
  }
  for (const k of ['arm', 'leg']) { const r = out[k + 'R'], l = out[k + 'L']; if (!r || !l || Math.abs(r.a[1] - l.a[1]) > T * .12 || Math.abs(r.c[1] - l.c[1]) > T * .1) { delete out[k + 'R']; delete out[k + 'L']; } } return out;
}
