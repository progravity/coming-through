// The Crowd Cast demo, running as the game at /play. This is docs/reference/crowd-cast/src joined the way its
// build.py joins it, unchanged except for the imports, `game`, the two places that read it (Escape, and the last lines), and the
// small hooks for the graphics options, which all read `look` or `held`.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GameOptions, browserStorage } from './options.ts';
import { addFrameRate, addOptionsMenu } from './options-menu.ts';

// Set on <body> by game.blade.php: the game itself, rather than the full demo at /play?demo.
const game = 'game' in document.body.dataset;
// ?demo and ?test=1 neither read nor save the player's options, so comparisons always start on Automatic.
const options = new GameOptions({ sharpness: Math.min(2, devicePixelRatio), phone: innerWidth < 700, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }, game && !new URLSearchParams(location.search).has('test') ? browserStorage() : null); let look = options.look, held = false, painting = 0, meter = null;

/* ---------- 1. Small maths ---------- */
const TAU = Math.PI * 2, { sin, cos, abs, max, min, sqrt, PI, hypot, sign, floor, exp } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (x, c, s) => exp(-(((x - c) / s) ** 2));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[floor(r() * a.length) % a.length];
// smooth curve through [x, value] pairs; value may be a number or an array
function curve(pts) {
  const n = pts.length, arr = Array.isArray(pts[0][1]), D = arr ? pts[0][1].length : 1, g = (i, d) => (arr ? pts[i][1][d] : pts[i][1]);
  const m = pts.map((_, i) => Array.from({ length: D }, (_, d) => { const a = max(0, i - 1), b = min(n - 1, i + 1); return (g(b, d) - g(a, d)) / (pts[b][0] - pts[a][0]); }));
  return (x) => {
    let i = 0; while (i < n - 2 && x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = clamp((x - pts[i][0]) / h), t2 = t * t, t3 = t2 * t;
    const o = Array.from({ length: D }, (_, d) => (2 * t3 - 3 * t2 + 1) * g(i, d) + (t3 - 2 * t2 + t) * h * m[i][d] + (3 * t2 - 2 * t3) * g(i + 1, d) + (t3 - t2) * h * m[i + 1][d]);
    return arr ? o : o[0];
  };
}

/* ---------- 2. Skeleton names ---------- */
const PARENT = { hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' };
for (const s of ['L', 'R']) Object.assign(PARENT, { ['clav' + s]: 'chest', ['upperArm' + s]: 'clav' + s, ['forearm' + s]: 'upperArm' + s, ['hand' + s]: 'forearm' + s, ['fingers' + s]: 'hand' + s,
  ['thigh' + s]: 'hips', ['shin' + s]: 'thigh' + s, ['foot' + s]: 'shin' + s, ['toe' + s]: 'foot' + s });
const BONES = ['root', ...Object.keys(PARENT)], BI = Object.fromEntries(BONES.map((n, i) => [n, i])), NB = BONES.length, ST = 3 + NB;
// weights are written as { bone: amount }
const W = (o) => { const w = new Float32Array(NB); let t = 0; for (const k in o) { w[BI[k]] += max(0, o[k]); t += max(0, o[k]); } for (let i = 0; i < NB; i++) w[i] /= t; return w; };

/* ---------- 3. Control mesh and subdivision ----------
   Shapes are drawn as a coarse mesh of four-sided faces, then smoothed
   (Catmull-Clark), the way a character artist works. Skin weights are
   smoothed along with the shape, so joints bend softly. */
class Cage {
  constructor() { this.a = []; this.f = []; } // a: [x,y,z,...weights]; f: {v, uv, r}
  v(p, w) { this.a.push([...p, ...w]); return this.a.length - 1; }
  q(v, uv, r) { this.f.push({ v, uv, r }); }
}
function subdivide(C) {
  const n = C.a.length, out = C.a.map(() => null), F = C.f, edges = new Map(), vf = Array.from({ length: n }, () => []), ve = Array.from({ length: n }, () => []);
  const A = out, avg = (l) => { const o = new Array(ST).fill(0); for (const x of l) for (let i = 0; i < ST; i++) o[i] += x[i] / l.length; return o; };
  const fp = F.map((f) => { A.push(avg(f.v.map((i) => C.a[i]))); return A.length - 1; });
  F.forEach((f, k) => f.v.forEach((a, i) => { const b = f.v[(i + 1) % 4], key = a < b ? a * 1e5 + b : b * 1e5 + a; let e = edges.get(key); if (!e) { edges.set(key, e = { a, b, f: [] }); ve[a].push(e); ve[b].push(e); } e.f.push(k); vf[a].push(k); }));
  for (const e of edges.values()) { const ends = [C.a[e.a], C.a[e.b]]; A.push(avg(e.f.length === 2 ? [...ends, A[fp[e.f[0]]], A[fp[e.f[1]]]] : ends)); e.i = A.length - 1; }
  for (let i = 0; i < n; i++) {
    const P = C.a[i], E = ve[i], b = E.filter((e) => e.f.length < 2), o = new Array(ST);
    if (!E.length) { A[i] = P; continue; }
    if (b.length) { if (vf[i].length < 2) { A[i] = P; continue; } const q = b.map((e) => C.a[e.a === i ? e.b : e.a]); for (let d = 0; d < ST; d++) o[d] = b.length === 2 ? P[d] * 0.75 + (q[0][d] + q[1][d]) * 0.125 : P[d]; } else {
      const m = E.length, fa = avg(vf[i].map((k) => A[fp[k]])), ra = avg(E.map((e) => avg([C.a[e.a], C.a[e.b]])));
      for (let d = 0; d < ST; d++) o[d] = (fa[d] + 2 * ra[d] + (m - 3) * P[d]) / m;
    }
    A[i] = o;
  }
  const R = new Cage(); R.a = A; const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  F.forEach((f, k) => { const c = mid(mid(f.uv[0], f.uv[2]), mid(f.uv[1], f.uv[3])); for (let i = 0; i < 4; i++) { const a = f.v[i], b = f.v[(i + 1) % 4], d = f.v[(i + 3) % 4], ei = (x, y) => edges.get(x < y ? x * 1e5 + y : y * 1e5 + x).i;
    R.q([a, ei(a, b), fp[k], ei(d, a)], [f.uv[i], mid(f.uv[i], f.uv[(i + 1) % 4]), c, mid(f.uv[(i + 3) % 4], f.uv[i])], f.r); } });
  return R;
}

/* ---------- 4. One buffer for the whole person ---------- */
class Skin {
  constructor() { this.P = []; this.N = []; this.U = []; this.I = []; this.J = []; this.K = []; this.n = 0; }
  vert(p, n, uv, w) { // w: Float32Array of all weights
    this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.U.push(uv[0], uv[1]);
    const t = [0, 0, 0, 0], tw = [0, 0, 0, 0];
    for (let b = 0; b < NB; b++) { const x = w[b]; if (x < 0.004) continue; for (let s = 0; s < 4; s++) if (x > tw[s]) { for (let z = 3; z > s; z--) { tw[z] = tw[z - 1]; t[z] = t[z - 1]; } tw[s] = x; t[s] = b; break; } }
    const S = tw[0] + tw[1] + tw[2] + tw[3] || 1; this.J.push(...t); this.K.push(tw[0] / S, tw[1] / S, tw[2] / S, tw[3] / S);
    return this.n++;
  }
  // a control mesh, smoothed `level` times. rect(r) gives the texture area for a face's region r.
  cage(C, level, { disp, rim = 0, rimIn = 0.018, place = (x) => x, uv }) {
    for (let i = 0; i < level; i++) C = subdivide(C);
    const n = C.a.length, first = new Array(n), nrm = (pos) => {
      const N = Array.from({ length: n }, () => [0, 0, 0]);
      for (const f of C.f) { const [a, b, c, d] = f.v.map((i) => pos[i]), k = cross(add(c, a, -1), add(d, b, -1)); for (const i of f.v) { N[i][0] += k[0]; N[i][1] += k[1]; N[i][2] += k[2]; } }
      return N.map(norm);
    };
    for (const f of C.f) f.v.forEach((i, k) => { first[i] ??= [f.uv[k], f.r]; });
    let pos = C.a.map((a) => [a[0], a[1], a[2]]), N = nrm(pos);
    if (disp) { pos = pos.map((p, i) => (first[i] ? add(p, N[i], disp(first[i][0], first[i][1], p, N[i])) : p)); }
    pos = pos.map(place); N = nrm(pos);
    const ids = new Map(), ws = C.a.map((a) => a.slice(3)), id = (i, t, r) => { const k = `${i}|${t[0].toFixed(4)}|${t[1].toFixed(4)}|${r}`; let x = ids.get(k); if (x === undefined) ids.set(k, x = this.vert(pos[i], N[i], uv(t, r), ws[i])); return x; };
    const E = new Map();
    for (const f of C.f) { const q = f.v.map((i, k) => id(i, f.uv[k], f.r)); this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); if (rim) f.v.forEach((a, k) => { const b = f.v[(k + 1) % 4], key = a < b ? a * 1e5 + b : b * 1e5 + a; if (E.has(key)) E.set(key, null); else E.set(key, { a, b, f, k }); }); }
    if (rim) { // give cloth a visible edge: a lip, then a short strip turned inside
      const inw = {}; for (const e of E.values()) if (e) { const c = mix(pos[e.f.v[0]], pos[e.f.v[2]], 0.5), m = mix(pos[e.a], pos[e.b], 0.5), d = norm(add(c, m, -1)); for (const i of [e.a, e.b]) inw[i] = inw[i] ? add(inw[i], d) : d; }
      for (const e of E.values()) if (e) { const T = [e.f.uv[e.k], e.f.uv[(e.k + 1) % 4]], v = [e.a, e.b].map((i, j) => { const d = norm(inw[i]), p0 = pos[i], p1 = add(p0, N[i], -rim), p2 = add(add(p0, N[i], -rim * 1.4), d, rimIn), t = uv(T[j], e.f.r), o = d.map((x) => -x), inn = N[i].map((x) => -x); return [this.vert(p0, o, t, ws[i]), this.vert(p1, o, t, ws[i]), this.vert(p1, inn, t, ws[i]), this.vert(p2, inn, t, ws[i])]; });
        const [a, b] = v; this.I.push(a[0], a[1], b[1], a[0], b[1], b[0], a[2], a[3], b[3], a[2], b[3], b[2]); }
    }
  }
  // a plain grid of points g[row][col] = {p, uv, w}; normals from the grid
  grid(g, { wrap = false, flip = false } = {}) {
    const R = g.length, K = g[0].length, at = (r, c) => g[clamp(r, 0, R - 1)][wrap ? (c + K) % K : clamp(c, 0, K - 1)].p, base = this.n;
    for (let r = 0; r < R; r++) for (let c = 0; c < K; c++) { let a = add(at(r, c + 1), at(r, c - 1), -1), b = add(at(r + 1, c), at(r - 1, c), -1); let n = cross(a, b); if (hypot(...n) < 1e-12) n = g[r][c].n || [0, 1, 0]; n = norm(n); if (flip) n = n.map((x) => -x); const q = g[r][c]; this.vert(q.p, q.n || n, q.uv, q.w); }
    for (let r = 0; r + 1 < R; r++) for (let c = 0; c + (wrap ? 0 : 1) < K; c++) { const d = (c + 1) % K, a = base + r * K + c, b = base + r * K + d, e = a + K, f = b + K; if (flip) this.I.push(a, e, f, a, f, b); else this.I.push(a, b, f, a, f, e); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.J, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.K, 4)); g.setIndex(this.I); return g;
  }
}

/* ---------- 5. Body types ----------
   Drawn at a common height (1.75 m), then stretched. Widths are half-widths in metres. */
const TYPES = {
  lean:     { name: 'Lean',     sex: 'm', tall: 1.03, leg: 1.03, sh: .178, chest: [.152, .1, .098], waist: [.126, .085, .072], hip: [.148, .086, .108], belly: 0, bust: 0, pec: .004, glute: .008, arm: .86, leg_: .88, neck: .92, face: -.6, heavy: -.13 },
  average:  { name: 'Average',  sex: 'm', tall: 1.01, leg: 1, sh: .188, chest: [.167, .113, .106], waist: [.147, .102, .082], hip: [.161, .096, .114], belly: .008, bust: 0, pec: .006, glute: .01, arm: 1, leg_: 1, neck: 1, face: 0, heavy: 0 },
  athletic: { name: 'Athletic', sex: 'm', tall: 1.05, leg: 1.01, sh: .209, chest: [.187, .128, .118], waist: [.143, .098, .084], hip: [.159, .096, .12], belly: 0, bust: 0, pec: .014, glute: .014, arm: 1.2, leg_: 1.08, neck: 1.17, face: -.1, heavy: 0 },
  stocky:   { name: 'Stocky',   sex: 'm', tall: .955, leg: .95, sh: .2, chest: [.186, .132, .12], waist: [.176, .137, .096], hip: [.176, .112, .12], belly: .028, bust: 0, pec: .008, glute: .008, arm: 1.16, leg_: 1.12, neck: 1.17, face: .5, heavy: .12 },
  big:      { name: 'Big',      sex: 'm', tall: 1.02, leg: .97, sh: .208, chest: [.205, .15, .134], waist: [.21, .172, .115], hip: [.2, .134, .134], belly: .055, bust: .008, pec: 0, glute: .012, arm: 1.27, leg_: 1.24, neck: 1.25, face: 1, heavy: .25 },
  petite:   { name: 'Petite',   sex: 'f', tall: .905, leg: .98, sh: .152, chest: [.133, .092, .09], waist: [.109, .08, .068], hip: [.15, .086, .114], belly: 0, bust: .024, pec: 0, glute: .016, arm: .78, leg_: .9, neck: .8, face: -.3, heavy: -.1 },
  slender:  { name: 'Slender',  sex: 'f', tall: .985, leg: 1.035, sh: .16, chest: [.137, .092, .09], waist: [.11, .079, .069], hip: [.152, .086, .112], belly: 0, bust: .022, pec: 0, glute: .014, arm: .79, leg_: .88, neck: .8, face: -.5, heavy: -.12 },
  sporty:   { name: 'Sporty',   sex: 'f', tall: .97, leg: 1.01, sh: .173, chest: [.15, .1, .1], waist: [.12, .085, .076], hip: [.163, .092, .124], belly: 0, bust: .026, pec: 0, glute: .024, arm: .92, leg_: 1.03, neck: .88, face: -.2, heavy: 0 },
  curvy:    { name: 'Curvy',    sex: 'f', tall: .94, leg: .98, sh: .165, chest: [.152, .105, .1], waist: [.13, .097, .08], hip: [.186, .104, .134], belly: .012, bust: .046, pec: 0, glute: .032, arm: .95, leg_: 1.13, neck: .85, face: .3, heavy: .08 },
  plus:     { name: 'Plus',     sex: 'f', tall: .955, leg: .96, sh: .18, chest: [.182, .13, .122], waist: [.186, .143, .106], hip: [.217, .134, .142], belly: .035, bust: .055, pec: 0, glute: .032, arm: 1.2, leg_: 1.28, neck: .98, face: .9, heavy: .22 },
};
const NC = 16, ARM_A = 0.62, ARM_OUT = 0.5, ARM_L = [0.285, 0.525], COMP16 = 1.026, COMP10 = 1.068;
const SIDES = [['L', 1], ['R', -1]];

function makeBody(T) {
  const f = T.sex === 'f', [cw, cf, cb] = T.chest, [ww, wf, wb] = T.waist, [hw, hf, hb] = T.hip;
  // half-width, front depth, back depth, centre, squareness at each height
  const prof = curve([
    [.3, [hw * .96, hf * .95, hb * .8, 0, 2.2]], [.72, [hw * 1.0, hf * .97, hb * .92, 0, 2.2]], [.86, [hw * 1.0, hf * .97, hb * .98, 0, 2.2]], [.93, [hw, hf, hb, 0, 2.25]], [1.0, [lerp(hw, ww, .32), lerp(hf, wf, .5), lerp(hb, wb, .5), 0, 2.3]],
    [f ? 1.095 : 1.075, [ww, wf, wb, 0, 2.3]], [1.16, [lerp(ww, cw, .42), lerp(wf, cf, .5), lerp(wb, cb, .45), 0, 2.35]], [1.24, [cw * .97, cf, cb * .95, 0, 2.45]], [1.31, [cw, cf * .97, cb, -.004, 2.5]], [1.38, [cw * .95, cf * .8, cb * .96, -.008, 2.5]], [1.44, [cw * .8, cf * .58, cb * .82, -.01, 2.3]],
  ]);
  const bustY = f ? 1.262 : 1.285;
  // a point on the torso; e adds ease (cloth), soft < 1 lets cloth bridge hollows
  function torso(ph, y, e = 0, P = null, soft = 1) {
    const [w, fr, bk, cz, n] = P || prof(y), s = sin(ph), c = cos(ph), pw = 2 / n, k = COMP16;
    let x = (w + e) * k * sign(s) * abs(s) ** pw, z = cz + (c > 0 ? fr + e : bk + e) * k * sign(c) * abs(c) ** pw;
    const a = abs(((ph + PI) % TAU + TAU) % TAU - PI); // 0 at front, pi at back
    z += T.bust * 1.25 * soft * bump(a, .47, .4) * bump(y, bustY, .058) + T.pec * bump(a, .42, .42) * bump(y, bustY + .01, .055);
    x += sign(s) * T.bust * .3 * bump(a, .75, .4) * bump(y, bustY, .055);
    z += T.belly * 1.15 * bump(a, 0, .95) * bump(y, 1.045, .1); x += sign(s) * T.belly * .35 * bump(a, 1.1, .6) * bump(y, 1.03, .09);
    z -= T.glute * 1.3 * bump(a, PI - .5, .42) * bump(y, .915, .07);
    if (y > 1.1) z += .006 * bump(a, PI, .2) * bump(y, 1.25, .15); // spine
    return [x, y, z];
  }
  const nk = T.neck * (f ? .05 : .0555), sx = T.sh;
  // shoulder line: from the throat, over the collarbone and shoulder, to the back of the neck
  const shoulderRow = curve([[0, [0, 1.432, .058]], [1, [.05, 1.44, .058]], [2, [.098, 1.442, .044]], [3, [sx - .048, 1.43, .036]], [4, [sx - .04, 1.447, -.014]], [5, [sx - .048, 1.436, -.06]], [6, [.1, 1.456, -.075]], [7, [.05, 1.462, -.08]], [8, [0, 1.46, -.078]]]);
  const shoulder = (k, e = 0) => { const m = k > 8 ? 16 - k : k, p = shoulderRow(m); p[1] += (T.neck - 1) * .02 * bump(m, 4.2, 2.2); p[0] *= k > 8 ? -1 : 1; if (e) { const n = norm([p[0] * .5, .1, (p[2] + .01) * 1.1]); return add(p, n, e); } return p; };
  const neckRing = (ph, y, r, cz, tilt = 0, e = 0) => { const c = cos(ph), s = sin(ph); return [(r + e) * s * COMP16 * 1.02, y - c * tilt, cz + (r + e) * c * COMP16]; };
  const neckBase = (ph, e = 0) => neckRing(ph, 1.47 + e * .4, nk * 1.17, -.016, .019, e);
  const S = (s) => [s * (sx - .017), 1.407, -.013], armDir = (s) => [s * sin(ARM_A), -cos(ARM_A), 0], armIn = (s) => [-s * cos(ARM_A), -sin(ARM_A), 0];
  const a = T.arm, armR = curve([[0, [.054 * a, .06 * a]], [.08, [.0505 * a, .0565 * a]], [.16, [.0455 * a, .05 * a]], [.235, [.0405 * a, .043 * a]], [.285, [.039 * a, .0415 * a]], [.335, [.0395 * a, .0435 * a]], [.41, [.034 * a, .037 * a]], [.48, [.0262 * lerp(1, a, .6), .0305 * lerp(1, a, .6)]], [.525, [.0205 * lerp(1, a, .5), .0285 * lerp(1, a, .5)]]]);
  const twist = (t) => .42 * smoothstep(.3, .53, t);
  function armPoint(s, t, i, e = 0, R = null) { // i of 10, starting at the inside and going forward
    const th = i / 10 * TAU, [r0, r1] = R || armR(t), tw = twist(t), n0 = armIn(s), d = armDir(s), k = COMP10;
    const u = (r0 + e) * cos(th) * k, v = (r1 + e) * sin(th) * k, u2 = u * cos(tw) + v * sin(tw), v2 = v * cos(tw) - u * sin(tw);
    return add(add(add(S(s), d, t), n0, u2), [0, 0, 1], v2 - .02 * smoothstep(.1, .285, t) + .034 * smoothstep(.3, .53, t));
  }
  const l = T.leg_, legR = curve([[.05, [.032, .034, .04]], [.09, [.031, .034, .04]], [.15, [.034 * lerp(1, l, .5), .036 * lerp(1, l, .5), .043 * lerp(1, l, .5)]], [.25, [.044 * l, .042 * l, .055 * l]], [.34, [.05 * l, .043 * l, .066 * l]], [.42, [.047 * l, .044 * l, .055 * l]], [.485, [.049 * l, .056 * l, .046 * l]], [.55, [.056 * l, .062 * l, .053 * l]], [.64, [.068 * l, .076 * l, .064 * l]], [.72, [.076 * l, .084 * l, .074 * l]], [.79, [.08 * l, .087 * l, .083 * l]]]);
  const lx = max(.084, .079 * l + .004) + (hw - .16) * .25, legX = curve([[.05, lx + .012], [.49, lx + .008], [.79, lx]]);
  const legZ = curve([[.05, -.02], [.09, -.018], [.3, -.006], [.49, .006], [.79, 0]]);
  function legPoint(s, y, i, e = 0, R = null) { // i of 10, starting at the inside and going forward
    const th = i / 10 * TAU, [w, fr, bk] = R || legR(y), c = cos(th), z = sin(th), k = COMP10;
    return [s * (legX(y) - (w + e) * c * k), y, legZ(y) + (z > 0 ? fr + e : bk + e) * z * k];
  }
  // how strongly each bone pulls a point
  const torsoW = (y, x, col) => {
    const L = smoothstep(-.07, .07, x), th = .32 * smoothstep(.95, .84, y) + .5 * smoothstep(.82, .55, y);
    const h = smoothstep(1.07, .97, y), c = smoothstep(1.09, 1.23, y), o = { hips: h * (1 - th), thighL: h * th * L, thighR: h * th * (1 - L), spine: (1 - h) * (1 - c), chest: c };
    const cl = smoothstep(.07, .16, abs(x)) * smoothstep(1.26, 1.43, y) * .75, sd = x > 0 ? 'L' : 'R'; o.chest *= 1 - cl; o['clav' + sd] = c * cl; return W(o);
  };
  const armW = (s, t) => { const N = s > 0 ? 'L' : 'R', e = smoothstep(.235, .335, t), h = smoothstep(.485, .55, t), c = .62 * smoothstep(.13, .01, t); return W({ ['clav' + N]: c, ['upperArm' + N]: (1 - e) * (1 - c), ['forearm' + N]: e * (1 - h), ['hand' + N]: h }); };
  const legW = (s, y) => { const N = s > 0 ? 'L' : 'R', k = smoothstep(.555, .425, y), a = smoothstep(.125, .06, y), h = .3 * smoothstep(.7, .82, y); return W({ hips: h, ['thigh' + N]: (1 - k) * (1 - h), ['shin' + N]: k * (1 - a), ['foot' + N]: a }); };
  // final stretch to this person's height and leg length
  const LEG = .9 * T.tall * T.leg, TOR = (1.75 * T.tall - LEG) / .85, wide = lerp(1, T.tall, .6);
  const place = (p) => [p[0] * wide, p[1] < .9 ? p[1] * LEG / .9 : LEG + (p[1] - .9) * TOR, p[2] * wide];
  const B = { T, f, prof, torso, shoulder, neckBase, neckRing, nk, S, armDir, armIn, armPoint, armR, legPoint, legR, legX, legZ, torsoW, armW, legW, place, wide, twist };
  // joints
  const bp = { root: [0, 0, 0], hips: place([0, .95, 0]), spine: place([0, 1.05, -.01]), chest: place([0, 1.2, -.02]), neck: place([0, 1.468, -.022]), head: place([0, 1.545, -.004]) };
  for (const [N, s] of SIDES) {
    const e = add(add(S(s), armDir(s), ARM_L[0]), [0, 0, -.02]), w = add(add(S(s), armDir(s), ARM_L[1]), [0, 0, .012]);
    Object.assign(bp, { ['clav' + N]: place([s * .03, 1.435, .0]), ['upperArm' + N]: place(S(s)), ['forearm' + N]: place(e), ['hand' + N]: place(w), ['fingers' + N]: place(add(w, armDir(s), .092)),
      ['thigh' + N]: place([s * lx, .93, 0]), ['shin' + N]: place([s * legX(.49), .49, .004]), ['foot' + N]: place([s * legX(.085), .085, -.018]), ['toe' + N]: place([s * legX(.085), .02, .085]) });
  }
  B.bp = bp; B.headAt = place([0, 1.51, .012]); return B;
}

/* ---------- 6. The shared body mesh ----------
   Torso rows run from the hem up to the neck; arms grow out of a ten-sided armhole and
   legs out of a split hip row. Clothes use the same builder with ease added. */
function torsoCage(B, C, { ys, ease = () => 0, P = null, top = 'neck', open = 0, soft = 1, neckline = null, reg = 'torso', shEase, collarEase }) {
  const rows = [], K = open ? NC + 1 : NC, e0 = shEase ?? ease(1.42), up = [1.31, 1.38];
  const phi = (k, y) => (open ? (() => { const g = open * lerp(1.0, .62, smoothstep(1.0, 1.42, y)); return g + k / NC * (TAU - 2 * g); })() : k / NC * TAU);
  const put = (p, y, k) => C.v(p, B.torsoW(y, p[0], k));
  const ce = collarEase ?? e0, line = (k) => (neckline ? neckline(k > 8 ? 16 - k : k) : 0);
  // a point on the way up from the chest, over the collarbone, to the neck, found by height
  const upAt = (k, h) => {
    const kk = k === 16 ? 0 : k; let sp = B.shoulder(kk, e0); if (open && (k === 0 || k === 16)) sp = [(k ? -1 : 1) * open * .055, sp[1], sp[2]];
    const L = [1.26, 1.3, 1.34, 1.38].map((y) => B.torso(phi(k, y), y, ease(y), P && P(y), soft)).concat([sp, B.neckBase(phi(k, 1.44), ce)]);
    let i = 0; while (i < 4 && h > L[i + 1][1]) i++; const p = mix(L[i], L[i + 1], clamp((h - L[i][1]) / (L[i + 1][1] - L[i][1]))); if (neckline.nx && (k === 1 || k === 15)) p[0] *= neckline.nx; return p;
  };
  const row = (y, drop = 0) => rows.push({ y, v: Array.from({ length: K }, (_, k) => {
    let yy = y; if (abs(y - 1.225) < .02) { const m = k % 8; yy += .06 * bump(m, 4, .8); } const d = line(k), h = 1.462 - d - drop; if (drop && d > .012 && h < yy) { const p = upAt(k, h); return put(p, h, k); }
    const p = B.torso(phi(k, y), yy, ease(yy), P && P(yy), soft); return put(p, yy, k); }) });
  ys.forEach((y) => row(y)); row(up[0], .1); row(up[1], .062);
  rows.push({ y: 1.44, v: Array.from({ length: K }, (_, k) => { const d = line(k); if (d > .012) return put(upAt(k, 1.462 - d - .028), 1.44, k); let p = B.shoulder(k === 16 ? 0 : k, e0); if (open && (k === 0 || k === 16)) p = [(k ? -1 : 1) * open * .055, p[1], p[2]]; return put(p, 1.44, k); }) });
  rows.push({ y: 1.47, v: Array.from({ length: K }, (_, k) => { const d = line(k); return put(d > .012 ? upAt(k, 1.462 - d) : add(B.neckBase(phi(k, 1.44), ce), [0, 1, 0], -d), 1.47, k); }) });
  if (top === 'neck') for (const [y, z, r] of [[1.505, -.011, 1.0], [1.55, -.004, .97], [1.6, 0, .95]]) rows.push({ y, v: Array.from({ length: K }, (_, k) => C.v(B.neckRing(k / NC * TAU, y, B.nk * r, z, .008), W({ neck: 1, chest: y < 1.51 ? .35 : 0, head: y > 1.52 ? .5 : 0 }))) });
  const h0 = ys.length - 1, hole = [];
  const uvAt = (k, y) => [(k / NC + .5), y];
  for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < NC; k++) {
    if (r >= h0 && r < h0 + 3 && (k === 3 || k === 4 || k === 11 || k === 12)) continue;
    const a = rows[r].v, b = rows[r + 1].v, k1 = open ? k + 1 : (k + 1) % NC, y0 = rows[r].y, y1 = rows[r + 1].y, off = k >= 8 ? -1 : 0;
    const U = (kk, y, v) => [kk / NC + .5 + off, neckline && y > 1.3 && y < 1.5 ? min(y, C.a[v][1]) : y];
    C.q([a[k], a[k1], b[k1], b[k]], [U(k, y0, a[k]), U(k + 1, y0, a[k1]), U(k + 1, y1, b[k1]), U(k, y1, b[k])], y0 > 1.46 ? 'skinneck' : reg);
  }
  const g = (r, k) => rows[h0 + r].v[k];
  hole.L = [g(0, 4), g(0, 3), g(1, 3), g(2, 3), g(3, 3), g(3, 4), g(3, 5), g(2, 5), g(1, 5), g(0, 5)];
  hole.R = [g(0, 12), g(0, 13), g(1, 13), g(2, 13), g(3, 13), g(3, 12), g(3, 11), g(2, 11), g(1, 11), g(0, 11)];
  return { rows, hole };
}
const quadRing = (C, a, b, s, uvA, uvB, reg, n = 10) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = [a[i], a[j], b[j], b[i]], u = [[i / n, uvA], [(i + 1) / n, uvA], [(i + 1) / n, uvB], [i / n, uvB]]; if (s < 0) C.q(q, u, reg); else C.q([q[3], q[2], q[1], q[0]], [u[3], u[2], u[1], u[0]], reg); } };
function armCage(B, C, s, { from = null, ts, ease = () => 0, R = null, reg = 'arm' }) {
  let prev = from, pt = 0;
  if (from) { // shoulder cap: leans so the deltoid sits high and the armpit low
    const e = ease(.03), ring = Array.from({ length: 10 }, (_, i) => { const c = cos(i / 10 * TAU), t = .046 + .024 * c; return C.v(B.armPoint(s, t, i, e, R && R(t)), B.armW(s, t)); });
    quadRing(C, prev, ring, s, 0, .045, reg); prev = ring; pt = .045;
  }
  for (const t of ts) { const e = ease(t), ring = Array.from({ length: 10 }, (_, i) => C.v(B.armPoint(s, t, i, e, R && R(t)), B.armW(s, t))); if (prev) quadRing(C, prev, ring, s, pt, t, reg); prev = ring; pt = t; }
  return prev;
}
function handCage(B, C, s, wrist) {
  const N = s > 0 ? 'L' : 'R', tw = B.twist(.53), n0 = B.armIn(s), d = B.armDir(s), z0 = [0, 0, 1], k = B.f ? .93 : 1.04, big = lerp(1, B.T.arm, .35);
  const nor = add(n0.map((x) => x * cos(tw)), z0, -sin(tw)), wid = add(z0.map((x) => x * cos(tw)), n0, sin(tw)); // toward the palm; toward the thumb
  const O = add(add(B.S(s), d, .525), z0, .014), at = (a, w, p) => add(add(add(O, d, a * k), wid, w * k * big), nor, p * k * big), H = W({ ['hand' + N]: 1 }), Fw = W({ ['fingers' + N]: 1 }), HF = W({ ['hand' + N]: 1, ['fingers' + N]: 1 });
  // palm rows: five points on the palm side, five on the back
  const cross_ = (a, hw, t, arch, off = 0) => { const o = []; for (let i = 0; i < 10; i++) { const palm = i < 3 || i > 7, c = palm ? (i < 3 ? i : i - 10) : (5 - i), w = c / 2; o.push(C.v(at(a + (palm ? 0 : -.004) - abs(w) * .004 - (w < 0 ? .008 * -w * smoothstep(.06, .1, a) : 0), off + w * hw, palm ? t - arch * (1 - w * w) * .5 + (w > .4 ? .004 : 0) : -t * .82 - .006 * (1 - w * w)), H)); } return o; };
  const rows = [cross_(.028, .034, .0165, .002, .001), cross_(.055, .045, .0185, .006, .003), cross_(.086, .0465, .0165, .005, .001)];
  quadRing(C, wrist, rows[0], s, .53, .55, 'hand');
  const put = (q, u) => C.q(s < 0 ? q : [q[3], q[2], q[1], q[0]], s < 0 ? u : [u[3], u[2], u[1], u[0]], 'hand'), U = [[.5, .5], [.51, .5], [.51, .51], [.5, .51]];
  // the thumb leaves the side of the palm between rows 0 and 1
  for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) { if (r === 0 && i === 2) continue; const j = (i + 1) % 10; put([rows[r][i], rows[r][j], rows[r + 1][j], rows[r + 1][i]], U); }
  let base = [rows[0][2], rows[0][3], rows[1][3], rows[1][2]];
  const tubes = (b, segs) => { for (const g of segs) { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; put([b[i], b[j], g[j], g[i]], U); } b = g; } put([b[0], b[1], b[2], b[3]], U); };
  const seg4 = (c, ax, up, r1, r2, w) => { const sd = norm(cross(ax, up)).map((x) => x * s); return { c, ax, up, sd, r1, r2, w }; };
  { // thumb
    const dir = [[.047, .058, .013, .0155], [.069, .07, .0185, .0138], [.092, .077, .022, .0122], [.106, .079, .0235, .0085]];
    const segs = dir.map(([a, w, p, r], n) => { const ax = norm(add(at(...dir[min(3, n + 1)].slice(0, 3)), at(...dir[max(0, n - 1)].slice(0, 3)), -1)), pa = norm(add(nor, wid, -.75)), up = norm(add(pa, ax, -dot(pa, ax))), sd = norm(cross(up, ax)).map((x) => x * s), c = at(a, w, p), q = r * k * big;
      return [[-1, 1], [-1, -1], [1, -1], [1, 1]].map(([x, y]) => C.v(add(add(c, sd, -x * q), up, y * q * .92), H)); });
    tubes(base, segs);
  }
  // fingers: each keeps two palm-side and two back-side points of the last palm row
  const palmI = [8, 9, 0, 1, 2], backI = [7, 6, 5, 4, 3], L3 = rows[2];
  const spec = [[-.0345, .056, .0089, .3], [-.0118, .07, .0101, .22], [.0114, .075, .0105, .17], [.0345, .067, .0101, .13]];
  for (let j = 0; j < 4; j++) {
    const [w0, len, r, curl] = spec[j], b = [L3[palmI[j]], L3[palmI[j + 1]], L3[backI[j + 1]], L3[backI[j]]], segs = [];
    let ang = .05, c = [.093 - (j === 0 ? .007 : 0), w0, .001]; const st = [[.012, 1.06], [len * .42, 1], [len * .3, .93], [len * .2, .8]];
    st.forEach(([L, q], n) => { if (n) ang += curl * [0, 1, 1.25, .8][n]; c = [c[0] + cos(ang) * L, c[1] + (j - 1.5) * .0016, c[2] + sin(ang) * L]; const ax = add(d.map((x) => x * cos(ang)), nor, sin(ang)), up = add(nor.map((x) => x * cos(ang)), d, -sin(ang)), R = r * q * k * big, C0 = at(...c); segs.push([[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => C.v(add(add(C0, wid, x * R * 1.02), up, y * R), n ? Fw : HF))); });
    tubes(b, segs);
  }
}
function legCage(B, C, s, { from = null, ys, ease = () => 0, R = null, reg = 'leg' }) {
  let prev = from, py = .86;
  for (const y of ys) { const e = ease(y), ring = Array.from({ length: 10 }, (_, i) => { const p = B.legPoint(s, y, i, e, R && R(y)); if (s * p[0] < .003) p[0] = s * .003; return C.v(p, B.legW(s, y)); }); if (prev) quadRing(C, prev, ring, s, py, y, typeof reg === 'function' ? reg(y) : reg); prev = ring; py = y; }
  return prev;
}
function hipSplit(B, C, row, drop = .8, e = 0) { // joins the lowest torso row to two leg rings
  const c = C.v([0, drop - e, -.006], W({ hips: 2, thighL: .5, thighR: .5 }));
  return { L: [c, ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => row[k])], R: [c, row[0], ...[15, 14, 13, 12, 11, 10, 9, 8].map((k) => row[k])] };
}

/* ---------- 7. Texture atlas: one 1024 px sheet per person ---------- */
const AT = { head: [0, 0, 512, 512], top: [512, 0, 512, 288], topArm: [512, 288, 256, 160], outArm: [768, 288, 256, 160], out: [512, 448, 512, 288], hips: [0, 512, 512, 144], leg: [0, 656, 512, 240], blink: [0, 896, 342, 84],
  shoe: [512, 736, 256, 144], hair: [768, 736, 192, 144], hat: [768, 880, 256, 144], bag: [512, 880, 256, 144], sw: [352, 896, 160, 128] };
// u runs left to right and v top to bottom, both 0..1 inside an area
const inArea = (k, u, v) => { const [x, y, w, h] = AT[k]; return [(x + 1.5 + clamp(u) * (w - 3)) / 1024, 1 - (y + 1.5 + clamp(v) * (h - 3)) / 1024]; };
const SW = ['skin', 'skinDark', 'hair', 'hairDark', 'sole', 'white', 'metal', 'dark', 'accent', 'lens', 'topTrim', 'outTrim', 'botTrim', 'shoe', 'hatTrim', 'bagTrim'];
const swatch = (n) => { const i = SW.indexOf(n); return [(352 + 16 + (i % 5) * 32) / 1024, 1 - (896 + 16 + floor(i / 5) * 32) / 1024]; };

/* ---------- 8. Cel shading ----------
   Light falls in flat steps, shade is tinted cool rather than gray, and a thin rim of light picks out edges. */
const rampTex = (() => { const d = new Uint8Array(256); for (let i = 0; i < 256; i++) { const x = i / 255; d[i] = 255 * (smoothstep(.505, .52, x) * .84 + smoothstep(.83, .845, x) * .16); } const t = new THREE.DataTexture(d, 256, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const lines = { value: 0 };
const uSee = { value: new THREE.Vector4(0, 0, 0, 0) }; // where the player is, seen from the camera: people in between turn see-through
function celMaterial(map) {
  const m = new THREE.MeshToonMaterial({ map, gradientMap: rampTex, side: THREE.DoubleSide }); m.userData.blink = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uBlink = m.userData.blink; s.uniforms.uSee = uSee; s.uniforms.uSolid = m.userData.solid ??= { value: 0 };
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uBlink, uSolid; uniform vec4 uSee;
void main() {
      if (uSee.w > .5 && uSolid < .5) { float D = vViewPosition.z, H = uSee.z, k = D / H; vec2 o = (vViewPosition.xy - uSee.xy * k) / vec2(.5, 1.12) / mix(.55, 1., clamp(k, 0., 1.));
        float gone = max((1. - smoothstep(.7, 1.15, length(o))) * smoothstep(.45, .95, H - D) * .86, 1. - smoothstep(.8, 1.7, D)); ivec2 q = ivec2(gl_FragCoord.xy) & 3; int b = ((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + ((q.y >> 1) & 1);
        if (gone > (float(b) + .5) / 16.) discard; }`).replace('#include <map_fragment>', `
      vec2 tuv = vMapUv; vec2 e0 = vec2(${((512 * (.5 - .06 / .18)) / 1024).toFixed(5)}, ${(1 - 512 * (1 - (.095 + .005) / .245) / 1024).toFixed(5)}), e1 = e0 + vec2(342., 84.) / 1024.;
      if (uBlink > .5 && tuv.x > e0.x + .004 && tuv.x < e1.x - .004 && tuv.y > e0.y + .004 && tuv.y < e1.y - .006) tuv += vec2(0., ${((1024 - 896 - 84) / 1024).toFixed(5)}) - e0;
      diffuseColor *= textureGrad(map, tuv, dFdx(vMapUv), dFdy(vMapUv));`)
      .replace('#include <opaque_fragment>', `float rim = smoothstep(.70, .74, 1. - abs(dot(normal, normalize(vViewPosition)))) * smoothstep(.0, .25, normal.y + .25 * normal.x);
      outgoingLight += diffuseColor.rgb * rim * .3;\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'cel'; return m;
}
const inkMat = new THREE.MeshBasicMaterial({ color: '#2a2030', side: THREE.BackSide });
inkMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * .0032;'); };

/* ---------- 9. Color helpers ---------- */
const hex = (c) => new THREE.Color(c), css = (c) => `#${(c.isColor ? c : hex(c)).getHexString()}`;
const tint = (c, k, toward = '#3a2352') => css(hex(c).lerp(hex(toward), k)), light = (c, k) => css(hex(c).lerp(hex('#fff4e0'), k));
const lum = (c) => { const h = hex(c); return h.r * .3 + h.g * .59 + h.b * .11; };

/* ---------- 10. Painting a face, like an illustration ---------- */
const HX = (x) => (.5 + x / .18) * 512, HY = (y) => (1 - (y + .005) / .245) * 512;
function paintHead(c, P) {
  const F = P.face, skin = P.skin, sh = tint(skin, .24, '#7a2440'), dk = tint(skin, .55, '#4a1430'), f = P.sex === 'f', brow = lum(P.hairColor) > .45 ? tint(P.hairColor, .35, '#5a3a22') : css(P.hairColor);
  c.save(); c.beginPath(); c.rect(0, 0, 512, 512); c.clip(); c.fillStyle = skin; c.fillRect(0, 0, 512, 512); c.lineCap = c.lineJoin = 'round';
  const path = (pts, close) => { c.beginPath(); pts.forEach((p, i) => (i ? (p.length > 2 ? c.bezierCurveTo(HX(p[0]), HY(p[1]), HX(p[2]), HY(p[3]), HX(p[4]), HY(p[5])) : c.lineTo(HX(p[0]), HY(p[1]))) : c.moveTo(HX(p[0]), HY(p[1])))); if (close) c.closePath(); };
  const oval = (x, y, rx, ry, col, al = 1, rot = 0) => { c.globalAlpha = al; c.fillStyle = col; c.beginPath(); c.ellipse(HX(x), HY(y), rx * 2844, ry * 2090, rot, 0, TAU); c.fill(); c.globalAlpha = 1; };
  const line = (pts, col, w, al = 1) => { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; path(pts); c.stroke(); c.globalAlpha = 1; };
  // warmth on cheeks and nose
  for (const s of [1, -1]) { oval(s * .0475, .083, .0125, .0065, '#e0524a', f ? .13 : .07, s * -.25); }
  if (F.freckles) { const r = rng(F.seed); for (let i = 0; i < 26; i++) oval((r() * 2 - 1) * .05, .078 + r() * .022, .0009, .0011, dk, .4); }
  if (P.stubble) { c.globalAlpha = .2; c.fillStyle = tint(P.hairColor, .3); path([[-.09, .1], [-.055, .062], [-.032, .063, -.018, .069, 0, .061], [.018, .069, .032, .063, .055, .062], [.09, .1], [.09, -.01], [-.09, -.01]], true); c.fill(); c.globalAlpha = 1; }
  // age
  if (F.age > .3) { const a = F.age * .55; for (const s of [1, -1]) { line([[s * .0165, .072], [s * .026, .065, s * .029, .055, s * .0285, .047]], sh, 3.2, a); line([[s * .051, .112], [s * .056, .1115, s * .058, .11, s * .061, .107]], sh, 2.4, a); line([[s * .02, .1], [s * .028, .095, s * .038, .096, s * .043, .1]], sh, 2.6, a); } if (F.age > .6) for (const y of [.158, .167]) line([[-.03, y], [-.01, y + .004, .01, y + .004, .03, y]], sh, 2.4, a * .8); }
  const ex = F.eyeX, ey = .1135, ew = .0166 * F.eyeS, eh = .0099 * F.eyeS * F.eyeOpen, tilt = F.eyeTilt;
  for (const s of [1, -1]) {
    const X = (a) => s * (ex + a * ew), inn = [X(-1), ey - .0018 - tilt * .5], outn = [X(1), ey + .001 + tilt];
    const lid = [inn, [X(-.62), ey + eh * 1.05, X(.35), ey + eh * 1.35 + tilt * .5, ...outn]], low = [[X(.55), ey - eh * .95, X(-.4), ey - eh * 1.05, ...inn]], almond = [...lid, ...low];
    line([[X(-.8), ey + eh * .95], [X(-.3), ey + eh * 1.75, X(.5), ey + eh * 1.75, X(1.12), ey + eh * .75 + tilt]], sh, 3.4); // fold of the lid
    c.save(); path(almond, true); c.fillStyle = css(hex('#fbf6ef').lerp(hex(skin), .13)); c.fill(); c.clip();
    const ix = s * (ex - .0004) + F.gaze * .003, iy = ey + .0006, ir = .0092 * F.eyeS;
    oval(ix, iy, ir, ir * 1.36, tint(P.eyes, .6, '#120a18')); oval(ix, iy - .0004, ir * .8, ir * 1.08, P.eyes); oval(ix, iy - ir * .5, ir * .56, ir * .44, light(P.eyes, .5), .75); oval(ix, iy, ir * .42, ir * .58, '#130c14');
    c.globalAlpha = .3; c.fillStyle = '#4a3a70'; path([[X(-1.2), ey + .02], [X(1.2), ey + .02], [X(1.2), ey + eh * .55], [X(0), ey + eh * .75, X(-.5), ey + eh * .6, X(-1.2), ey + eh * .3]], true); c.fill(); c.globalAlpha = 1;
    oval(ix + .0026, iy + .0034, .0019, .0024, '#fff'); oval(ix - .003, iy - .0036, .001, .0012, '#fff', .8); c.restore();
    // upper lid and lashes: thick, tapering
    const th = f ? .0036 : .0024; c.fillStyle = f ? '#1c1218' : tint(brow, .55, '#120a10');
    path([inn, [X(-.62), ey + eh * 1.05, X(.35), ey + eh * 1.35 + tilt * .5, ...outn], ...(f ? [[X(1.26), ey + .0052 + tilt]] : [[X(1.08), ey + .0012 + tilt]]), [X(.8), ey + eh * 1.28 + th + tilt, X(-.5), ey + eh * 1.2 + th, ...inn]], true); c.fill();
    line([[X(.92), ey - .001 + tilt * .8], [X(.5), ey - eh * .95, X(0), ey - eh * 1.02, X(-.45), ey - eh * .86]], dk, 2.2, .55);
    // brow
    const by = ey + F.browY, bt = F.browT, bx = (a) => s * (ex - .0015 + a * .0205), ar = F.browArch;
    c.fillStyle = brow; path([[bx(-1), by - bt - F.browTilt], [bx(-.4), by + ar - bt * .8, bx(.4), by + ar * 1.6 - bt * .6, bx(1.08), by - .003 + F.browTilt * .4], [bx(.4), by + ar * 1.6 + bt * 1.5, bx(-.4), by + ar + bt * 1.7, bx(-1), by + bt - F.browTilt]], true); c.fill();
  }
  // nose and mouth
  for (const s of [1, -1]) { oval(s * .0062 * F.noseW, .0672, .0036, .0022, dk, .75, s * -.35); line([[s * .0128 * F.noseW, .0705], [s * .0158 * F.noseW, .073, s * .0155 * F.noseW, .078, s * .0125 * F.noseW, .0805]], sh, 3, .8); }
  const my = .0472, mw = F.mouthW, sm = F.smile, lp = F.lip, lipC = P.lipColor || css(hex(skin).lerp(hex('#a8283c'), f ? .42 : .24));
  const corner = my + sm; c.fillStyle = tint(lipC, .12); path([[-mw, corner], [-mw * .6, my + .0036 * lp + sm * .5, -.007, my + .0066 * lp, 0, my + .0046 * lp], [.007, my + .0066 * lp, mw * .6, my + .0036 * lp + sm * .5, mw, corner], [mw * .5, my - .0004, -mw * .5, my - .0004, -mw, corner]], true); c.fill();
  c.fillStyle = light(lipC, .1); path([[-mw * .94, corner - .0004], [-mw * .5, my - .0002, mw * .5, my - .0002, mw * .94, corner - .0004], [mw * .55, my - .0095 * lp, -mw * .55, my - .0095 * lp, -mw * .94, corner - .0004]], true); c.fill();
  oval(.002, my - .0042 * lp, .006, .0013, '#fff', f ? .3 : .12);
  if (F.teeth) { c.save(); path([[-mw * .82, corner - .0002], [-mw * .4, my + .0012, mw * .4, my + .0012, mw * .82, corner - .0002], [mw * .42, my - .0075, -mw * .42, my - .0075, -mw * .82, corner - .0002]], true); c.fillStyle = '#5a1622'; c.fill(); c.clip(); c.fillStyle = '#fffaf2'; c.fillRect(HX(-mw), HY(my + .003), mw * 2 * 2844, 14); c.restore(); }
  line([[-mw * 1.03, corner + .0004], [-mw * .5, my - .0006, mw * .5, my - .0006, mw * 1.03, corner + .0004]], tint(lipC, .62, '#30101c'), 3.2);
  for (const s of [1, -1]) line([[s * mw * 1.03, corner + .0004], [s * (mw * 1.03 + .0018), corner + .0026]], sh, 3); line([[-.007, my - .0135], [-.003, my - .0152, .003, my - .0152, .007, my - .0135]], sh, 3, .7);
  c.restore();
  // the same eyes, closed, for blinking
  const [bx0, by0, bw, bh] = AT.blink; c.save(); c.beginPath(); c.rect(bx0, by0, bw, bh); c.clip(); c.drawImage(c.canvas, HX(-.06), HY(.135), bw, bh, bx0, by0, bw, bh); c.translate(bx0 - HX(-.06), by0 - HY(.135));
  for (const s of [1, -1]) { const X = (a) => s * (ex + a * ew); c.fillStyle = skin; c.beginPath(); c.ellipse(HX(s * ex), HY(ey), ew * 1.3 * 2844, eh * 1.55 * 2090, 0, 0, TAU); c.fill(); line([[X(-1), ey - .001], [X(-.4), ey - eh * .95, X(.5), ey - eh * .95, X(1.1), ey + tilt]], f ? '#1c1218' : tint(brow, .55, '#120a10'), f ? 7 : 5); line([[X(-.7), ey + eh * .5], [X(-.2), ey + eh * 1.0, X(.4), ey + eh * 1.0, X(.95), ey + eh * .4]], sh, 3); }
  c.restore();
}

/* ---------- 11. The head ----------
   Drawn as outlines: seven profile lines from the chin to the crown, from straight ahead round to the back.
   Each entry is [distance out, height above the chin] in metres. */
const MER = [0, .384, .785, 1.187, PI / 2, 2.356, PI];
const HT = [
  [[.03, .012], [.06, .002], [.078, 0], [.09, .012], [.0862, .027], [.0925, .047], [.0925, .064], [.0915, .082], [.0885, .112], [.0965, .136], [.0955, .165], [.082, .198], [.05, .223], [0, .231]],
  [[.03, .012], [.058, .004], [.076, .004], [.0868, .015], [.0865, .03], [.0912, .048], [.092, .065], [.093, .084], [.088, .112], [.0965, .136], [.096, .165], [.083, .198], [.05, .223], [0, .231]],
  [[.03, .016], [.055, .012], [.07, .016], [.0798, .026], [.0835, .038], [.0868, .052], [.0888, .068], [.0912, .087], [.0872, .113], [.0912, .137], [.0918, .165], [.082, .198], [.05, .223], [0, .231]],
  [[.03, .02], [.052, .022], [.062, .03], [.0688, .04], [.0728, .052], [.0758, .063], [.078, .077], [.08, .093], [.0798, .115], [.0828, .138], [.0848, .165], [.078, .197], [.05, .222], [0, .231]],
  [[.03, .02], [.05, .03], [.0575, .038], [.0628, .048], [.0658, .059], [.0682, .07], [.0702, .083], [.0722, .098], [.0738, .117], [.0762, .139], [.0788, .165], [.074, .196], [.05, .221], [0, .231]],
  [[.03, .02], [.05, .03], [.056, .042], [.062, .053], [.069, .066], [.075, .078], [.08, .091], [.0845, .105], [.089, .123], [.092, .143], [.0915, .167], [.081, .197], [.05, .221], [0, .231]],
  [[.03, .02], [.052, .03], [.06, .042], [.068, .054], [.078, .067], [.087, .08], [.094, .093], [.099, .107], [.1035, .125], [.1055, .145], [.102, .169], [.087, .198], [.053, .221], [0, .231]],
];
function rollFace(r, T) {
  const f = T.sex === 'f', u = (a, b) => lerp(a, b, r()), age = r() < .3 ? u(.35, 1) : 0;
  return { seed: floor(r() * 1e6), full: T.face, jaw: f ? u(-.55, .05) : u(-.15, .8), chinW: u(-.5, .6), chinL: u(-.004, .005), cheek: u(-.3, .8), wide: u(.96, 1.04), age,
    noseL: u(-.003, .003), noseW: f ? u(.82, 1.05) : u(.95, 1.28), noseP: f ? u(.75, 1.05) : u(.9, 1.3), bridge: u(.6, 1.35), noseUp: f ? u(-.1, .8) : u(-.6, .5),
    eyeX: u(.0305, .0335), eyeS: f ? u(1.02, 1.16) : u(.92, 1.04), eyeOpen: u(.88, 1.08), eyeTilt: u(-.0008, .0022), gaze: 0, browY: f ? u(.0195, .023) : u(.0165, .0205), browT: f ? u(.0011, .0019) : u(.002, .0033), browArch: f ? u(.0025, .005) : u(.0008, .003), browTilt: u(-.0018, .001),
    mouthW: u(.0195, .0245), smile: u(.0028, .0066), lip: f ? u(.95, 1.4) : u(.6, 1), teeth: r() < .2, freckles: r() < .14, ear: u(.88, 1.1) };
}
function makeHead(F, T) {
  const f = T.sex === 'f', full = max(0, F.full), thin = max(0, -F.full);
  const M = HT.map((m, i) => curve(m.map(([rad, y], j) => {
    const low = bump(j, 3.4, 2.1), side = [0, .5, 1, 1.05, .8, .25, 0][i], front = [1, .8, .2, 0, 0, 0, 0][i];
    let d = rad * F.wide; d += low * side * (.0065 * F.jaw + .0105 * full - .0035 * thin - (f ? .003 : 0)); d += bump(j, 6.6, 1.3) * [0, .3, 1, .8, .3, 0, 0][i] * (.0028 * F.cheek + .006 * full - .002 * thin);
    d += bump(j, 3, .9) * [0, .8, .6, .2, 0, 0, 0][i] * .004 * F.chinW; if (i > 3 && j < 5) d += full * .008; const yy = y + bump(j, 2.8, 1) * front * (F.chinL - full * .001) + (j < 3 ? front * -full * .004 : 0);
    if (f && j === 9) d -= .0022 * [1, 1, .8, .4, 0, 0, 0][i];
    return [j, [d, yy]];
  })));
  const base = (ph, t) => { const a = abs(ph); let i = 0; while (i < 5 && a > MER[i + 1]) i++; const q = M.map((m) => m(t)), h = MER[i + 1] - MER[i], x = (a - MER[i]) / h, G = (k) => q[k < 0 ? -k : k > 6 ? 12 - k : k], pos = (k) => (k < 0 ? -MER[-k] : k > 6 ? TAU - MER[12 - k] : MER[k]);
    const o = [0, 1].map((d) => { const m0 = (G(i + 1)[d] - G(i - 1)[d]) / (pos(i + 1) - pos(i - 1)) * h, m1 = (G(i + 2)[d] - G(i)[d]) / (pos(i + 2) - pos(i)) * h, x2 = x * x, x3 = x2 * x; return (2 * x3 - 3 * x2 + 1) * G(i)[d] + (x3 - 2 * x2 + x) * m0 + (3 * x2 - 2 * x3) * G(i + 1)[d] + (x3 - x2) * m1; });
    return [o[0] * sin(ph), o[1], o[0] * cos(ph)]; };
  // features pushed out of, or into, the front of the face
  const tip = .0775 + F.noseL, nose = curve([[.058, 0], [.0635, .001], [.068, .0155 * F.noseP], [tip, .0235 * F.noseP + F.noseUp * .001], [tip + .009, .0185 * F.noseP], [.1, .0115 * F.bridge * F.noseP], [.117, .0058 * F.bridge], [.133, .001], [.15, 0]]), noseWd = curve([[.06, .0115], [.068, .0115], [tip, .0105], [.09, .0082], [.115, .0074], [.14, .011]]);
  const surf = (ph, t) => {
    const p = base(ph, t); if (p[2] < .02) return p; const [x, y] = p, ax = abs(x);
    let z = 0; if (y > .055 && y < .152) z += nose(y) * exp(-((ax / (noseWd(y) * F.noseW)) ** 2.4)); z += .0075 * F.noseP * bump(ax, .0125 * F.noseW, .0052) * bump(y, .0728, .0062);
    z -= .0062 * bump(ax, F.eyeX - .004, .0165) * bump(y, .1155, .0115); z += .0042 * bump(ax, F.eyeX, .0115) * bump(y, .1125, .0085);
    z += .0036 * F.lip * bump(ax, 0, .016) * bump(y, .0512, .0042) + .0042 * F.lip * bump(ax, 0, .0145) * bump(y, .0418, .0045) - .0026 * bump(ax, 0, .02) * bump(y, .0468, .0021) - .0018 * bump(ax, 0, .004) * bump(y, .059, .005);
    z -= F.age * .0022 * bump(ax, .0265, .004) * bump(y, .058, .012);
    return [x, y, p[2] + z];
  };
  return { F, base, surf, T };
}
const headUV = (p, ph) => { const x = abs(ph) < 1.25 ? p[0] : sign(ph || 1) * max(abs(p[0]), .0775); return [HX(x) / 1024, 1 - HY(p[1]) / 1024]; };
function addHead(Sk, B, H, q) { // q: detail, 1 = close up
  const S = B.hs, O = B.headAt, put = (p) => [O[0] + p[0] * S, O[1] + p[1] * S, O[2] + p[2] * S], K = round2(q ? 80 : 40), w = W({ head: 1 });
  const ts = []; const seg = (a, b, n) => { for (let i = 0; i < n; i++) ts.push(lerp(a, b, i / n)); }; seg(0, 2, q ? 4 : 2); seg(2, 9.2, q ? 46 : 22); seg(9.2, 13, q ? 12 : 7); ts.push(13);
  const phs = Array.from({ length: K + 1 }, (_, i) => { const s = i / K * 2 - 1; return PI * (.45 * s + .55 * s ** 3); });
  Sk.grid(ts.map((t) => phs.map((ph) => { const p = H.surf(ph, t); return { p: put(p), uv: headUV(p, ph), w }; })));
  B.putHead = put; return { phs, ts, put, w };
}
const round2 = (x) => 2 * Math.round(x / 2);
function addEars(Sk, B, H, q) {
  const put = B.putHead, w = W({ head: 1 }), n = q ? 18 : 9, k = H.F.ear;
  for (const s of [1, -1]) {
    const c = H.base(s * 1.66, 7.6), rho = q ? [0, .35, .62, .78, .92, 1, .97, .72] : [0, .55, .85, 1, .72], out = q ? [.0035, .0035, .0055, .0115, .0135, .0115, .006, -.004] : [.0035, .005, .0125, .01, -.004];
    Sk.grid(rho.map((r, i) => Array.from({ length: n }, (_, j) => { const th = j / n * TAU, cy = sin(th), cz = cos(th), y = r * .0325 * k * cy, z = r * k * .0185 * cz * (1 + .3 * cy) * (cy < -.3 ? .85 : 1), y2 = y * .97 - z * -.22, z2 = z * .97 - y * .24;
      const fl = out[i] * (.62 - .5 * cz) * 1.5 + (i > 2 && i < rho.length - 1 ? .002 : 0) - (i === rho.length - 1 ? .004 : 0); return { p: put([c[0] + s * fl, c[1] + .008 + y2, c[2] + .002 + z2]), uv: swatch(i < (q ? 3 : 2) ? 'skinDark' : 'skin'), w }; })), { wrap: true, flip: s < 0 });
  }
}

/* ---------- 12. Hair ----------
   A shell that rises out of the scalp along a drawn hairline, combed into chunky locks,
   plus falls, tails and buns where the style needs them. */
const clump = (x) => abs(sin(x)) ** .55; // rounded locks with sharp valleys between
const LINE = { // height of the hairline from the forehead, past the temple and ear, to the nape
  man: curve([[0, .188], [.35, .189], [.6, .181], [.85, .16], [1.08, .136], [1.24, .106], [1.4, .102], [1.5, .137], [1.8, .137], [2.0, .1], [2.3, .058], [PI, .04]]),
  woman: curve([[0, .186], [.35, .185], [.6, .176], [.85, .158], [1.08, .137], [1.26, .118], [1.42, .118], [1.52, .138], [1.8, .138], [2.0, .1], [2.3, .06], [PI, .044]]),
  cover: curve([[0, .184], [.4, .18], [.7, .165], [.95, .14], [1.1, .1], [1.3, .06], [PI, .03]]),
};
const HAIR = {
  buzz: { line: 'man', T: () => .0042, lock: 0 },
  crop: { line: 'man', T: (a, y, p) => .008 + .012 * smoothstep(.16, .22, y), comb: (p) => p[0] * 95 + 2 * sin(p[2] * 40), lock: .0045 },
  quiff: { line: 'man', T: (a, y, p) => .006 + .034 * smoothstep(.165, .215, y) * smoothstep(-.09, .07, p[2]) + .008 * smoothstep(.17, .22, y), comb: (p) => p[0] * 88 + 10 * p[2], lock: .006 },
  sidepart: { line: 'man', T: (a, y, p) => .0075 + .019 * smoothstep(.16, .215, y) * (1 - .85 * bump(p[0], .034, .008)) * (p[0] < .034 ? 1 : .6), comb: (p) => p[2] * 85 + (p[0] - .034) * 38, lock: .005 },
  messy: { line: 'man', T: (a, y, p) => .012 + .017 * smoothstep(.14, .215, y), comb: (p) => atan(p) * 7 + 3 * sin(p[2] * 55) + p[1] * 40, lock: .011, edge: .007 },
  curls: { line: 'man', T: (a, y) => .018 + .014 * smoothstep(.14, .215, y), knots: .012 },
  afro: { line: 'woman', T: (a, y) => .05 + .012 * smoothstep(.1, .2, y), knots: .008, drop: true },
  pixie: { line: 'woman', T: (a, y, p) => .01 + .017 * smoothstep(.15, .215, y), comb: (p) => p[2] * 60 + p[0] * 45, lock: .006, bangs: .022 },
  bob: { line: 'cover', T: (a, y) => .013 + .007 * smoothstep(.16, .215, y), comb: (p, ph) => ph * 13, lock: .0045, fall: { len: .012, flare: .014, lock: 13, front: .92 }, bangs: .034 },
  long: { line: 'cover', T: (a, y, p) => .011 + .008 * smoothstep(.16, .215, y) - .009 * bump(p[0], .012, .005) * smoothstep(.17, .2, y), comb: (p, ph) => ph * 12, lock: .004, fall: { len: -.2, flare: .004, lock: 12, front: 1.0, wave: 0 } },
  wavy: { line: 'cover', T: (a, y, p) => .015 + .01 * smoothstep(.16, .215, y) - .009 * bump(p[0], -.02, .006) * smoothstep(.17, .2, y), comb: (p, ph) => ph * 10 + sin(p[1] * 80), lock: .006, fall: { len: -.135, flare: .016, lock: 10, front: .95, wave: .011 } },
  ponytail: { line: 'woman', T: (a, y) => .0065 + .004 * smoothstep(.17, .215, y), comb: (p) => atan(p) * 11, lock: .0028, tail: 'pony' },
  bun: { line: 'woman', T: (a, y) => .0065 + .004 * smoothstep(.17, .215, y), comb: (p) => atan(p) * 11, lock: .0028, tail: 'bun' },
  bald: null,
};
const atan = (p) => Math.atan2(p[0], p[1] - .1);
const HAIR_M = ['buzz', 'crop', 'quiff', 'sidepart', 'messy', 'curls', 'bald'], HAIR_F = ['pixie', 'bob', 'long', 'wavy', 'ponytail', 'bun', 'afro', 'curls'];
const knot = (p, k) => { const s = 105; return k * (abs(sin(p[0] * s + 1.3 * sin(p[2] * 60))) ** .7 * .5 + abs(sin(p[1] * s * .9 + p[0] * 40)) ** .7 * .5 + abs(sin(p[2] * s + p[1] * 50)) ** .7 * .4); };
function addHair(Sk, B, H, name, q, hat) {
  const st = HAIR[name]; if (!st) return; const put = B.putHead, w = W({ head: 1 }), K = q ? 104 : 44, rows = q ? 48 : 20, L = LINE[st.line], hu = (ph, v) => inArea('hair', ph / TAU + .5, v);
  const T = (a, y, p) => { let d = st.T(a, y, p); if (hat) d = min(d, lerp(d, .006, smoothstep(.135, .155, y + (a > 1.2 ? .012 : 0)))); return d; };
  Sk.grid(Array.from({ length: rows + 1 }, (_, i) => { const t = lerp(1.2, 13, i / rows); return Array.from({ length: K + 1 }, (_, j) => {
    const ph = (j / K * 2 - 1) * PI, a = abs(ph), p = H.base(ph, t), p1 = H.base(ph, min(13, t + .3)), p2 = H.base(ph + .05, t), n0 = norm(cross(add(p2, p, -1), add(p1, p, -1))), n = t > 12.4 ? norm([p[0] * 4, 1, p[2] * 4]) : n0; if (dot(n, [p[0], p[1] - .1, p[2]]) < 0) for (let k = 0; k < 3; k++) n[k] *= -1;
    let e = L(a) + (st.edge || 0) * sin(ph * 17); if (st.bangs && !hat) e -= st.bangs * smoothstep(.95, .55, a) * (1 - .22 * clump(ph * 9 + 1)); if (name === 'afro') e = lerp(e, .1, smoothstep(.9, 1.3, a)) - (a > 1.3 ? .02 : 0);
    const d = p[1] - e, rise = sqrt(clamp(d / .03)), fade = st.drop ? smoothstep(-.02, .06, d) : 1; let h = -.0045;
    if (d > -.004) { let k = T(a, p[1], p); if (st.comb && !hat) k += st.lock * (clump(st.comb(p, ph) * 1) - .6) * (t > 12 ? (13 - t) : 1); if (st.knots) k += knot(p, st.knots * (hat && p[1] > .15 ? .2 : 1)) - st.knots * .5; h = lerp(-.0045, k * fade, rise); }
    return { p: put(add(p, n, h)), uv: hu(ph, 1 - i / rows), w };
  }); }));
  const fall = st.fall; if (fall) { // hair hanging from the crown past the jaw
    const n = q ? 72 : 30, m = q ? 26 : 11, a0 = fall.front, top = .165;
    for (const inner of [0, 1]) Sk.grid(Array.from({ length: m + 1 }, (_, i) => { const v = i / m; return Array.from({ length: n + 1 }, (_, j) => {
      const s = j / n * 2 - 1, ph0 = s * (PI - a0), ph = PI + ph0, back = 1 - abs(s) ** 2.2, tipY = fall.len - .012 * clump(s * fall.lock * 1.3) * (fall.len < 0 ? 1.6 : .7) + .02 * abs(s) ** 3 * (fall.len < 0 ? 1 : -.6), y = lerp(top, tipY, v);
      const yr = max(y, .125), t = 8 + (yr - .115) / .021, p = H.base(ph > PI ? ph - TAU : ph, clamp(t, 5, 10.6)), r0 = hypot(p[0], p[2]) + .012 + (hat ? -.004 : .003);
      const under = smoothstep(.12, .0, y), low = smoothstep(.0, -.1, y); let r = r0 + fall.flare * smoothstep(.14, .02, y) * (y < .02 ? smoothstep(-.12, .02, y) * .4 + .6 : 1) + .0055 * (clump(s * fall.lock * 2) - .5) * smoothstep(0, .25, v) - .01 * under * back;
      if (fall.wave) r += fall.wave * sin(y * 78 + s * 6) * smoothstep(.12, .03, y); r -= inner * .012; if (v > .97) r -= .005; r -= .016 * smoothstep(.1, 0, v);
      let x = r * sin(ph), z = r * cos(ph); if (low > 0) { x *= 1 - .3 * low; z = lerp(z, min(z, -.088 - .012 * back) - .004, smoothstep(-.02, -.075, y)); }
      const wn = smoothstep(.01, -.12, y) * .75; return { p: put([x, y, z]), uv: hu(ph0, v), w: W({ head: 1 - wn, chest: wn }) };
    }); }), { flip: !inner });
  }
  if (st.tail) { const pts = st.tail === 'pony' ? [[.186, -.088, .012], [.2, -.115, .017], [.197, -.147, .026], [.165, -.172, .031], [.115, -.178, .031], [.06, -.17, .026], [.015, -.157, .016], [-.012, -.148, .003]] : [[.2, -.07, .012], [.212, -.085, .028], [.224, -.1, .036], [.235, -.113, .034], [.243, -.123, .022], [.246, -.127, .002]];
    const c = curve(pts.map((p, i) => [i / (pts.length - 1), p])), n = q ? 28 : 12, m = q ? 24 : 10;
    Sk.grid(Array.from({ length: m + 1 }, (_, i) => { const v = i / m, [y, z, r] = c(v), [y1, z1] = c(min(1, v + .04)), [y0, z0] = c(max(0, v - .04)), d = norm([0, y1 - y0, z1 - z0]), up = cross([1, 0, 0], d); return Array.from({ length: n }, (_, j) => { const th = j / n * TAU, R = r * (1 + .16 * (clump(th * 2.5 + (st.tail === 'bun' ? v * 5 : v)) - .5)) * (hat ? .9 : 1); return { p: put([cos(th) * R, y + up[1] * sin(th) * R, z + up[2] * sin(th) * R]), uv: hu(th - PI, v), w }; }); }), { wrap: true });
    const ty = pts[0]; Sk.grid([-1, 0, 1].map((k) => Array.from({ length: 14 }, (_, j) => { const th = j / 14 * TAU, R = ty[2] + .0055 - abs(k) * .003; return { p: put([cos(th) * R, ty[0] + sin(th) * R * .8 + k * .003, ty[1] - .008 - k * .005]), uv: swatch('accent'), w }; })), { wrap: true, flip: true });
  }
}
function addBeard(Sk, B, H, kind, q) {
  if (!kind) return; const put = B.putHead, w = W({ head: 1 }), K = q ? 84 : 36, rows = q ? 44 : 18, full = kind === 'full', big = kind === 'big';
  const edge = curve(kind === 'goatee' ? [[0, .034], [.2, .036], [.3, .045], [.38, .03], [.5, -.02], [1.6, -.06]] : [[0, .034], [.18, .036], [.3, .058], [.42, .066], [.6, .06], [.85, .064], [1.05, .082], [1.2, .112], [1.38, .135], [1.5, .0], [1.6, -.06]]);
  Sk.grid(Array.from({ length: rows + 1 }, (_, i) => { const t = lerp(.6, 8.7, i / rows); return Array.from({ length: K + 1 }, (_, j) => {
    const ph = (j / K * 2 - 1) * 1.62, a = abs(ph), p = H.surf(ph, t), n = norm([p[0], (p[1] - .075) * .75, p[2] * 1.05]), x = abs(p[0]);
    const d1 = edge(a) - p[1], d2 = min(.0065 - abs(p[1] - (.0578 - x * .16)) , .026 - x, x > .003 ? 1 : .004), s1 = sqrt(clamp(d1 / .016)), s2 = kind === 'goatee' || full || big || kind === 'tash' ? sqrt(clamp(d2 / .006)) : 0, T = (big ? .017 + .02 * bump(p[0], 0, .05) * smoothstep(.05, 0, p[1]) : .0075) + .0022 * (clump(ph * 14 + p[1] * 30) - .5) * 1.6;
    const h = kind === 'tash' ? lerp(-.004, .0075, s2) : max(lerp(-.004, T, s1), lerp(-.004, .0065, s2)); return { p: put(add(p, n, h)), uv: inArea('hair', .5 + ph / TAU, .4 + .4 * (1 - i / rows)), w }; }); }));
}
function paintHair(c, P) {
  const [x, y, w, h] = AT.hair, col = css(P.hairColor), r = rng(7); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = col; c.fillRect(x, y, w, h);
  for (let i = 0; i < 46; i++) { const u = r() * w, W2 = 1 + r() * 3.2; c.fillStyle = r() < .5 ? tint(col, .3) : light(col, .14); c.globalAlpha = .5; c.beginPath(); const y0 = r() * h * .5, l = h * (.3 + r() * .6); c.moveTo(x + u, y + y0); c.quadraticCurveTo(x + u + W2, y + y0 + l / 2, x + u, y + y0 + l); c.quadraticCurveTo(x + u - W2, y + y0 + l / 2, x + u, y + y0); c.fill(); }
  c.globalAlpha = .3; c.fillStyle = light(col, .4); for (let i = 0; i < 17; i++) { if (i % 6 === 5) continue; const u = (i + .15) * w / 17; c.beginPath(); const t = 27 + 3 * sin(i * 1.7); c.moveTo(x + u, y + t); c.lineTo(x + u + w / 19, y + t); c.lineTo(x + u + w / 24, y + t + 6); c.lineTo(x + u + w / 40, y + t + 9 + r() * 5); c.lineTo(x + u + 1, y + t + 6); c.fill(); }
  c.restore();
}

/* ---------- 13. Clothes ----------
   Every garment is cut from the wearer's own body mesh with room added, so any item fits any body type.
   Cloth hangs from the widest point above it instead of clinging. */
const Y0 = .78, Y1 = 1.5; // heights covered by a top's texture
const garmentUV = (torso, arm) => (t, r) => (r === 'arm' ? inArea(arm, t[0], t[1] / .53) : inArea(torso, t[0], (Y1 - t[1]) / (Y1 - Y0)));
const TOPS = {
  tee: { name: 'T-shirt', ease: .013, fall: .28, hem: .875, sleeve: .19, wide: .015, neck: 'crew' },
  vneck: { name: 'V-neck tee', ease: .009, fall: .5, hem: .89, sleeve: .15, wide: .01, neck: 'v' },
  polo: { name: 'Polo', ease: .012, fall: .35, hem: .88, sleeve: .19, wide: .012, neck: 'crew', collar: 'soft' },
  shirt: { name: 'Button-up', ease: .013, fall: .3, hem: .87, sleeve: .5, wide: .012, neck: 'crew', collar: 'shirt', cuff: .75 },
  tucked: { name: 'Tucked shirt', ease: .01, fall: .5, hem: .97, sleeve: .5, wide: .01, neck: 'crew', collar: 'shirt', cuff: .75, tuck: true },
  long: { name: 'Long sleeve', ease: .01, fall: .45, hem: .885, sleeve: .505, wide: .009, neck: 'crew', cuff: .5 },
  sweater: { name: 'Sweater', ease: .022, fall: .2, hem: .9, sleeve: .5, wide: .02, neck: 'crew', cuff: .85, gather: .7, thick: .006 },
  tank: { name: 'Tank top', ease: .009, fall: .45, hem: .885, sleeve: 0, neck: 'scoop' },
  dress: { name: 'Dress', ease: .009, fall: .8, hem: .98, sleeve: .12, wide: .012, neck: 'v', tuck: true, dress: { skirt: .5, flare: .075, waist: 1.08, pleats: 7, soft: true } },
};
const OUTERS = {
  none: null,
  hoodie: { name: 'Hoodie', ease: .03, fall: .16, hem: .87, sleeve: .5, wide: .027, neck: 'crew', cuff: .85, gather: .6, hood: true, thick: .007 },
  flannel: { name: 'Open shirt', ease: .026, fall: .1, hem: .85, sleeve: .5, wide: .021, open: .3, collar: 'shirt', cuff: .7 },
  denim: { name: 'Denim jacket', ease: .028, fall: .22, hem: .93, sleeve: .51, wide: .023, open: .24, collar: 'shirt', cuff: .7, thick: .006 },
  bomber: { name: 'Bomber', ease: .034, fall: .1, hem: .915, sleeve: .5, wide: .031, open: .2, collar: 'stand', cuff: .92, gather: .75, thick: .008 },
  blazer: { name: 'Blazer', ease: .026, fall: .3, hem: .83, sleeve: .51, wide: .02, open: .19, thick: .006, collar: 'lapel' },
  vest: { name: 'Puffer vest', ease: .037, fall: .15, hem: .9, sleeve: 0, open: .22, collar: 'stand', puff: .013, thick: .01 },
};
const BOTTOMS = {
  slim: { name: 'Slim jeans', hem: .07, ease: .0065, hold: .1, waist: 1.02, paint: 'denim' },
  straight: { name: 'Straight jeans', hem: .045, ease: .011, hold: .75, waist: 1.02, paint: 'denim' },
  chinos: { name: 'Chinos', hem: .075, ease: .012, hold: .5, waist: 1.03, paint: 'chino' },
  joggers: { name: 'Joggers', hem: .09, ease: .018, hold: .55, waist: 1.02, cuff: .9, paint: 'jogger' },
  leggings: { name: 'Leggings', hem: .1, ease: .003, hold: 0, waist: 1.05, paint: 'plain' },
  capris: { name: 'Capris', hem: .27, ease: .011, hold: .6, waist: 1.03, paint: 'chino' },
  shorts: { name: 'Shorts', hem: .53, ease: .019, hold: 1, waist: 1.02, paint: 'chino' },
  cargo: { name: 'Cargo shorts', hem: .47, ease: .024, hold: 1, waist: 1.02, paint: 'cargo' },
  skirt: { name: 'A-line skirt', skirt: .5, flare: .07, waist: 1.07 },
  pleated: { name: 'Pleated skirt', skirt: .58, flare: .085, waist: 1.07, pleats: 16 },
  maxi: { name: 'Long skirt', skirt: .22, flare: .085, waist: 1.07, pleats: 9, soft: true },
};
const SHOES = { sneaker: { name: 'Sneakers' }, hightop: { name: 'High-tops' }, boot: { name: 'Boots' }, loafer: { name: 'Loafers' } };

function hang(B, fall, gather, hem) { // the outline of cloth hanging off the body
  const out = [], T = B.T; let W_ = 0, Fr = 0, Bk = 0; const front = (y) => T.bust * 1.05 * bump(y, 1.262, .058) + T.belly * 1.1 * bump(y, 1.045, .1), back = (y) => T.glute * 1.15 * bump(y, .915, .07);
  for (let y = 1.32; y > .2; y -= .02) { const [w, f, b, z, n] = B.prof(y); W_ = max(w, W_ - fall * .02); Fr = max(f + front(y), Fr - fall * .02); Bk = max(b + back(y), Bk - fall * .02);
    const g = gather ? gather * smoothstep(hem + .05, hem + .01, y) : 0; out.push([y, [lerp(W_, w, g), lerp(max(f, Fr - front(y)), f, g), lerp(max(b, Bk - back(y)), b, g), z, lerp(n, 2.25, .5)]]); }
  out.reverse(); const c = curve(out); return (y) => (y > 1.31 ? null : c(y));
}
const NECK = { crew: (m) => [.004, .003, .001, 0, 0, 0, 0, 0, 0][m] || 0, v: (m) => [.105, .045, .008, 0, 0, 0, 0, 0, 0][m] || 0, scoop: (m) => [.082, .07, .03, 0, 0, 0, .012, .03, .034][m] || 0 };
NECK.v.nx = .5;
const rowsFrom = (hem) => { const l = [hem, hem + .03]; const n = max(2, Math.round((1.225 - hem - .03) / .078)); for (let i = 1; i <= n; i++) l.push(lerp(hem + .03, 1.225, i / n)); return l; };

function addUpper(Sk, B, G, area, level, layer = 0, under = 0) { // under: room needed at the hips for what is worn below
  const C = new Cage(), torsoA = area, armA = area === 'top' ? 'topArm' : 'outArm', P = hang(B, G.fall, G.gather, G.hem), extra = layer;
  const e = (y) => (G.tuck ? lerp(.004, G.ease, smoothstep(1.0, 1.1, y)) : G.ease * lerp(1, .55, smoothstep(1.25, 1.44, y)) * (G.gather ? lerp(.35, 1, smoothstep(G.hem, G.hem + .05, y)) + .3 * bump(y, G.hem + .085, .035) : 1) + max(0, under + .008 - G.ease * (G.gather ? .35 : 1)) * smoothstep(1.1, 1.03, y)) + extra;
  const nl = NECK[G.neck || 'crew'], t = torsoCage(B, C, { ys: rowsFrom(G.hem), ease: e, P, top: 'collar', open: G.open || 0, neckline: G.open ? (m) => (G.collar === 'lapel' ? [.1, .05, .008, 0, 0, 0, 0, 0, 0][m] : [.02, .006, 0, 0, 0, 0, 0, 0, 0][m]) : nl, shEase: (G.ease * .5 + extra) * (G.sleeve ? 1 : .8), collarEase: G.ease * .35 + extra + (G.collar ? .004 : .0) });
  if (G.sleeve) for (const [N, s] of SIDES) {
    const end = G.sleeve, ts = end < .25 ? [.085, lerp(.085, end, .6), end - .012, end] : [.085, .15, .21, .25, .285, .32, .37, .43, end - .03, end - .008, end];
    const wide = G.wide + extra, cuff = G.cuff || 0, R = end < .25 ? (t_) => { const r = B.armR(min(t_, .12)); return t_ < .06 ? null : r; } : null;
    armCage(B, C, s, { from: t.hole[N], ts, R, ease: (x) => wide * lerp(.6, 1, smoothstep(0, .12, x)) * (cuff ? lerp(1, 1 - cuff, smoothstep(end - .045, end - .028, x)) + .35 * cuff * bump(x, end - .075, .035) : 1) });
  }
  const th = G.thick || .0045, A = clamp((G.ease - .004) / .02, .25, 1.15);
  const disp = (u, r, p) => {
    if (r === 'arm') { const x = u[1], q = u[0] * TAU; if (G.sleeve < .25) return 0; return A * (.0042 * sin(x * 165 + 1.8 * cos(q)) * bump(x, .285, .05) * (.65 - .35 * cos(q - .6)) + .0034 * sin(x * 190 + 1.2 * sin(q)) * bump(x, G.sleeve - .07, .035)); }
    const x = (u[0] - .5) * TAU, y = u[1]; let d = A * (.0036 * sin(y * 74 + 1.7 * sin(x * 1.5 + 1)) * bump(y, max(1.06, G.hem + .1), .075) * (.5 + .5 * abs(sin(x))) + .0026 * sin((y - 1.3) * 60 + abs(x) * 5) * bump(y, 1.29, .05) * bump(abs(x), 1.0, .4));
    if (G.fall < .5 && !G.gather) d += A * .003 * sin(x * 7 + 1) * smoothstep(1.02, G.hem, y); if (G.puff) d = G.puff * (clump(y * 46) - .55) * smoothstep(1.46, 1.42, y); return d;
  };
  Sk.cage(C, level, { disp, rim: th, place: B.place, uv: garmentUV(torsoA, armA) });
  addCollar(Sk, B, G, area, extra, level); return t;
}
function addCollar(Sk, B, G, area, extra, level) {
  const ce = G.ease * .35 + extra + .004, trim = area === 'top' ? 'topTrim' : 'outTrim', n = level > 1 ? 40 : 18, sub = level > 1 ? 1 : 1;
  const strip = (rows, gap, uvN, flip = false) => { const g = rows.map((f, i) => Array.from({ length: n + 1 }, (_, j) => { const s = j / n * 2 - 1, ph = PI + s * (PI - gap), front = smoothstep(.45, 1, abs(s)); const p = f(ph, front, s); return { p: B.place(p), uv: Array.isArray(uvN) ? uvN[i] : swatch(uvN), w: W({ chest: 1, neck: .25 }) }; })); Sk.grid(g, { flip }); };
  const ring = (ph, up, out) => { const b = B.neckBase(ph, ce + out); return [b[0], b[1] + up, b[2] - up * .18]; };
  if (G.collar === 'shirt' || G.collar === 'soft') { const gap = G.open ? .5 : .1, h = G.collar === 'soft' ? .024 : .03; strip([(p) => ring(p, -.004, -.001), (p, f) => ring(p, h - f * .006, .001), (p, f) => ring(p, h + .003 - f * .006, .006), (p, f) => ring(p, h * .45 - f * .012, .0145 + f * .003), (p, f) => ring(p, -.007 - f * .024, .02 + f * .004), (p, f) => ring(p, -.0075 - f * .024, .0165 + f * .003)], gap, trim); }
  if (G.collar === 'stand') strip([(p) => ring(p, -.006, .002), (p) => ring(p, .02, .006), (p) => ring(p, .038, .007), (p) => ring(p, .041, .003), (p) => ring(p, .036, 0), (p) => ring(p, .0, -.003)], .3, trim);
  if (G.collar === 'lapel') strip([(p) => ring(p, -.008, .001), (p, f) => ring(p, .02 - f * .012, .005), (p, f) => ring(p, .021 - f * .013, .01), (p, f) => ring(p, -.004 - f * .012, .021), (p, f) => ring(p, -.0055 - f * .012, .017)], .72, trim);
  if (G.neck && !G.collar && !G.hood && G.neck === 'crew') strip([(p) => ring(p, -.007 - .003 * cos(p), .0035), (p) => ring(p, .004 - .003 * cos(p), .0035), (p) => ring(p, .0055 - .003 * cos(p), .0005), (p) => ring(p, -.004, -.002)], 0, trim);
  if (G.hood) { const b = (p) => .5 - .5 * cos(p); strip([(p) => ring(p, -.012, .004), (p) => ring(p, .016 + .012 * b(p), .012 + .006 * b(p)), (p) => ring(p, .03 + .022 * b(p), .021 + .026 * b(p)), (p) => ring(p, .02 + .02 * b(p), .034 + .05 * b(p)), (p) => ring(p, -.004 - .035 * b(p) ** 2, .037 + .062 * b(p) ** 2), (p) => ring(p, -.022 - .085 * b(p) ** 3, .03 + .05 * b(p) ** 3), (p) => ring(p, -.034 - .12 * b(p) ** 4, .016 + .018 * b(p) ** 3)], .16, 'outTrim');
    for (const s of [1, -1]) { const w = W({ chest: 1 }), z = B.torso(.2, 1.4, G.ease + .02)[2]; tube(Sk, B, [[s * .032, 1.452, z - .035], [s * .036, 1.42, z - .002], [s * .038, 1.37, z + .008], [s * .037, 1.325, z + .012]], .0032, 'white', () => w, level > 1 ? 7 : 4); } }
}
function tube(Sk, B, pts, r, sw, w, n = 6, place = B.place) { const g = pts.map((p, i) => { const d = norm(add(pts[min(i + 1, pts.length - 1)], pts[max(0, i - 1)], -1)), a = norm(cross(d, abs(d[1]) > .8 ? [0, 0, 1] : [0, 1, 0])), b = cross(d, a); return Array.from({ length: n }, (_, j) => { const th = j / n * TAU; return { p: place(add(add(p, a, cos(th) * r), b, sin(th) * r)), uv: swatch(sw), w: w(p, i) }; }); }); Sk.grid(g, { wrap: true, flip: true }); }

const LOWUV = (t, r) => (r === 'leg' ? inArea('leg', t[0], (.86 - t[1]) / .83) : inArea('hips', t[0], (1.1 - t[1]) / .26));
function addLower(Sk, B, G, level) {
  const C = new Cage();
  if (G.skirt !== undefined) {
    const ys = [G.waist, G.waist - .015, .98, .92, .84]; const n = Math.round((.84 - G.skirt) / .085); for (let i = 1; i <= n; i++) ys.push(lerp(.84, G.skirt, i / n)); ys.push(G.skirt - .008); let prev = null, py = 0; const top = G.waist, H = hang(B, .02, 0, 0);
    for (const y of ys) { const b = y > .93 ? B.prof(y) : H(y), k = smoothstep(.95, G.skirt, y) * G.flare, ring = Array.from({ length: NC }, (_, i) => { const p = B.torso(i / NC * TAU, y, .008 + k, y > .93 ? null : [b[0], b[1] * .97 + .01, b[2], 0, 2.1]); return C.v(p, B.torsoW(y, p[0])); });
      if (prev) for (let i = 0; i < NC; i++) { const j = (i + 1) % NC, o = i >= 8 ? -.5 : .5, a = i / NC + o, c = (i + 1) / NC + o, v0 = (top - py) / (top - G.skirt + .01), v1 = (top - y) / (top - G.skirt + .01); C.q([ring[i], ring[j], prev[j], prev[i]], [[a, v1], [c, v1], [c, v0], [a, v0]], 'skirt'); } prev = ring; py = y; }
    Sk.cage(C, level, { rim: .004, place: B.place, uv: (t) => inArea('leg', t[0], t[1]), disp: (u) => { const x = u[0] * TAU, k = smoothstep(.12, 1, u[1]); return G.pleats ? (G.soft ? .013 * k * sin(x * G.pleats + sin(u[1] * 5)) : .011 * (.35 + .65 * k) * (clump(x * G.pleats / 2) - .5) * smoothstep(.02, .1, u[1])) : .009 * k * sin(x * 5 + .6); } });
    return;
  }
  const rows = [.86, .93, 1.0, G.waist].map((y, i) => ({ y, v: Array.from({ length: NC }, (_, k) => { const p = B.torso(k / NC * TAU, y, G.ease * (i === 3 ? .6 : .85) + .003); return C.v(p, B.torsoW(y, p[0])); }) }));
  for (let r = 0; r < 3; r++) for (let k = 0; k < NC; k++) { const j = (k + 1) % NC, o = k >= 8 ? -.5 : .5, a = k / NC + o, c = (k + 1) / NC + o, A = rows[r], D = rows[r + 1]; C.q([A.v[k], A.v[j], D.v[j], D.v[k]], [[a, A.y], [c, A.y], [c, D.y], [a, D.y]], 'hips'); }
  const sp = hipSplit(B, C, rows[0].v, .795, G.ease), hold = G.hold, ref = B.legR(hold === 1 ? .7 : .56), cuff = G.cuff || 0;
  const R = (y) => { const l = B.legR(y); return l.map((v, i) => max(v, lerp(v, ref[i] * (hold === 1 ? 1 : lerp(1, .9, smoothstep(.5, .1, y))), hold)) * (y < G.hem + .04 && cuff ? lerp(1, v / max(v, ref[i]), cuff) : 1)); };
  const all = [.785, .7, .62, .55, .515, .48, .445, .4, .32, .24, .17, .12], ys = all.filter((y) => y > G.hem + .035).concat([G.hem + .028, G.hem + .007, G.hem]);
  for (const [N, s] of SIDES) legCage(B, C, s, { from: sp[N], ys, R, ease: (y) => G.ease * (cuff ? lerp(1, .2, cuff * smoothstep(G.hem + .045, G.hem + .02, y)) + .4 * bump(y, G.hem + .07, .03) : 1) });
  const A = clamp(G.ease / .012, 0, 1.3), wrinkle = (u, r) => { if (r !== 'leg') return 0; const x = u[0] * TAU, y = u[1]; return A * (.0036 * sin(y * 150 + 1.6 * sin(x)) * bump(y, .49, .045) * (.5 - .5 * sin(x)) + (G.hem < .1 ? .0052 * sin(y * 175 + 1.4 * cos(x + 1)) * smoothstep(.2, .1, y) : 0) + .0026 * sin(y * 62 + x) * bump(y, .74, .07)); };
  Sk.cage(C, level, { rim: .0045, place: B.place, uv: LOWUV, disp: wrinkle });
}

/* ---------- 14. Shoes ---------- */
const FOOT = [[.006, .186], [.03, .178], [.047, .145], [.05, .1], [.043, .04], [.036, -.012], [.032, -.045], [.02, -.068], [0, -.075], [-.02, -.068], [-.031, -.045], [-.034, -.012], [-.034, .04], [-.043, .1], [-.041, .148], [-.02, .18]];
function addShoes(Sk, B, kind, level) {
  const boot = kind === 'boot', hi = kind === 'hightop', loaf = kind === 'loafer', f = B.f ? .92 : 1.02, top = boot ? .16 : hi ? .135 : loaf ? .07 : .09, sole = boot ? .03 : loaf ? .014 : .024;
  for (const [N, s] of SIDES) {
    const X = B.legX(.085) * s, C = new Cage(), D = new Cage(), pt = (q, k, y, cx = 0, cz = -.012) => [X + s * lerp(cx, q[0] * f, k), y, lerp(cz, q[1] * f, k) - .008];
    const wt = (p) => { const t = smoothstep(.065, .105, p[2]), a = smoothstep(.075, .13, p[1]); return W({ ['foot' + N]: (1 - t) * (1 - a), ['toe' + N]: t, ['shin' + N]: a }); };
    const instep = curve([[-.08, top], [.02, top], [.05, loaf ? .068 : .082], [.09, .064], [.13, .053], [.16, .046], [.19, .036]]), collar = (i) => { const th = i / 16 * TAU; return [sin(th) * .041, -.012 + cos(th) * (cos(th) > 0 ? .05 : .046)]; };
    const rows = [[.985, 0, sole - .006], [1.0, .35, 0], [.965, .72, 0], [.8, 1, 0]].map(([k, h, y0]) => FOOT.map((q) => pt(q, k, y0 || lerp(sole, max(sole + .02, min(instep(q[1] * k), .075)), h))));
    rows.push(FOOT.map((q, i) => { const c = collar(i), m = .5, z = lerp(q[1], c[1], m), x = lerp(q[0], c[0], m); return [X + s * x * f, min(instep(z), top) - .002, z * f - .008]; }));
    rows.push(FOOT.map((q, i) => { const c = collar(i); return [X + s * c[0] * f, instep(c[1]) - (q[1] < 0 ? 0 : 0), c[1] * f - .008]; })); if (hi || boot) rows.splice(5, 0, FOOT.map((q, i) => { const c = collar(i); return [X + s * c[0] * f * 1.06, lerp(.078, top, .35), c[1] * f * 1.06 - .008]; }));
    rows.push(FOOT.map((q, i) => { const c = collar(i); return [X + s * c[0] * f * .86, instep(c[1]) - .012, c[1] * f * .86 - .008]; }));
    const link = (C, rows, reg) => { let prev = null; rows.forEach((r, a) => { const v = r.map((p) => C.v(p, wt(p))); if (prev) for (let i = 0; i < 16; i++) { const j = (i + 1) % 16, q = [prev[i], prev[j], v[j], v[i]], o = i >= 8 ? -.5 : .5, u = [[i / 16 + o, a - 1], [(i + 1) / 16 + o, a - 1], [(i + 1) / 16 + o, a], [i / 16 + o, a]].map(([x, y]) => [x, 1 - y / (rows.length - 1)]); s > 0 ? C.q(q, u, reg) : C.q([q[1], q[0], q[3], q[2]], [u[1], u[0], u[3], u[2]], reg); } prev = v; }); };
    link(C, rows, 'shoe'); Sk.cage(C, level > 1 ? 2 : 1, { place: B.place, uv: (t) => inArea('shoe', t[0], t[1]) });
    const o = (k, y) => FOOT.map((q) => pt(q, k, y + (q[1] > .15 ? .006 * (q[1] - .15) / .036 : 0), 0, .04)); link(D, [o(.02, .001), o(.9, 0), o(1.0, .001), o(1.055, .006), o(1.055, sole - .004), o(1.045, sole + .002), o(.93, sole + .003)], 'sole');
    Sk.cage(D, level > 1 ? 2 : 1, { place: B.place, uv: () => swatch(boot || loaf ? 'dark' : 'sole') });
  }
}

/* ---------- 15. Hats, glasses and bags ---------- */
const HATS = { none: null, cap: { name: 'Cap' }, beanie: { name: 'Beanie' }, sunhat: { name: 'Sun hat' } }, GLASSES = { none: null, round: { name: 'Round' }, square: { name: 'Square' }, shades: { name: 'Sunglasses' } }, BAGS = { none: null, backpack: { name: 'Backpack' }, crossbody: { name: 'Crossbody' }, waist: { name: 'Waist pack' } };
function tAt(H, ph, y) { let a = 5, b = 13; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (H.base(ph, m)[1] < y) a = m; else b = m; } return a; }
function addHat(Sk, B, H, kind, q) {
  if (!kind || kind === 'none') return; const put = B.putHead, w = W({ head: 1 }), K = q ? 64 : 28, R = q ? 16 : 7, bean = kind === 'beanie', sun = kind === 'sunhat';
  const edge = (a) => (bean ? .146 - .018 * smoothstep(1, 2.6, a) : .163 - .022 * smoothstep(.8, 2.8, a));
  const dome = (off, v0, v1, uvf, ex) => Sk.grid(Array.from({ length: R + 1 }, (_, i) => Array.from({ length: K }, (_, j) => { const ph = j / K * TAU - PI, a = abs(ph), v = lerp(v0, v1, i / R), t0 = tAt(H, ph, edge(a)), t = lerp(t0, 13, v), p = H.base(ph, t), n = norm([p[0], (p[1] - .13) * 1.15, p[2]]), e = off(ph, v); return { p: put(add(p, n, e)), uv: uvf(ph, v), w }; })), { wrap: true });
  dome((ph, v) => .0165 + (bean ? .02 * smoothstep(.45, 1, v) + .002 * clump(ph * 22) * (1 - v) : .008 * bump(v, .45, .4) + (sun ? .012 : 0)) - (sun ? .006 * smoothstep(.75, 1, v) : 0), 0, 1, (ph, v) => inArea('hat', ph / TAU + .5, 1 - v));
  if (bean) { Sk.grid(Array.from({ length: 6 }, (_, i) => Array.from({ length: K }, (_, j) => { const ph = j / K * TAU - PI, a = abs(ph), y = edge(a) + [-.003, -.004, .008, .026, .034, .032][i], p = H.base(ph, tAt(H, ph, y)), n = norm([p[0], 0, p[2]]), e = [.012, .02, .0245, .0245, .021, .014][i] + .0018 * clump(ph * 26); return { p: put(add([p[0], y, p[2]], n, e)), uv: swatch('hatTrim'), w }; })), { wrap: true }); return; }
  const m = q ? 9 : 4; for (const lo of [0, 1]) Sk.grid(Array.from({ length: m + 1 }, (_, i) => Array.from({ length: K + (sun ? 0 : 1) }, (_, j) => { const v = i / m; let ph, len, drop; if (sun) { ph = j / K * TAU - PI; len = .085; drop = .02 * v * v + .006 * sin(ph * 3) * v; } else { ph = (j / K * 2 - 1) * 1.08; len = .09 * sqrt(max(0, 1 - (ph / 1.1) ** 2 * .97)); drop = .02 * v + .006 * (ph / 1.08) ** 2 * v; }
    const a = abs(ph), y = edge(a) + .001, p = H.base(ph, tAt(H, ph, y)), n = norm([p[0], (p[1] - .13) * 1.15, p[2]]), dir = sun ? norm([n[0], 0, n[2]]) : norm([n[0] * .35, 0, 1]); return { p: put(add(add(p, n, sun ? .022 : .0165), dir, len * v).map((c, k) => (k === 1 ? c - drop - lo * .0035 * (1 - v ** 6) : c))), uv: swatch(lo ? 'hatTrim' : sun ? 'hatTrim' : 'hatTrim'), w }; })), { wrap: sun, flip: !lo });
}
function addGlasses(Sk, B, H, kind, q) {
  if (!kind || kind === 'none') return; const w = W({ head: 1 }), wf = () => w, put = B.putHead, sh = kind === 'shades', rd = kind === 'round', n = q ? 26 : 12, cx = H.F.eyeX + .001, cy = .1105, a = rd ? .0205 : .0235, b = rd ? .0205 : .0165, ex = rd ? 2 : 3.4, z0 = H.surf(0, 8)[2] + .013;
  const pt = (s, th, k = 1) => { const c = cos(th), d = sin(th), x = s * cx + a * k * sign(c) * abs(c) ** (2 / ex), y = cy + b * k * sign(d) * abs(d) ** (2 / ex); return [x, y, z0 - 2.6 * x * x - (cy - y) * .12]; };
  for (const s of [1, -1]) { tube(Sk, B, Array.from({ length: n + 1 }, (_, i) => pt(s, i / n * TAU)), sh ? .0021 : .0015, 'dark', wf, q ? 6 : 4, put); if (sh) Sk.grid([0, .5, 1].map((k) => Array.from({ length: n }, (_, i) => ({ p: put(pt(s, i / n * TAU, k)), uv: swatch('lens'), w }))), { wrap: true });
    const o = pt(s, s > 0 ? .35 : PI - .35), e = H.base(s * 1.62, 8.3); tube(Sk, B, [o, [s * (abs(o[0]) + .006), o[1] + .002, o[2] - .012], [e[0] * 1.045, .124, e[2] + .03], [e[0] * 1.05, .122, e[2] - .004], [e[0] * 1.03, .1, e[2] - .02]], .0016, 'dark', wf, q ? 5 : 4, put); }
  tube(Sk, B, [pt(1, PI), [0, cy + .004, z0 + .002], pt(-1, 0)], .0016, 'dark', wf, 5, put);
}
function boxy(Sk, c, r, n, uvf, w, q, turn = 0) { // a soft box
  const K = q ? 40 : 18, R = q ? 20 : 10; Sk.grid(Array.from({ length: R + 1 }, (_, i) => { const b = (i / R - .5) * PI; return Array.from({ length: K + 1 }, (_, j) => { const a = j / K * TAU - PI, pw = (x, e) => sign(x) * abs(x) ** (2 / e), x = pw(cos(b), n) * pw(sin(a), n), y = pw(sin(b), n), z = pw(cos(b), n) * pw(cos(a), n); const X = x * r[0], Z = z * r[2]; return { p: [c[0] + X * cos(turn) + Z * sin(turn), c[1] + y * r[1], c[2] - X * sin(turn) + Z * cos(turn)], uv: uvf(j / K, 1 - i / R), w }; }); }));
}
function addBag(Sk, B, kind, q) {
  if (!kind || kind === 'none') return; const geo = Sk.geometry(), hitM = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), V3 = (a) => new THREE.Vector3(...a);
  // straps are laid on whatever the person is wearing
  const strap = (c, e1, e2, th0, th1, m, wid, gap, reach = .4) => { const g = [], side = norm(cross(e1, e2)); for (let i = 0; i <= m; i++) { const th = lerp(th0, th1, i / m), d = add(e1.map((x) => x * cos(th)), e2, sin(th)); ray.set(V3(add(c, d, .75)), V3(d.map((x) => -x))); const h = ray.intersectObject(hitM).filter((h) => h.distance < .74 && h.distance > .75 - reach)[0]; g.push({ p: h ? add(c, d, .75 - h.distance + gap) : null, d }); }
    let last = g.find((x) => x.p); if (!last) return; for (const x of g) x.p ? last = x : x.p = last.p; for (let k = 0; k < 2; k++) for (let i = 1; i < m; i++) { const a = dot(add(g[i].p, c, -1), g[i].d), b = (dot(add(g[i - 1].p, c, -1), g[i].d) + dot(add(g[i + 1].p, c, -1), g[i].d)) / 2; if (b > a) g[i].p = add(g[i].p, g[i].d, b - a); }
    const inv = (p) => [p[0], p[1] < B.place([0, .9, 0])[1] ? .9 : lerp(.9, 1.75, (p[1] - B.place([0, .9, 0])[1]) / (B.place([0, 1.75, 0])[1] - B.place([0, .9, 0])[1]))];
    Sk.grid(g.map(({ p, d }) => { const y = inv(p), w = B.torsoW(y[1], p[0]); return [[-1, -.004], [-.92, .001], [.92, .001], [1, -.004]].map(([a, o]) => ({ p: add(add(p, side, a * wid), d, o), uv: swatch('bagTrim'), w })); }), { flip: false }); };
  const back = (y, x = 0) => { ray.set(V3([x, y, -1]), V3([0, 0, 1])); const h = ray.intersectObject(hitM)[0]; return h ? -1 + h.distance : -.12; }, Y = (y) => B.place([0, y, 0])[1], bagUV = (u, v) => inArea('bag', u, v), chest = W({ chest: 1 });
  if (kind === 'backpack') { const z = min(back(Y(1.35)), back(Y(1.2)), back(Y(1.3), .06)); for (const s of [1, -1]) strap([s * B.T.sh * .5 * B.wide, Y(1.27), -.02], [0, 1, 0], [0, 0, 1], -1.25, 2.0, q ? 30 : 14, .019, .006), strap([0, Y(1.185), -.02], [0, -.05, 1], [s, 0, 0], .46, 2.75, q ? 24 : 12, .012, .005, B.T.chest[0] * B.wide + .055); boxy(Sk, [0, Y(1.245), z - .068], [.142, .2, .082], 3.4, (u, v) => bagUV((u + .5) % 1 === 0 && u > .4 ? 1 : (u + .5) % 1, v), chest, q); boxy(Sk, [0, Y(1.17), z - .148], [.105, .085, .03], 3.2, () => swatch('bagTrim'), chest, q); }
  if (kind === 'crossbody') { const c = [0, Y(1.2), -.01], e = norm([-B.T.sh * .62, 1.445 - 1.2, 0]); strap(c, e, [0, 0, 1], 0, TAU, q ? 60 : 28, .013, .005); ray.set(V3([.8, Y(.96), .06]), V3([-1, 0, 0])); const h = ray.intersectObject(hitM).filter((h) => h.point.x < B.T.hip[0] * 1.6)[0], x = h ? h.point.x : .2; boxy(Sk, [x + .025, Y(.95), .045], [.04, .075, .1], 3.4, (u, v) => bagUV(u, v), W({ hips: 1 }), q, 0); }
  if (kind === 'waist') { const c = [0, Y(1.02), 0]; strap(c, [0, 0, 1], [1, 0, 0], 0, TAU, q ? 44 : 22, .014, .005, B.prof(1.02)[0] + B.T.belly + .075); ray.set(V3([.04, Y(1.01), 1]), V3([0, 0, -1])); const h = ray.intersectObject(hitM)[0]; boxy(Sk, [.04, Y(1.005), (h ? h.point.z : .12) + .024], [.1, .055, .036], 3, (u, v) => bagUV(u, v), W({ hips: .7, spine: .3 }), q, .15); }
  geo.dispose();
}

/* ---------- 16. Putting on skin only where it shows ---------- */
function addSkin(Sk, B, o, level) {
  const T = TOPS[o.top], bare = !T.sleeve, uv = () => swatch('skin'), G = OUTERS[o.outer];
  const C = new Cage(), t = torsoCage(B, C, { ys: bare ? [1.15, 1.225] : [1.225] });
  const low = bare ? 0 : 0, end = Math.max(T.sleeve || 0, G && G.sleeve ? G.sleeve : 0), stations = [.09, .16, .235, .285, .335, .41, .48, .525];
  for (const [N, s] of SIDES) { let w; if (bare && !(G && G.sleeve)) w = armCage(B, C, s, { from: t.hole[N], ts: stations }); else { const st = stations.filter((x) => x > end - .035); w = armCage(B, C, s, { ts: [max(.06, end - .04), ...st.filter((x) => x > end - .02)] }); } handCage(B, C, s, w); }
  Sk.cage(C, level, { place: B.place, uv });
  const bt = o.top === 'dress' ? { skirt: DRESS_HEM } : BOTTOMS[o.bottom], hem = bt.skirt ?? bt.hem; const L = new Cage();
  const ys = [.785, .7, .61, .54, .485, .43, .34, .25, .15, .09, .05].filter((y) => y < hem + .11); if (ys.length > 1) { for (const [, s] of SIDES) legCage(B, L, s, { ys, ease: (y) => (highShoe(o.shoes) ? -.007 * smoothstep(.17, .13, y) : -.003 * smoothstep(.1, .07, y)), reg: (y) => (y < .13 && o.shoes !== 'loafer' ? 'sock' : 'leg') }); Sk.cage(L, level, { place: B.place, uv: (t, r) => swatch(r === 'sock' ? 'white' : 'skin') }); }
}
const DRESS_HEM = .5, highShoe = (k) => k === 'boot' || k === 'hightop';

/* ---------- Ways of walking, and measuring a body ---------- */
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
// Twelve ways of walking. Each person has one, colored by their body type and a little chance.
// pace m/s · stride length · arm swing · elbow bend · yaw: shoulders against hips · list: hip drop · roll: chest leans over the standing leg
// bob: rise and fall · lift: how high the foot swings · low: how bent the knees stay · toe: feet turned out · track: gap between the feet
const W0 = { pace: 1.2, stride: 1, arm: 0.9, elbow: 0.25, yaw: 0.085, list: 0.045, roll: 0.01, bob: 0.9, lift: 0.03, low: 0, toe: 0.12, track: 0.06, lean: 0.03, head: 0.03, out: 0, push: 1 };
const WALKS = {
  bouncy:  { name: 'Bouncy', pace: 1.3, stride: 0.95, arm: 1.15, elbow: 0.42, bob: 1.65, lift: 0.055, push: 1.2, out: 0.1, lean: 0.0, head: -0.03 },
  brisk:   { name: 'Brisk', pace: 1.55, stride: 1.1, arm: 1.2, elbow: 0.8, yaw: 0.12, bob: 0.8, track: 0.035, lean: 0.075, head: 0.0, push: 1.15, out: 0.09 },
  stroll:  { name: 'Slow stroll', pace: 0.86, stride: 0.88, arm: 0.5, elbow: 0.15, yaw: 0.05, bob: 0.6, lift: 0.018, toe: 0.24, track: 0.075, lean: -0.03, head: 0.02, push: 0.75 },
  sway:    { name: 'Swaying', pace: 1.12, stride: 1.0, arm: 0.85, elbow: 0.2, yaw: 0.14, list: 0.115, track: 0.018, toe: 0.08, lean: -0.015 },
  amble:   { name: 'Ambling', pace: 1.0, stride: 1.0, arm: 0.85, elbow: 0.22, yaw: 0.095, list: 0.04, roll: 0.006, bob: 0.75, toe: 0.17, track: 0.062, lean: -0.012, head: 0.01, push: 0.9 },
  easy:    { name: 'Easy', pace: 1.05, stride: 0.98, arm: 0.8, elbow: 0.2, bob: 0.8 },
  swagger: { name: 'Swagger', pace: 1.08, stride: 1.1, arm: 1.1, elbow: 0.35, yaw: 0.15, roll: 0.028, bob: 1.1, toe: 0.22, track: 0.07, out: 0.1, lean: -0.045, head: -0.04 },
  light:   { name: 'Light', pace: 1.28, stride: 0.86, arm: 0.6, elbow: 0.45, yaw: 0.06, bob: 1.25, lift: 0.04, track: 0.025, toe: 0.04, lean: 0.0, head: -0.03 },
  loose:   { name: 'Loose-limbed', pace: 1.22, stride: 1.12, arm: 1.5, elbow: 0.1, yaw: 0.12, bob: 1.35, low: 0.012, toe: 0.2, lean: 0.045, head: 0.08 },
  bustle:  { name: 'Bustling', pace: 1.32, stride: 0.76, arm: 0.9, elbow: 0.85, yaw: 0.1, list: 0.07, roll: 0.012, bob: 0.7, lift: 0.024, lean: 0.06, out: 0.07 },
  march:   { name: 'Upright', pace: 1.38, stride: 1.05, arm: 1.0, elbow: 0.12, yaw: 0.05, list: 0.025, bob: 0.95, toe: 0.05, lean: -0.035, head: -0.05 },
  drift:   { name: 'Head-down', pace: 0.98, stride: 0.93, arm: 0.35, elbow: 0.35, yaw: 0.05, bob: 0.55, lift: 0.015, low: 0.008, lean: 0.1, head: 0.2, push: 0.8 },
};
function rollStyle(r, o) {
  const u = (a, b) => a + (b - a) * r(), j = () => u(0.93, 1.07), k = { ...W0, ...WALKS[o.walk] };
  const heavy = Math.max(0, TYPES[o.type].heavy), slim = Math.max(0, -TYPES[o.type].heavy);
  return {
    pace: k.pace * j() * (1 - heavy * 0.35), stride: k.stride * u(0.97, 1.03) * (1 - heavy * 0.3 + slim * 0.2), arm: k.arm * j(), armBias: u(-0.14, 0.14), elbow: k.elbow * j(),
    yaw: k.yaw * j(), list: k.list * j() * (TYPES[o.type].sex === 'f' ? 1.25 : 0.95), roll: k.roll + heavy * 0.03, sway: 0.014 + k.track * 0.1 + heavy * 0.015, bob: k.bob * j(), lift: k.lift, low: k.low, push: k.push,
    lean: k.lean + u(-0.01, 0.01), headDown: k.head + u(-0.015, 0.015), toeOut: k.toe * j() + heavy * 0.12, track: k.track * (TYPES[o.type].sex === 'f' ? 0.85 : 1) + heavy * 0.07, out: k.out * 0.5 + heavy * 0.1,
    shoulders: u(-0.03, 0.05), side: r() < 0.5 ? 1 : -1, seed: r() * 100, lag: u(0.2, 0.5), idleArm: r(),
  };
}
const T3 = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(),
  m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), q3: new THREE.Quaternion() };
// the rotation whose "down" is dir and whose front is as near pole as it can be
function limbQuat(dir, pole, out) {
  const y = T3.a.copy(dir).multiplyScalar(-1).normalize(), x = T3.b.crossVectors(y, pole).normalize(), z = T3.c.crossVectors(x, y);
  return out.setFromRotationMatrix(T3.m.makeBasis(x, y, z));
}

const ZAX = new THREE.Vector3(0, 0, 1);
// measure a body once so the solver knows its limbs
function measureLegs(bp) {
  const L = { hipsY: bp.hips[1], hipsZ: bp.hips[2], hipY: bp.thighL[1], ankleY: bp.footL[1] }, Z = new THREE.Vector3(0, 0, 1);
  for (const N of ['L', 'R']) {
    const h = V(bp['thigh' + N]), k = V(bp['shin' + N]), a = V(bp['foot' + N]);
    L.thigh = h.distanceTo(k); L.shin = k.distanceTo(a);
    L[N] = { ankle: a, hipOff: h.clone().sub(V(bp.hips)),
      thighInv: limbQuat(k.clone().sub(h), Z, new THREE.Quaternion()).invert(), shinInv: limbQuat(a.clone().sub(k), Z, new THREE.Quaternion()).invert() };
  }
  return L;
}

/* ---------- Movement ----------
   Works from cause to effect:
   1. feet are planted on the ground and stay there; each step is aimed at where the body is going to be
   2. weight passes from foot to foot, and the hips ride over whichever leg carries it, giving at the knee
   3. spine, shoulders, arms and head are springs and pendulums pushed around by that motion
   Starting, stopping, turning and sidestepping need no special animation: they fall out of the same rules. */
const spring = (s, target, freq, damp, dt, push = 0) => {
  if (freq * dt < .6) { s.v += (freq * freq * (target - s.x) - 2 * damp * freq * s.v + push) * dt; s.x += s.v * dt; return s.x; }
  const f = 1 + 2 * dt * damp * freq, k = dt * freq * freq, q = 1 / (f + dt * k), x = s.x, v = s.v + push * dt; s.x = (f * x + dt * v + dt * k * target) * q; s.v = (v + k * (target - x)) * q; return s.x; // stays steady at any frame rate
};
const SP = (x = 0) => ({ x, v: 0 });
const quintic = (u, a, b, va, vb) => { const d = b - a, u3 = u * u * u; return a + va * u + u3 * ((10 * d - 6 * va - 4 * vb) + u * ((-15 * d + 8 * va + 7 * vb) + u * (6 * d - 3 * va - 3 * vb))); };
const HEEL = .05, BALL = .105;
// where the ankle is when a planted foot is tilted: rocking on the heel, or peeling up over the ball
const tilt = (pitch, ha, o) => { const s = sin(pitch), c = cos(pitch); if (pitch < 0) { o.z = -HEEL + HEEL * c + ha * s; o.y = ha * c - HEEL * s; } else { o.z = BALL - BALL * c + ha * s; o.y = ha * c + BALL * s; } return o; };
const kneeStance = curve([[0, .07], [.06, .2], [.14, .32], [.26, .2], [.4, .1], [.5, .13], [.62, .5], [.75, .6]]); // how far the loaded knee gives, through a stance (radians)
const wrapPi = (a) => Math.atan2(sin(a), cos(a));

// how the player handles: turn rates, how sharply they build up, and how far the feet may lead the body
const FEEL = { small: 1.4, big: 1.6, snap: 12, gain: 5, slip: .17, reach: .06, toe: .4, top: 1.9, slow: 0, tempo: .75 };
function startMotion(p) {
  const r = Math.random, L = p.leg, m = p.m2 = { x: 0, z: 0, h: p.mesh.rotation.y, px: p.mesh.position.x, pz: p.mesh.position.z, ph: p.phase, idle: !(p.v > .1), stance: r() < .5 ? 1 : -1, shift: 2 + r() * 6, v: p.v, acc: SP(), turn: SP(), om: SP(), load: SP(0), feet: {},
    hy: null, hx: SP(), list: SP(), yaw: SP(), cyaw: SP(), croll: SP(), pitch: SP(), hyaw: SP(), hroll: SP(), jp: SP(), jr: SP(), jt: SP(), flail: 0, flailS: 0, hurry: 0, ahead: 1, slide: SP(), tip: SP(), hv: 0, lead: 0, arm: { L: { a: SP(), e: SP(.2), w: SP(), o: SP() }, R: { a: SP(), e: SP(.2), w: SP(), o: SP() } }, noise: 0 };
  for (const [N, s] of SIDES) { const f = m.feet[N] = { s, on: true, plant: [0, 0], yaw: 0, pos: [0, 0, 0], pitch: 0, toe: 0, from: null, jig: 0 }; homeFoot(p, m, f, 1); }
  return m;
}
const toWorld = (m, x, z) => [m.x + x * cos(m.h) + z * sin(m.h), m.z - x * sin(m.h) + z * cos(m.h)], toLocal = (m, X, Z) => { const a = X - m.x, b = Z - m.z; return [a * cos(m.h) - b * sin(m.h), a * sin(m.h) + b * cos(m.h)]; };
function homeFoot(p, m, f, set) { const L = p.leg, hx = L[f.s > 0 ? 'L' : 'R'].hipOff.x, lead = f.s === p.style.side; const o = [hx + f.s * .006, lead ? .045 : -.035], w = toWorld(m, ...o); if (set) { f.plant = w; f.yaw = m.h + f.s * (lead ? .3 : .14); f.base = m.h; f.on = true; f.pitch = 0; } return w; }

// Turning. p.head is where the person wants to face. The eyes and shoulders go there first; the hips can only turn as far as
// the standing leg lets them, so a big turn is made of steps, each foot landing already pointed further round.
const TURN_IN = .42, TURN_OUT = .8; // how far the hips turn over a standing foot, toward that foot's side and away from it
const clampTurn = (m, f, toward, slack = 0) => { const d = wrapPi(m.h - f.base), hi = (f.s > 0 ? TURN_IN : TURN_OUT) + slack - d, lo = -((f.s > 0 ? TURN_OUT : TURN_IN) + slack) - d; return toward > 0 ? clamp(toward, 0, max(0, hi)) : clamp(toward, min(0, lo), 0); };
function turnHips(p, m, dt) {
  const goal = p.head ?? p.mesh.rotation.y; let e = m.lead = wrapPi(goal - m.h); for (const [N, s] of SIDES) { const f = m.feet[N]; if (!f.on) continue; const share = clamp(.5 + s * m.load.x / 2); e = clampTurn(m, f, e, (0) + .8 * (1 - smoothstep(.15, .6, share))); }
  const room = p.room ? p.room[e > 0 ? 0 : 1] : 1, z = { x: 0, v: m.hv }; spring(z, e, p.headTo === undefined ? 10.5 : 26, 1, dt); const most = 4.4 * dt * (.25 + .75 * room); z.x = clamp(z.x, -most, most); m.hv = clamp(z.v, -4.4, 4.4) * (room < .5 ? .8 : 1); m.h = wrapPi(m.h + z.x); m.lead = wrapPi(goal - m.h);
}

// Nobody is seen until their body is already in the swing of what they're doing: a short run-up, out of sight, along the way they came.
function runUp(p, time) {
  const P = p.mesh.position, x = P.x, z = P.z, n = p.lod > 1 ? 13 : 28, dt = .05, keep = { hit: p.hit, headTo: p.headTo, kx: p.kx, kz: p.kz, pv: p.pv, rx: p.rx, rz: p.rz }, on = !p.tread && p.v > .02; if (p.m2) p.phase = p.m2.ph; p.m2 = null; p.hit = null; p.kx = p.kz = 0; p.pv = undefined; if (p.headTo !== undefined) p.headTo = p.head;
  let vx = 0, vz = 0; if (on) { vx = p.wx ?? sin(p.head) * p.v; vz = p.wz ?? cos(p.head) * p.v; } if (p.ahead) { p.rx = vx; p.rz = vz; }
  for (let i = 0; i <= n; i++) { const back = (n - i) * dt; P.set(x - vx * back, P.y, z - vz * back); if (!i) { startMotion(p); if (p.v < .1) { const m = p.m2; m.load.x = .72 * m.stance; m.list.x = .06 * m.stance; } } else posePerson(p, dt, time - back); }
  P.set(x, P.y, z); Object.assign(p, keep);
}
// out of view for a moment: go through the steps that were missed, rather than leaping to the end of them
function catchUp(p, t, time) {
  const P = p.mesh.position, m = p.m2, x = P.x, z = P.z, ax = p.tread ? x : m.px, az = p.tread ? z : m.pz, n = Math.ceil(t / .034), dt = t / n;
  for (let i = 1; i <= n; i++) { P.set(ax + (x - ax) * i / n, P.y, az + (z - az) * i / n); posePerson(p, dt, time - (n - i) * dt); }
  P.set(x, P.y, z);
}
function posePerson(p, dt, time) {
  if (dt <= 0) return; const m = p.m2 || startMotion(p), st = p.style, L = p.leg, B = p.bones, size = p.size, ha = L.ankleY, reach = L.thigh + L.shin, tt = time + st.seed, N2 = ['L', 'R'];
  const noise = (f, o) => sin(tt * f + o) * .6 + sin(tt * f * 1.73 + o * 2.1) * .4;

  // ---- how the body is travelling
  const oldH = m.h, mx = p.mesh.position.x, mz = p.mesh.position.z; let dx = (mx - m.px) / size, dz = (mz - m.pz) / size; m.px = mx; m.pz = mz;
  if (p.tread) { m.h = 0; dx = 0; dz = p.v / size * dt; } else { if (p.ahead) { m.h = p.head; m.lead = 0; } else turnHips(p, m, dt); p.mesh.rotation.y = m.h; if (hypot(dx, dz) > 1) { for (const N of N2) { m.feet[N].plant[0] += dx; m.feet[N].plant[1] += dz; if (m.feet[N].from) { m.feet[N].from.x += dx; m.feet[N].from.z += dz; } if (m.feet[N].aim) { m.feet[N].aim[0] += dx; m.feet[N].aim[1] += dz; } } m.x += dx; m.z += dz; dx = dz = 0; } }
  m.x += dx; m.z += dz; const v = (p.pv ?? p.v) / size, vx = dx / dt, vz = dz / dt, om = wrapPi(m.h - oldH) / dt; spring(m.acc, clamp((v - m.v) / dt, -2, 2), 9, 1, dt); m.v = v; spring(m.turn, clamp(om, -2, 2), 7, 1, dt); spring(m.om, clamp(om, -6, 6), 22, 1, dt); if (p.tread) m.lead = 0; m.aimH = p.headTo ?? p.head ?? m.h; const lead = m.lead, quick = smoothstep(.2, .9, abs(lead));

  // ---- moving sideways: the body leans into it, as it must to push off, and the feet step out and close up underneath
  const vl = vx * cos(m.h) - vz * sin(m.h), vf = vx * sin(m.h) + vz * cos(m.h); spring(m.slide, clamp(vl, -1.6, 1.6), 13, 1, dt); spring(m.tip, clamp(m.slide.v * .012, -.035, .035), 7, 1, dt); const tip = m.tip.x, sideways = smoothstep(.12, .95, abs(m.slide.x)), ahead = m.ahead += (clamp(vf / max(.2, hypot(vl, vf)), 0, 1) - m.ahead) * (1 - exp(-dt * 7));

  // ---- a shove: the upper body is knocked along with it and springs back while the feet catch up
  if (p.hit) { const h = p.hit; p.hit = null; const c = cos(m.h), n = sin(m.h), lx = h.x * c - h.z * n, lz = h.x * n + h.z * c; m.jp.v += lz * h.k * 2.6; m.jr.v -= lx * h.k * 2.4; m.jt.v += h.twist * h.k * 2.2; m.flail = min(1, m.flail + h.k * .55); m.hy && (m.hy.v -= h.k * .16); }
  spring(m.jp, 0, 7.5, .36, dt); spring(m.jr, 0, 7.5, .36, dt); spring(m.jt, 0, 8, .4, dt); m.flail = max(0, m.flail - dt * 1.15); m.flailS += (m.flail - m.flailS) * (1 - exp(-dt * 11)); const jp = clamp(m.jp.x, -.6, .6), jr = clamp(m.jr.x, -.5, .5), jt = clamp(m.jt.x, -.7, .7), fl = m.flailS;

  // ---- rhythm: people settle on a step length and a step rate together
  const leg = reach / .82, ratio = .0066 * leg * st.stride ** 2 * (p.brisk ? lerp(FEEL.tempo, .95, clamp((v - 1.95) / .5)) : 1), cad = sqrt(60 * max(v, .05) / ratio) * (1 + .025 * noise(.7, 1)), step = sqrt(60 * max(v, 0) * ratio) * (1 + .03 * noise(1.1, 3)), amp = clamp(v / 1.15, 0, 1.25) ** .6;
  const D = clamp(.695 - .066 * v, .57, .7), ds = D - .5; let rate = max(cad, p.brisk ? 108 : 88) / 120;
  let off = 0; for (const N of N2) { const f = m.feet[N], l = toLocal(m, ...f.plant), hx = L[N].hipOff.x; off = max(off, abs(wrapPi(f.base - m.h - (p.tread ? 0 : m.lead))) / .5, hypot(l[0] - hx, l[1]) / .15); } for (const N of N2) { const f = m.feet[N]; if (!f.on) continue; const over = wrapPi(f.yaw - m.h - f.s * .2), ex = abs(over) - 1.02; if (ex > 0) { const k = sign(over) * ex * (1 - exp(-dt * 7)); f.yaw -= k; f.base -= k; } } // a planted foot can only twist so far, then it pivots on the ball
  let strain = 0; if (!m.idle) for (const N of N2) { const f = m.feet[N]; if (f.on) { const l = toLocal(m, ...f.plant); strain = max(strain, smoothstep(.03, -.08, f.s * l[0]), smoothstep(lerp(.42, .3, quick), lerp(.62, .5, quick), hypot(l[0] * 1.5, l[1]) / leg)); } }
  p.room = [1, 1]; if (!m.idle) for (const N of N2) { const f = m.feet[N], l = f.on ? toLocal(m, ...f.plant) : null; if (!l) continue; const way = f.s * l[1] > 0 ? 0 : 1, tight = smoothstep(.075, -.01, f.s * l[0]) * smoothstep(0, .1, abs(l[1])); p.room[way] = min(p.room[way], 1 - tight); strain = max(strain, tight * smoothstep(.15, .6, abs(lead))); } // room left to turn (left, right) before the legs would cross
  if (p.brisk) strain *= .2; m.hurry += (max(quick, strain) - m.hurry) * (1 - exp(-dt * 14)); const haste = 1 + .5 * m.hurry + .55 * smoothstep(1, 2, abs(lead)) + (p.brisk ? .3 * smoothstep(2.5, 3.4, abs(p.spin)) * smoothstep(1.2, .5, v) : p.ahead ? .7 * smoothstep(1.25, 2.3, abs(p.spin)) : 0); // turning is done in quick, short steps
  m.shuffle = off > 1 || (m.shuffle && !m.idle && off > .62);
  if (m.idle && (v > .06 || m.shuffle)) { m.idle = false; const sw = abs(lead) > .25 ? (lead > 0 ? 'L' : 'R') : m.load.x > 0 ? 'R' : 'L'; m.ph = sw === 'L' ? D - .07 : D - .57; } // push off with the leg that carries less
  if (m.idle) rate = 0; rate *= haste; m.ph += rate * dt;
  const strike = .34 * amp * lerp(.25, 1, ahead), push = .98 * min(1, amp) * st.push * lerp(.5, 1, ahead), T = {};

  // ---- feet
  for (const N of N2) {
    const f = m.feet[N], s = f.s, u = (((m.ph + (s > 0 ? 0 : .5)) % 1) + 1) % 1; f.u = u;
    const Df = f.on || f.Dl === undefined ? D : f.Dl; if (m.idle || u < Df) {
      if (!f.on) { f.on = true; f.plant = [f.aim[0] + (f.clear ? f.clear[0] : 0), f.aim[1] + (f.clear ? f.clear[1] : 0)]; f.clear = null; f.yaw = f.aimYaw; f.base = f.aimBase; f.strike = f.aimStrike; }
      const q = m.idle ? .4 : u / D; let pt = 0; if (!m.idle) { if (q < .17) pt = -(f.strike || 0) * (1 - smoothstep(-.05, .17, q)); else if (q > .5) pt = push * ((q - .5) / .5) ** 2.1; } f.want = pt; f.q = q;
    } else {
      if (f.on) { f.Dl = u; f.keep = undefined; } const Dl = f.Dl, w = clamp((u - Dl) / (1 - Dl)), left = (1 - w) * (1 - Dl) / rate;
      if (f.on) { // leaving the ground: remember where from, and how it was moving
        f.on = false; const a = tilt(f.pitch, ha, {}), b = tilt(f.pitch - .02, ha, {}), k = 2 * push / (D * .5) * rate / .02 * .8; f.from = { x: f.plant[0] + a.z * sin(f.yaw), z: f.plant[1] + a.z * cos(f.yaw), y: a.y, pt: f.pitch, yaw: f.yaw, vz: (a.z - b.z) * k, vy: (a.y - b.y) * k, vp: .02 * k }; f.jig = (Math.random() - .5) * .016; }
      const T1 = (1 - Dl) / rate, tr = max(0, left), O = m.feet[N === 'L' ? 'R' : 'L'], can = 3.6 * tr + .06, turn = clamp(O.on ? clampTurn(m, O, lead) : lead, -can, can), h1 = m.h + turn, c1 = cos(h1), n1 = sin(h1), sp = hypot(vx, vz);
      // where the body will be when this foot lands, going round the bend rather than straight on
      const hb = turn * .5, bx = m.x + (vx * cos(hb) + vz * sin(hb)) * tr, bz = m.z + (vz * cos(hb) - vx * sin(hb)) * tr;
      const track = st.track * (1 + .5 * abs(m.turn.x)) * lerp(1.7, 1, clamp(v / .8)), fwd = (step * .5 / haste - .012) * smoothstep(0, .3, sp), rel = sp > .02 ? wrapPi(Math.atan2(vx, vz) - m.h) : 0;
      let ax = s * track + f.jig + clamp(m.slide.x * (D - .08) / rate * .42, -.22, .22), az = fwd * cos(rel) - .0; // in the body's own frame at landing
      const oX = O.on ? O.plant[0] : O.X, oZ = O.on ? O.plant[1] : O.Z, qx = (oX - bx) * c1 - (oZ - bz) * n1, qz = (oX - bx) * n1 + (oZ - bz) * c1;
      az = clamp(az, -.26 * leg, .5 * leg); ax = s * clamp(max(s * ax, min(s * qx, .16) + (min(.105, track * 2) + .035 * sideways) * (1 - .35 * smoothstep(.2, .45, abs(az - qz)))), min(track, .03), .25 * leg); // each foot keeps to its own side
      let tx = bx + ax * c1 + az * n1, tz = bz - ax * n1 + az * c1;
      if (p.ahead) { const q = p.ahead(tr + (v > .15 ? min(.36, fwd / v) : .2), m.look ||= {}), side = s * (st.track * lerp(1.7, 1, clamp(v / .8))) + f.jig; tx = m.x + q.x / size + side * cos(q.h); tz = m.z + q.z / size - side * sin(q.h); f.land = q.h;
        if (p.brisk) { const c = cos(m.h), n = sin(m.h), gx = tx - m.x, gz = tz - m.z, lx = gx * c - gz * n, lz = gx * n + gz * c, k = clamp(lx, side - FEEL.reach, side + FEEL.reach); tx = m.x + k * c + lz * n; tz = m.z - k * n + lz * c; f.land = m.h + clamp(wrapPi(q.h - m.h), -FEEL.toe, FEEL.toe); } } // a foot never strays far from where the body is facing right now // on the path, where the body will pass over it
       if (f.w === undefined || w < f.w || !f.aim) f.aim = [tx, tz]; else { const gx = tx - f.aim[0], gz = tz - f.aim[1], g = hypot(gx, gz), most = (1.2 + 4 * (1 - w)) * dt + v * dt * .4, k = g > most * (p.brisk ? 1.5 : 1) ? most * (p.brisk ? 1.5 : 1) / g : 1; f.aim = [f.aim[0] + gx * k, f.aim[1] + gz * k]; } { const rest = wrapPi((p.tread ? 0 : m.aimH) - h1); f.aimBase = h1 + s * clamp(s * rest, -.3, .85); } if (p.ahead) { const turn_ = 11 * dt; f.aimBase = f.keep === undefined ? f.land : f.keep + clamp(wrapPi(f.land - f.keep), -turn_, turn_); f.keep = f.aimBase; } f.aimYaw = f.aimBase + s * st.toeOut; f.aimStrike = strike;
      const e = tilt(-strike, ha, {}), F = f.from, sy = sin(f.aimYaw), cy = cos(f.aimYaw), ex = f.aim[0] + e.z * sy, ez = f.aim[1] + e.z * cy, v1 = .16 * v * T1;
      const lift = (st.lift * .8 + .004) * lerp(1.1, 1, min(1, amp));
      f.w = w; f.X = quintic(w, F.x, ex, F.vz * sin(F.yaw) * T1, v1 * sy); f.Z = quintic(w, F.z, ez, F.vz * cos(F.yaw) * T1, v1 * cy); f.y = quintic(w, F.y, e.y, F.vy * T1, -.12 * T1) + lift * (sin(PI * w ** .8) ** 2) + .042 * min(1, amp) * leg * sin(PI * w ** .62) ** 2; f.pitch = quintic(w, F.pt, -strike, F.vp * T1 * .5, .3 * T1); f.yw = lerp(F.yaw, F.yaw + wrapPi(f.aimYaw - F.yaw), smoothstep(0, 1, w));
      { const c = cos(m.h), n = sin(m.h), lx = (f.X - oX) * c - (f.Z - oZ) * n, lz = (f.X - oX) * n + (f.Z - oZ) * c, need = min(.1, track * 2) * (1 - smoothstep(.12, .42, abs(lz))) + .02 * quick + .045 * sideways * (1 - smoothstep(.12, .42, abs(lz))), k = max(0, need - s * lx) * smoothstep(0, .3, w) * s; f.X += k * c; f.Z -= k * n; f.clear = [k * c, -k * n]; } /* and goes round the standing leg, not through it */ f.toe = -max(0, F.pt) * (1 - smoothstep(0, .35, w));
    }
  }
  // coming to rest: once both feet are down and under the body, stop stepping
  if (!m.idle && v < .1 && !m.shuffle) { const A = m.feet.L, C = m.feet.R; if (A.on && C.on && hypot(...toLocal(m, ...A.plant).map((c, i) => (i ? c : 0))) < .1 && hypot(...toLocal(m, ...C.plant).map((c, i) => (i ? c : 0))) < .1) { m.idle = true; m.stance = m.load.x > 0 ? 1 : -1; m.shift = 3 + Math.random() * 6; } }

  // ---- weight: +1 is all on the left foot, -1 all on the right
  const uL = m.feet.L.u; let want; if (m.idle) { m.shift -= dt; if (m.shift < 0) { m.shift = 4 + Math.random() * 8; m.stance = Math.random() < .8 ? -m.stance : m.stance * .15; } want = .72 * m.stance; } else { const on = uL < D ? smoothstep(0, ds, uL) * (1 - smoothstep(.5, D, uL)) : 0; want = on * 2 - 1; }
  spring(m.load, want, m.idle ? 3.2 : 34, 1, dt); const wL = clamp(.5 + m.load.x / 2), wR = 1 - wL, w = { L: wL, R: wR };
  const walk = smoothstep(0, .35, v), lf = m.feet.L.on ? toLocal(m, ...m.feet.L.plant) : toLocal(m, m.feet.L.X, m.feet.L.Z), rf = m.feet.R.on ? toLocal(m, ...m.feet.R.plant) : toLocal(m, m.feet.R.X, m.feet.R.Z), breath = sin(tt * 1.5);

  // ---- hips ride over the loaded leg
  const hips = B[BI.hips], hipH = L.hipsY - L.hipY; let hy = 0;
  for (const N of N2) { const f = m.feet[N], loc = N === 'L' ? lf : rf, k = m.idle ? .05 : kneeStance(min(f.u, .75)) * (.55 + .45 * min(1, amp)) * st.push ** .5 + st.low * 9 + (1 - min(1, st.bob)) * .1, d2 = L.thigh ** 2 + L.shin ** 2 + 2 * L.thigh * L.shin * cos(k), o = tilt(f.on ? f.want ?? 0 : 0, ha, {}), hz = f.on ? loc[1] + o.z : 0; hy += w[N] * (o.y + sqrt(max(.2, d2 - hz * hz - .0012))); }
  if (!m.hy) { m.hy = SP(hy); m.mid = hy; } m.mid += (hy - m.mid) * (1 - exp(-dt * 1.6)); spring(m.hy, m.mid + (hy - m.mid) * lerp(1, clamp(st.bob, .8, 1.22), walk), m.idle ? 9 : 21, .85, dt);
  spring(m.hx, (wL * lf[0] + wR * rf[0]) * (m.idle ? .62 : .27 + st.sway * 2.6), m.idle ? 4 : 10, .8, dt);
  const A2 = m.load.x; spring(m.list, A2 * (m.idle ? .085 : st.list * 1.15 * min(1, amp)), m.idle ? 4 : 13, .62, dt); spring(m.yaw, m.idle ? .05 * m.stance * st.side : -st.yaw * 1.25 * clamp((lf[1] - rf[1]) / max(.3, step), -1.3, 1.3) * min(1, amp), m.idle ? 3 : 19, .8, dt);
  const hz0 = L.hipsZ + .012 * walk * (wL * lf[1] + wR * rf[1]) / max(.25, step) * -1 - .008 * (1 - walk), lean = st.lean * walk + clamp(m.acc.x * .055, -.07, .09);
  hips.position.set(m.hx.x + tip * .62, m.hy.x + hipH, hz0 + lean * .12); hips.rotation.set(.035 * walk + lean * .25 + jp * .3, m.yaw.x + jt * .2, m.list.x + jr * .3 - tip * .35, 'YXZ'); hips.quaternion.setFromEuler(hips.rotation);

  // ---- knees and ankles fit between the hips and the feet; a planted heel comes up early if the leg runs out of length
  for (const N of N2) {
    const f = m.feet[N], k = L[N], s = f.s, hj = T3.d.copy(k.hipOff).applyQuaternion(hips.quaternion).add(hips.position); let loc, y, yaw;
    if (f.on) { yaw = f.yaw; let pt = f.want ?? 0; if (!m.idle || abs(f.pitch) > .001) { const l0 = N === 'L' ? lf : rf; const len = (q) => { const o = tilt(q, ha, {}); return hypot(l0[0] + o.z * sin(yaw - m.h) - hj.x, l0[1] + o.z * cos(yaw - m.h) - hj.z, o.y - hj.y); }; if (f.q > .3 && len(max(0, pt)) > reach * .9965) { let a = max(0, pt), b = 1.1; for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (len(c) > reach * .9965) a = c; else b = c; } pt = b; } if (!m.idle) pt += .4 * min(1, amp) * (1 - .85 * max(sideways, quick)) * smoothstep(.76, 1, f.q) ** 1.5; } { const most = (p.brisk ? 17 : 13.5) * dt; f.pitch += clamp((pt - f.pitch) * (1 - exp(-dt * (m.idle ? 10 : 60))), -most * 1.6, most); } const o = tilt(f.pitch, ha, {}), l0 = N === 'L' ? lf : rf; loc = [l0[0] + o.z * sin(yaw - m.h), l0[1] + o.z * cos(yaw - m.h)]; y = o.y; f.toe = -max(0, f.pitch); } else { loc = N === 'L' ? lf : rf; y = f.y; yaw = f.yw; }
    const to = T3.e.set(loc[0], y, loc[1]).sub(hj), full = to.length(), soft = .012, lim = reach - .0008 - soft, d = full < lim ? full : lim + soft * (1 - exp((lim - full) / soft)); to.normalize(); const fy = wrapPi(yaw - m.h), dirY = fy * .55 + m.yaw.x * .45, pole = new THREE.Vector3(sin(dirY) + s * .02, 0, cos(dirY)).normalize();
    const al = (L.thigh ** 2 - L.shin ** 2 + d * d) / (2 * d), h = sqrt(max(0, L.thigh ** 2 - al * al)), sd = pole.clone().addScaledVector(to, -pole.dot(to)).normalize(), kn = to.clone().multiplyScalar(al).addScaledVector(sd, h), sh = to.clone().multiplyScalar(d).sub(kn);
    const qT = limbQuat(kn, pole, new THREE.Quaternion()).multiply(k.thighInv), qS = limbQuat(sh, pole, new THREE.Quaternion()).multiply(k.shinInv); B[BI['thigh' + N]].quaternion.copy(T3.q.copy(hips.quaternion).invert().multiply(qT)); B[BI['shin' + N]].quaternion.copy(T3.q.copy(qT).invert().multiply(qS));
    B[BI['foot' + N]].quaternion.copy(T3.q.copy(qS).invert().multiply(T3.q2.setFromEuler(new THREE.Euler(f.pitch, fy, 0, 'YXZ')))); B[BI['toe' + N]].rotation.x = f.toe; f.knee = PI - Math.acos(clamp((L.thigh ** 2 + L.shin ** 2 - d * d) / (2 * L.thigh * L.shin), -1, 1));
  }

  // ---- the trunk is a loose spring on top of the hips: it untwists against them and settles over the standing leg
  spring(m.cyaw, m.hyaw.x * .22 * smoothstep(.35, .9, abs(m.hyaw.x)) - m.yaw.x * (.55 + .35 * st.arm) + m.turn.x * .06 + clamp(lead, -1, 1) * .38 + .035 * noise(.31, 2) * (1 - walk), 12, .6, dt); spring(m.croll, -A2 * (.01 + st.roll * .8) * walk - (1 - walk) * m.list.x * .3 - m.turn.x * .03 * walk + st.shoulders * .4 + .008 * noise(.5, 4), 11, .65, dt);
  spring(m.pitch, lean, 9, .55, dt, -clamp(m.hy.v, -.6, .6) * 1.6 * walk); const ch = m.pitch.x + .01 * breath * (1 - walk);
  const tw = m.cyaw.x - m.yaw.x, rl = m.croll.x - m.list.x; B[BI.spine].rotation.set(ch * .5 - .03 * walk + jp * .4, tw * .45 + jt * .35, rl * .5 + jr * .35 - tip * .35); B[BI.chest].rotation.set(ch * .5 + .012 * breath * lerp(1, .5, walk), tw * .55 + jt * .45, rl * .5 + jr * .35 - tip * .1);

  // ---- arms: two-part pendulums. The opposite leg gives the push; weight and momentum do the rest.
  const sub = max(1, Math.ceil(dt * 120)), hd = dt / sub;
  for (const [N, s] of SIDES) {
    const a = m.arm[N], other = s > 0 ? rf : lf, vary = 1 + .22 * noise(.8, s * 3) * .6 + .12 * noise(.29, s * 7), A = min(.52, .43 * st.arm * (1 + s * st.armBias * 1.6)) * vary * min(1.1, amp), rest = -(.03 + .26 * st.elbow) * walk + .02 * (1 - walk) + .035 * noise(.43, 6 + s) * (1 - walk), goal = rest + A * clamp(other[1] / max(.34, step) + .1, -.8, .62) * walk;
    for (let i = 0; i < sub; i++) { const v0 = a.a.v; spring(a.a, goal, 14 - 7 * (1 - walk), lerp(.3, .55, walk), hd, -m.acc.x * 6); const swing = clamp((a.a.x - rest) / max(.08, A), -1, 1.2), bend = .13 + st.elbow * lerp(.45, .6, walk) + A * (.22 + 1.0 * max(0, swing) ** 1.4 + .22 * swing) * walk - .06 * walk; spring(a.e, bend, 12, .5, hd, -clamp((a.a.v - v0) / hd, -60, 60) * .22); if (a.e.x < .07) { a.e.x = .07; a.e.v = max(0, a.e.v); } spring(a.w, clamp(-(a.a.v + a.e.v) * .055, -.4, .4), 13, .45, hd); spring(a.o, .035 * abs(a.a.v) * walk, 8, .7, hd); }
    const cl = B[BI['clav' + N]], up = B[BI['upperArm' + N]], fo = B[BI['forearm' + N]], hn = B[BI['hand' + N]], fi = B[BI['fingers' + N]], sw = a.a.x - rest;
    cl.rotation.set(0, -s * .3 * sw, s * (.05 * max(0, sw) + .02 * noise(.4, s) + clamp(m.hy.v, -.5, .5) * .05 * walk + .014 * breath * (1 - walk)));
    const hang = .1 - p.armNeed - .35 * st.out * lerp(.4, 1, walk) - a.o.x * .5 - .1 * max(0, -sw) + .025 * noise(.5, 8 + s) - fl * (.62 + .2 * sin(tt * 9 + s * 2));
    up.rotation.set(-(a.a.x - ch * .8 + fl * .3 * sin(tt * 8 + s) - jp * .5), -s * (.02 + .32 * max(-.12, sw)), -s * hang - rl * .1 - m.croll.x * .7); fo.rotation.set(-a.e.x - fl * .55, s * (.05 - .1 * max(0, sw)), 0); hn.rotation.set(a.w.x - .05, 0, -s * (.05 + .22 * a.w.x) + s * .03 * noise(.9, s * 5));
    const R = T3.q3.setFromAxisAngle(ZAX, -s * ARM_OUT), Ri = T3.q2.copy(R).invert(); up.quaternion.multiply(R); fo.quaternion.premultiply(Ri).multiply(R); hn.quaternion.premultiply(Ri).multiply(R); fi.quaternion.setFromAxisAngle(p.grip[N], (.07 * noise(.6, s * 6) + .12 * st.idleArm + .16 * max(0, sw) + .17));
  }

  // ---- the head keeps itself steady in the world, looks where it is about to go, and glances around
  p.lookIn -= dt; if (p.lookIn < 0) { const calm = walk > .5, r = Math.random; p.look = r() < (calm ? .5 : .25) ? 0 : (r() * 2 - 1) * (calm ? .45 : .68); p.nod = (r() - .4) * .15; p.lookIn = (calm ? 1.6 : 1) + r() * 3.4; }
  const gz_ = p.gaze, lk = gz_ && gz_.yaw != null ? clamp(gz_.yaw, -1.15, 1.15) : p.look * (gz_ && gz_.pitch ? .25 : 1) * (1 - quick) + clamp(lead, -1.3, 1.3) * .8 + (p.headTo === undefined || p.tread ? 0 : clamp(wrapPi(p.headTo - m.h), -.9, .9) * .45); spring(m.hyaw, lk + clamp(m.turn.x * .55, -.5, .5), 6.2, .85, dt); p.nodNow += ((gz_ && gz_.pitch != null ? gz_.pitch : p.nod) + (gz_ && gz_.nod || 0) - p.nodNow) * (1 - exp(-dt * 5)); spring(m.hroll, m.croll.x * .25 - m.hyaw.x * .05 + .025 * noise(.36, 11), 9, .7, dt);
  const hw = m.hyaw.x - m.cyaw.x - jt * .8, hp = st.headDown * walk + p.nodNow - ch * .85 - .035 * walk - jp * .55, hr = m.hroll.x - m.croll.x - jr * .5 + tip * .6; B[BI.neck].rotation.set(hp * .4, hw * .4, hr * .5); B[BI.head].rotation.set(hp * .6, hw * .6, hr * .5);
  p.lookNow = m.hyaw.x; p.blink -= dt; if (p.blink < -.13) p.blink = 1.5 + Math.random() * 4; p.blinkU.value = p.blink < 0 ? 1 : 0;
  applyGestures(p, dt, time);
}

/* ---------- 17. Painting cloth: patterns, seams, pockets, buttons ---------- */
const atlasCv = () => { const c = document.createElement('canvas'); c.width = c.height = 1024; return c; };
function fabric(c, A, col, pat, col2, r, scale = 1) {
  const [x, y, w, h] = AT[A]; c.fillStyle = col; c.fillRect(x, y, w, h);
  if (pat === 'stripes') { c.fillStyle = col2; const n = 17 * h / 288 * scale; for (let i = 0; i < n; i++) c.fillRect(x, y + (i + .25) * h / n, w, h / n * .42); }
  if (pat === 'wide') { c.fillStyle = col2; const n = 5 * h / 288 * scale; for (let i = 0; i < n; i++) c.fillRect(x, y + (i + .3) * h / n, w, h / n * .5); }
  if (pat === 'plaid') { const k = 32 * scale; for (const [q, al, cc] of [[.42, .45, col2], [.12, .8, tint(col2, .4)], [.05, .7, '#fff3d8']]) { c.globalAlpha = al; c.fillStyle = cc; for (let i = 0; i * k < w; i++) c.fillRect(x + i * k + (q < .1 ? k * .7 : 0), y, k * q, h); for (let i = 0; i * k * .8 < h; i++) c.fillRect(x, y + i * k * .8 + (q < .1 ? k * .56 : 0), w, k * q * .8); } c.globalAlpha = 1; }
  if (pat === 'dots') { c.fillStyle = col2; for (let i = 0; i < w / 22; i++) for (let j = 0; j < h / 18; j++) { c.beginPath(); c.ellipse(x + (i + (j % 2) / 2) * 22 + 5, y + j * 18 + 5, 3.6, 3, 0, 0, TAU); c.fill(); } }
  if (pat === 'floral') for (let i = 0; i < w * h / 700; i++) { const px = x + r() * w, py = y + r() * h, s = 3 + r() * 3.4, a = r() * TAU; c.fillStyle = r() < .3 ? tint(col, .35, '#1c5a40') : col2; for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(px + cos(a + k * TAU / 5) * s, py + sin(a + k * TAU / 5) * s * .85, s * .62, s * .5, a + k * TAU / 5, 0, TAU); c.fill(); } c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(px, py, s * .4, 0, TAU); c.fill(); }
  if (pat === 'pin') { c.fillStyle = col2; c.globalAlpha = .55; for (let i = 0; i < w; i += 14) c.fillRect(x + i, y, 2, h); c.globalAlpha = 1; }
}
function clipTo(c, A, fn) { const [x, y, w, h] = AT[A]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.lineCap = c.lineJoin = 'round'; fn((u) => x + u * w, (v) => y + v * h, w, h); c.restore(); }
const brush = (c, pts, w, col, al = 1) => { // a stroke that swells in the middle and tapers at both ends
  const [a, b, d] = pts, nx = -(d[1] - a[1]), ny = d[0] - a[0], l = hypot(nx, ny) || 1; c.globalAlpha = al; c.fillStyle = col; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(b[0] + nx / l * w, b[1] + ny / l * w, ...d); c.quadraticCurveTo(b[0] - nx / l * w, b[1] - ny / l * w, ...a); c.fill(); c.globalAlpha = 1; };
const seam = (c, pts, col, w = 2, dash) => { c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); c.setLineDash([]); };
function emblem(c, x, y, s, col, col2, r) { // simple printed designs
  const k = floor(r() * 6); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = s * .12; const circ = (a, b, q) => { c.beginPath(); c.arc(a, b, q, 0, TAU); c.fill(); };
  if (k === 0) { circ(x, y, s * .42); c.fillStyle = col2; for (let i = 0; i < 4; i++) c.fillRect(x - s, y + s * (.02 + i * .13), s * 2, s * .05); } // setting sun
  if (k === 1) { c.beginPath(); c.moveTo(x - s * .7, y + s * .4); c.lineTo(x - s * .15, y - s * .45); c.lineTo(x + s * .15, y); c.lineTo(x + s * .32, y - s * .2); c.lineTo(x + s * .75, y + s * .4); c.fill(); } // mountains
  if (k === 2) for (let i = 0; i < 3; i++) { c.beginPath(); for (let j = 0; j <= 20; j++) c[j ? 'lineTo' : 'moveTo'](x - s * .6 + j * s * .06, y + (i - 1) * s * .28 + sin(j * .95) * s * .08); c.stroke(); } // waves
  if (k === 3) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 - PI / 2, q = i % 2 ? s * .22 : s * .52; c[i ? 'lineTo' : 'moveTo'](x + cos(a) * q, y + sin(a) * q); } c.fill(); } // star
  if (k === 4) { c.font = `800 ${s * 1.05}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(10 + floor(r() * 89)), x, y); }
  if (k === 5) { c.beginPath(); c.moveTo(x + s * .1, y - s * .55); c.lineTo(x - s * .3, y + s * .08); c.lineTo(x, y + s * .08); c.lineTo(x - s * .12, y + s * .55); c.lineTo(x + s * .32, y - s * .1); c.lineTo(x + s * .02, y - s * .1); c.fill(); } // bolt
}
function paintUpper(c, A, arm, kind, G, I, r) {
  const col = I.col, sh = tint(col, .26), dk = tint(col, .5), hi = light(col, .28), st = kind === 'denim' ? '#e0a552' : dk, yy = (y) => (Y1 - y) / (Y1 - Y0);
  fabric(c, A, col, I.pat, I.col2, r); fabric(c, arm, I.pat === 'raglan' ? I.col2 : col, I.pat === 'raglan' ? '' : I.pat, I.col2, r, 1.05);
  clipTo(c, A, (X, Y, w, h) => { const P = (u, y) => [X(u), Y(yy(y))];
    if (I.pat === 'block') { c.fillStyle = I.col2; c.fillRect(X(0), Y(yy(1.3)), w, h); c.fillStyle = '#fff6e6'; c.fillRect(X(0), Y(yy(1.3)) - 7, w, 7); }
    if (I.pat === 'graphic') emblem(c, X(.5), Y(yy(1.285)), 46, I.col2, col, r);
    // folds pulled from the armpits and gathered at the waist
    for (const s of [1, -1]) { brush(c, [P(.5 + s * .2, 1.3), P(.5 + s * .15, 1.235), P(.5 + s * .135, 1.16)], 5, sh, .85); brush(c, [P(.5 + s * .215, 1.22), P(.5 + s * .17, 1.17), P(.5 + s * .12, 1.15)], 4, sh, .7); brush(c, [P(.5 + s * .24, G.hem + .13), P(.5 + s * .17, G.hem + .105), P(.5 + s * .09, G.hem + .115)], 4.5, sh, .8); brush(c, [P(.5 + s * .25, G.hem + .075), P(.5 + s * .19, G.hem + .06), P(.5 + s * .13, G.hem + .066)], 3.6, sh, .7); brush(c, [P(.5 + s * .4, 1.3), P(.5 + s * .37, 1.2), P(.5 + s * .4, 1.1)], 5, sh, .6); }
    seam(c, [P(.25, 1.25), P(.25, .7)], sh, 2); seam(c, [P(.75, 1.25), P(.75, .7)], sh, 2);
    if (!G.gather) seam(c, [P(0, G.hem + .014), P(1, G.hem + .014)], sh, 2, kind === 'denim' ? [6, 4] : null);
    else { c.fillStyle = tint(col, .13); c.fillRect(X(0), Y(yy(G.hem + .042)), w, 90); for (let i = 0; i < 80; i++) { c.fillStyle = sh; c.globalAlpha = .55; c.fillRect(X(i / 80), Y(yy(G.hem + .04)), 2, 90); } c.globalAlpha = 1; }
    if (kind === 'shirt' || kind === 'tucked' || kind === 'polo' || kind === 'flannel') { const low = kind === 'polo' ? 1.31 : .7, off = G.open ? .012 : 0; for (const s of G.open ? [1, -1] : [0]) { c.fillStyle = tint(col, .1); if (I.pat !== 'plaid') c.fillRect(X(.5 + s * off) - 9, Y(yy(1.5)), 18, Y(yy(low)) - Y(yy(1.5))); seam(c, [[X(.5 + s * off) + 9, Y(0)], [X(.5 + s * off) + 9, Y(yy(low))]], sh, 2); seam(c, [[X(.5 + s * off) - 9, Y(0)], [X(.5 + s * off) - 9, Y(yy(low))]], sh, 2); } for (let y = 1.4; y > low; y -= .072) { c.fillStyle = dk; c.beginPath(); c.arc(X(.5 + off), Y(yy(y)) + 1.5, 4, 0, TAU); c.fill(); c.fillStyle = lum(col) > .75 ? '#d8d2c8' : '#fbf4e8'; c.beginPath(); c.arc(X(.5 + off), Y(yy(y)), 3.6, 0, TAU); c.fill(); }
      if (kind !== 'polo') { const px = X(.575), py = Y(yy(1.33)); c.strokeStyle = sh; c.lineWidth = 2.4; c.beginPath(); c.moveTo(px, py); c.lineTo(px + 46, py); c.lineTo(px + 46, py + 38); c.lineTo(px + 23, py + 47); c.lineTo(px, py + 38); c.closePath(); c.stroke(); c.lineWidth = 2; seam(c, [[px, py + 8], [px + 46, py + 8]], sh, 1.6); } }
    if (kind === 'hoodie') { const a = 1.09, b = .925; c.fillStyle = tint(col, .1); c.strokeStyle = dk; c.lineWidth = 2.6; c.beginPath(); c.moveTo(...P(.44, a)); c.lineTo(...P(.56, a)); c.lineTo(...P(.63, 1.0)); c.lineTo(...P(.63, b)); c.lineTo(...P(.37, b)); c.lineTo(...P(.37, 1.0)); c.closePath(); c.fill(); c.stroke(); }
    if (kind === 'denim') { for (const s of [1, -1]) { const q = (u) => .5 + s * u; seam(c, [P(q(0), 1.355), P(q(.25), 1.345)], st, 2, [6, 4]); seam(c, [P(q(.055), 1.35), P(q(.04), .9)], st, 2, [6, 4]); seam(c, [P(q(.15), 1.35), P(q(.11), .9)], st, 2, [6, 4]); const x0 = X(q(.105)) - 24, y0 = Y(yy(1.345)); c.fillStyle = tint(col, .12); c.strokeStyle = st; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + 48, y0); c.lineTo(x0 + 48, y0 + 14); c.lineTo(x0 + 24, y0 + 23); c.lineTo(x0, y0 + 14); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#d9b36a'; c.beginPath(); c.arc(x0 + 24, y0 + 14, 3.2, 0, TAU); c.fill(); seam(c, [P(q(.012), 1.45), P(q(.012), .8)], st, 2, [6, 4]); for (let y = 1.38; y > .95; y -= .075) { c.fillStyle = '#d9b36a'; c.beginPath(); c.arc(X(q(.024)), Y(yy(y)), 3.4, 0, TAU); c.fill(); } seam(c, [P(q(.5), 1.35), P(q(.25), 1.35)], st, 2, [6, 4]); } seam(c, [P(0, .965), P(1, .965)], st, 2, [6, 4]); }
    if (kind === 'bomber' || kind === 'vest') for (const s of [1, -1]) { c.fillStyle = '#d6d3cb'; c.fillRect(X(.5) + (s > 0 ? 2 : -7), Y(0), 5, h); if (kind === 'bomber') { seam(c, [P(.5 + s * .15, 1.1), P(.5 + s * .105, 1.0)], dk, 6); seam(c, [P(.5 + s * .15, 1.1), P(.5 + s * .105, 1.0)], hi, 1.6); } else seam(c, [P(.5 + s * .16, 1.06), P(.5 + s * .1, 1.0)], dk, 4); }
    if (kind === 'vest') for (let i = 0; i < 12; i++) seam(c, [P(0, 1.44 - i * .068), P(1, 1.44 - i * .068)], sh, 2.4);
    if (kind === 'blazer') for (const s of [1, -1]) { const q = (u) => .5 + s * u; c.fillStyle = tint(col, .14); c.strokeStyle = dk; c.lineWidth = 2.6; c.beginPath(); c.moveTo(...P(q(0), 1.5)); c.lineTo(...P(q(.1), 1.47)); c.lineTo(...P(q(.105), 1.375)); c.lineTo(...P(q(.075), 1.368)); c.lineTo(...P(q(.098), 1.345)); c.lineTo(...P(q(0), 1.1)); c.closePath(); c.fill(); c.stroke(); c.fillStyle = tint(col, .12); c.fillRect(X(q(.12)) - 28, Y(yy(1.0)), 56, 13); c.strokeRect(X(q(.12)) - 28, Y(yy(1.0)), 56, 13); c.fillStyle = dk; c.beginPath(); c.arc(X(q(.02)), Y(yy(1.08)), 5, 0, TAU); c.fill(); }
    if (kind === 'sweater') { c.globalAlpha = .35; for (let i = 0; i < 64; i++) { c.fillStyle = sh; c.fillRect(X(i / 64), Y(0), 1.6, h); } c.globalAlpha = 1; }
  });
  clipTo(c, arm, (X, Y, w, h) => { const ac = I.pat === 'raglan' ? I.col2 : col, sh = tint(ac, .24); const P = (u, t) => [X(u), Y(t / .53)], e = G.sleeve || .5; for (const [u, t, q] of [[.3, .27, 1], [.62, .29, -1], [.45, .31, 1], [.8, .265, -1]]) brush(c, [P(u - .1, t - .012 * q), P(u, t + .008), P(u + .11, t + .014 * q)], 4.6, sh, .8); for (const u of [.25, .7]) brush(c, [P(u - .1, e - .07), P(u, e - .06), P(u + .12, e - .075)], 4, sh, .7); if (G.cuff && G.gather) { c.fillStyle = tint(col, .13); c.fillRect(X(0), Y((e - .035) / .53), w, h); for (let i = 0; i < 26; i++) { c.fillStyle = sh; c.globalAlpha = .55; c.fillRect(X(i / 26), Y((e - .033) / .53), 2, h); } c.globalAlpha = 1; } else seam(c, [P(0, e - .012), P(1, e - .012)], sh, 2); if (kind === 'bomber' && I.col2) { c.fillStyle = I.col2; } if (kind === 'denim') seam(c, [P(0, e - .035), P(1, e - .035)], st, 2, [5, 4]); });
}
function paintLower(c, kind, G, I, r, skirt) {
  const col = I.col, sh = tint(col, .28), dk = tint(col, .5), hi = light(col, .2), den = G.paint === 'denim', st = den ? '#d99a4a' : dk; fabric(c, 'hips', col, skirt ? '' : I.pat, I.col2, r); fabric(c, 'leg', col, I.pat, I.col2, r);
  clipTo(c, 'leg', (X, Y, w, h) => { if (skirt) { const n = G.pleats || 7; for (let i = 0; i < n; i++) brush(c, [[X((i + .5) / n), Y(.12)], [X((i + .5) / n) + 3, Y(.6)], [X((i + .45) / n), Y(1)]], 5, sh, .6); c.fillStyle = tint(col, .14); c.fillRect(X(0), Y(0), w, h * .035); return; }
    const P = (u, y) => [X(u), Y((.86 - y) / .83)];
    if (den) { c.fillStyle = hi; for (const [u, y, a, b] of [[.25, .64, 44, 62]]) { c.globalAlpha = .3; c.beginPath(); c.ellipse(X(u), Y((.86 - y) / .83), a, b, 0, 0, TAU); c.fill(); c.globalAlpha = .26; c.beginPath(); c.ellipse(X(u), Y((.86 - y) / .83), a * .6, b * .74, 0, 0, TAU); c.fill(); } c.globalAlpha = 1; }
    for (const [u, y, d] of [[.14, .505, 1], [.34, .485, -1], [.22, .465, 1], [.75, .49, 1], [.66, .515, -1]]) brush(c, [P(u - .06, y + .01 * d), P(u, y - .004), P(u + .07, y + .012 * d)], 3.4, sh, .85); if (G.hem < .12) for (const [u, y] of [[.2, .16], [.4, .125], [.65, .15], [.85, .12]]) brush(c, [P(u - .08, y), P(u, y - .012), P(u + .09, y + .004)], 3.4, sh, .85); for (const u of [.1, .33]) brush(c, [P(u, .84), P(u + .05, .8), P(u + .11, .79)], 4.4, sh, .8);
    if (G.paint !== 'plain') seam(c, [P(.5, .9), P(.5, 0)], st, 2.2, den ? [6, 4] : null); if (kind === 'joggers' && I.col2) { c.fillStyle = I.col2; c.fillRect(X(.475), Y(0), w * .05, h); } seam(c, [P(0, G.hem + .018), P(1, G.hem + .018)], G.cuff ? dk : st, 2, den ? [6, 4] : null);
    if (kind === 'cargo') { const [x, y] = P(.5, .7); c.fillStyle = tint(col, .1); c.strokeStyle = dk; c.lineWidth = 2.6; c.fillRect(x - 42, y, 84, 38); c.strokeRect(x - 42, y, 84, 38); c.fillStyle = tint(col, .2); c.fillRect(x - 45, y - 3, 90, 12); c.strokeRect(x - 45, y - 3, 90, 12); } });
  if (!skirt) clipTo(c, 'hips', (X, Y, w, h) => { const P = (u, y) => [X(u), Y((1.1 - y) / .26)]; const top = G.waist; if (G.paint === 'plain') return; seam(c, [P(0, top - .035), P(1, top - .035)], st, 2.2, den ? [6, 4] : null); seam(c, [P(.5, top - .035), P(.5, .86)], dk, 2.6); if (den || G.paint !== 'jogger') { seam(c, [P(.512, top - .035), P(.52, .92), P(.5, .89)], st, 2, [5, 4]); c.fillStyle = '#c9a45c'; c.beginPath(); c.arc(...P(.5, top - .017), 5, 0, TAU); c.fill(); }
    for (const s of [1, -1]) { c.strokeStyle = st; c.lineWidth = 2.4; c.beginPath(); c.moveTo(...P(.5 + s * .1, top - .035)); c.quadraticCurveTo(...P(.5 + s * .13, .945), ...P(.5 + s * .22, .94)); c.stroke(); const bx = X(.5 + s * .4), by = Y((1.1 - .975) / .26); c.fillStyle = tint(col, .08); c.lineWidth = 2; c.beginPath(); c.moveTo(bx - 27, by); c.lineTo(bx + 27, by); c.lineTo(bx + 26, by + 42); c.lineTo(bx, by + 53); c.lineTo(bx - 26, by + 42); c.closePath(); c.fill(); c.stroke(); } brush(c, [P(.5, .9), P(.46, .885), P(.42, .87)], 4, sh, .8); brush(c, [P(.5, .9), P(.54, .885), P(.58, .87)], 4, sh, .8);
    if (I.belt) { c.fillStyle = I.belt; c.fillRect(X(0), Y((1.1 - top + .001) / .26), w, h * .115); const [x, y] = P(.5, top - .016); c.fillStyle = '#d8c9a0'; c.fillRect(x - 11, y - 8, 22, 17); c.fillStyle = I.belt; c.fillRect(x - 6, y - 4, 12, 9); } });
}
function paintShoes(c, kind, I) { const col = I.col, a = I.col2, dk = tint(col, .42); clipTo(c, 'shoe', (X, Y, w, h) => { c.fillStyle = col; c.fillRect(X(0), Y(0), w, h);
  if (kind === 'sneaker' || kind === 'hightop') { c.fillStyle = kind === 'hightop' ? '#f6f3ec' : tint(col, .1); c.beginPath(); c.ellipse(X(.5), Y(1), w * .1, h * .52, 0, 0, TAU); c.fill(); c.fillStyle = a; for (const s of [1, -1]) { if (kind === 'sneaker') { c.beginPath(); c.moveTo(X(.5 + s * .16), Y(.42)); c.lineTo(X(.5 + s * .21), Y(.42)); c.lineTo(X(.5 + s * .3), Y(.9)); c.lineTo(X(.5 + s * .23), Y(.9)); c.fill(); } else { c.beginPath(); c.arc(X(.5 + s * .3), Y(.3), 11, 0, TAU); c.fill(); } } c.fillRect(X(0), Y(.12), w * .06, h * .8); c.fillRect(X(.94), Y(.12), w * .06, h * .8); }
  if (kind !== 'loafer') for (let i = 0; i < (kind === 'boot' ? 5 : 4); i++) { const y = Y(.2 + i * .095); seam(c, [[X(.425), y], [X(.575), y + 4]], dk, 6); seam(c, [[X(.425), y], [X(.575), y + 4]], kind === 'boot' ? '#e6c98f' : '#fffdf6', 4); }
  else { c.fillStyle = dk; c.fillRect(X(.38), Y(.42), w * .24, 9); }
  if (kind === 'boot') { seam(c, [[X(0), Y(.93)], [X(1), Y(.93)]], '#e6c98f', 2.4, [5, 4]); seam(c, [[X(.36), Y(.6)], [X(.3), Y(.1)]], dk, 2.4); seam(c, [[X(.64), Y(.6)], [X(.7), Y(.1)]], dk, 2.4); } }); }
function paintPerson(c, o) {
  const T = TYPES[o.type], r = rng(o.seed + 5), C = o.colors; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = o.skin; c.fillRect(0, 0, 1024, 1024);
  paintHead(c, { face: o.face, skin: o.skin, sex: T.sex, hairColor: o.hairColor, eyes: o.eyes, stubble: o.stubble }); paintHair(c, { hairColor: o.hairColor });
  paintUpper(c, 'top', 'topArm', o.top, TOPS[o.top], C.top, r); if (OUTERS[o.outer]) paintUpper(c, 'out', 'outArm', o.outer, OUTERS[o.outer], C.outer, r);
  const D = TOPS[o.top].dress, G = D || BOTTOMS[o.bottom]; paintLower(c, o.bottom, G, D ? C.top : C.bottom, r, G.skirt !== undefined); paintShoes(c, o.shoes, C.shoes);
  const hat = C.hat, [hx, hy, hw, hh] = AT.hat; c.fillStyle = hat.col; c.fillRect(hx, hy, hw, hh); clipTo(c, 'hat', (X, Y, w, h) => { const s = tint(hat.col, .28); if (o.hat === 'cap') { for (let i = 0; i < 6; i++) seam(c, [[X((i + .5) / 6), Y(0)], [X((i + .5) / 6), Y(1)]], s, 2); emblem(c, X(.5), Y(.68), 34, hat.col2, hat.col, r); } if (o.hat === 'sunhat') { c.globalAlpha = .4; for (let i = 0; i < 16; i++) seam(c, [[X(0), Y(i / 16)], [X(1), Y(i / 16)]], s, 2); c.globalAlpha = 1; c.fillStyle = hat.col2; c.fillRect(X(0), Y(.76), w, h * .2); } if (o.hat === 'beanie') for (let i = 0; i < 40; i++) { c.globalAlpha = .45; c.fillStyle = s; c.fillRect(X(i / 40), Y(0), 2, h); c.globalAlpha = 1; } });
  const bag = C.bag; fabric(c, 'bag', bag.col, '', '', r); clipTo(c, 'bag', (X, Y, w, h) => { const s = tint(bag.col, .4); seam(c, [[X(0), Y(.26)], [X(1), Y(.26)]], s, 3); seam(c, [[X(0), Y(.29)], [X(1), Y(.29)]], '#d8d2c4', 2, [5, 3]); });
  const S = { skin: o.skin, skinDark: tint(o.skin, .24, '#7a2440'), hair: css(o.hairColor), hairDark: tint(o.hairColor, .3), sole: C.shoes.sole || '#f7f4ec', white: '#f6f3ec', metal: '#c9ccd2', dark: '#2b2630', accent: C.hat.col2, lens: '#33405c', topTrim: TOPS[o.top].collar ? C.top.col : tint(C.top.trim || C.top.col, .12), outTrim: C.outer ? tint(C.outer.trim || C.outer.col, .1) : '#888', botTrim: C.bottom.col, shoe: C.shoes.col, hatTrim: tint(o.hat === 'sunhat' ? hat.col : hat.brim || hat.col, .1), bagTrim: tint(bag.col, .22) };
  SW.forEach((k, i) => { c.fillStyle = S[k]; c.fillRect(352 + (i % 5) * 32, 896 + floor(i / 5) * 32, 32, 32); });
}

/* ---------- 18. Choosing people and outfits ---------- */
const SKINS = ['#fbdcc6', '#f3c5a4', '#e6ad83', '#d09566', '#b57a4e', '#925c3a', '#6f442c', '#512f20'];
const HAIRS = ['#1b1619', '#2e1f1a', '#4a2f20', '#74482a', '#a5713c', '#dcb265', '#b4512b', '#a39c96', '#e4ded6'], EYES = ['#5a3820', '#7a4e26', '#3f7ba8', '#4d8a5a', '#6d7a83', '#3a2a22'];
const PAL = { // [top, second top color, layer, bottom, shoes, accent]
  sunny: [['#ffb63d', '#fff4dc', '#3f6fa8', '#3b5f8f', '#f7f4ec', '#e8553d'], ['#f0604d', '#ffe3b8', '#e9dcc3', '#4a6d9c', '#fbf6ea', '#2f9c95']], fresh: [['#4cb7ae', '#fdf5e2', '#f2c14e', '#e6d6b8', '#fffaf0', '#ee6c4d'], ['#7cc6e8', '#fffbf0', '#2f4b73', '#d9c7a3', '#f7f4ec', '#f0604d']],
  street: [['#f7f3ea', '#e14b3c', '#3a3f4d', '#2d3340', '#f4efe4', '#e14b3c'], ['#2f3440', '#ffc94d', '#c8553d', '#3f4654', '#ffffff', '#ffc94d']], berry: [['#d9477a', '#ffe0e4', '#5a3d7a', '#33425e', '#f7f0ea', '#ffb63d'], ['#8f6bc4', '#f6ecff', '#e9e2d4', '#44506b', '#faf5ea', '#ef7d9d']],
  earth: [['#c4673c', '#f5dfbd', '#6d7a4a', '#a98d63', '#6b4a32', '#e9b44c'], ['#e9dcc0', '#8a4b32', '#8a5a3a', '#54603f', '#5a3e2c', '#c4673c']], navy: [['#f8f5ee', '#2f5d9b', '#27395c', '#cdb48a', '#8a5a3a', '#d9483b'], ['#8fb4dc', '#ffffff', '#2c3c5a', '#4b5568', '#5b3c2b', '#d9a441']], leaf: [['#5a9e5c', '#f7f1d8', '#2f5544', '#d8c8a4', '#f5f1e6', '#f2b134'], ['#f3efe2', '#3f8a5f', '#d0803a', '#3e5a80', '#fffaf0', '#3f8a5f']],
};
const DENIMS = ['#3c5f93', '#2c4468', '#6f97c4', '#2b2f3a'];
function rollPerson(seed, fixed = {}) {
  const r = rng(seed * 7919 + 13), ch = (p) => r() < p, type = fixed.type || pick(r, Object.keys(TYPES)), T = TYPES[type], f = T.sex === 'f', skI = floor(r() * 8);
  const face = rollFace(r, T), old = face.age > .55, dark = skI >= 5; let hairColor = old ? pick(r, ['#a39c96', '#e4ded6', '#8d8580']) : dark ? pick(r, HAIRS.slice(0, 3)) : skI >= 3 ? pick(r, HAIRS.slice(0, 5)) : pick(r, HAIRS.slice(1, 7));
  let hair = f ? pick(r, dark ? ['afro', 'curls', 'bun', 'ponytail', 'long', 'bob', 'wavy'] : ['long', 'wavy', 'bob', 'ponytail', 'bun', 'pixie', 'long', 'wavy']) : pick(r, dark ? ['buzz', 'crop', 'curls', 'afro', 'bald', 'buzz'] : ['crop', 'quiff', 'sidepart', 'messy', 'buzz', 'curls', old ? 'bald' : 'messy']);
  const o = { seed, type, skin: SKINS[skI], face, hairColor, hair, eyes: skI < 3 ? pick(r, EYES) : pick(r, ['#5a3820', '#3a2a22', '#7a4e26']), beard: !f && ch(.42) ? pick(r, ['full', 'full', 'goatee', 'tash', 'big']) : null, walk: pick(r, Object.keys(WALKS).filter((k) => (f ? k !== 'swagger' : k !== 'sway'))) };
  o.stubble = !f && !o.beard && ch(.45); rollOutfit(o, r); return Object.assign(o, fixed);
}
function rollOutfit(o, r) {
  const ch = (p) => r() < p, f = TYPES[o.type].sex === 'f', [c1, c2, c3, c4, c5, c6] = pick(r, PAL[pick(r, Object.keys(PAL))]), den = pick(r, DENIMS), plain = (x) => ({ col: x });
  const looks = [
    () => ({ top: 'tee', outer: 'none', bottom: pick(r, ['shorts', 'cargo', 'slim', 'straight', 'chinos']), shoes: pick(r, ['sneaker', 'sneaker', 'hightop']) }), () => ({ top: 'tee', outer: pick(r, ['flannel', 'denim', 'bomber', 'vest']), bottom: pick(r, ['slim', 'straight', 'chinos', 'joggers']), shoes: pick(r, ['sneaker', 'hightop', 'boot']) }),
    () => ({ top: 'tee', outer: 'hoodie', bottom: pick(r, ['joggers', 'slim', 'shorts', 'straight']), shoes: pick(r, ['sneaker', 'hightop']) }), () => ({ top: pick(r, ['polo', 'shirt']), outer: 'none', bottom: pick(r, ['chinos', 'shorts', 'straight']), shoes: pick(r, ['loafer', 'sneaker']) }),
    () => ({ top: 'tucked', outer: ch(.55) ? 'blazer' : 'none', bottom: pick(r, ['chinos', 'chinos', 'slim']), shoes: 'loafer' }), () => ({ top: 'sweater', outer: 'none', bottom: pick(r, ['chinos', 'straight', 'slim']), shoes: pick(r, ['boot', 'loafer', 'sneaker']) }), () => ({ top: 'long', outer: ch(.45) ? 'vest' : 'none', bottom: pick(r, ['straight', 'chinos', 'slim']), shoes: pick(r, ['boot', 'sneaker']) }),
  ];
  if (f) looks.push(() => ({ top: 'dress', outer: ch(.4) ? 'denim' : 'none', bottom: 'skirt', shoes: pick(r, ['sneaker', 'loafer']) }), () => ({ top: pick(r, ['vneck', 'tank', 'tucked']), outer: ch(.35) ? pick(r, ['denim', 'bomber']) : 'none', bottom: pick(r, ['skirt', 'pleated', 'maxi']), shoes: pick(r, ['sneaker', 'loafer', 'boot']) }), () => ({ top: pick(r, ['tank', 'vneck']), outer: ch(.4) ? 'hoodie' : 'none', bottom: pick(r, ['leggings', 'shorts', 'capris', 'slim']), shoes: 'sneaker' })); else looks.push(() => ({ top: 'tank', outer: 'none', bottom: pick(r, ['shorts', 'cargo', 'joggers']), shoes: 'sneaker' }));
  const L = pick(r, looks)(); if (TOPS[L.top].tuck && ['tucked'].includes(L.top) && BOTTOMS[L.bottom].skirt) L.top = 'vneck';
  const pat = { tee: ['', 'graphic', 'graphic', 'stripes', 'block', 'raglan', 'wide'], vneck: ['', '', 'stripes', 'dots'], polo: ['', 'wide', 'block'], shirt: ['', 'plaid', 'pin', 'floral', 'dots'], tucked: ['', '', 'pin'], long: ['stripes', '', 'raglan', 'wide'], sweater: ['', 'wide', 'block', 'stripes'], tank: ['', 'graphic', 'stripes'], dress: ['floral', 'dots', '', 'floral', 'stripes'] }[L.top], den2 = L.outer === 'denim';
  Object.assign(o, L, { hat: ch(.2) ? 'cap' : ch(.09) ? (f ? 'sunhat' : 'beanie') : ch(.05) ? 'beanie' : 'none', glasses: ch(.16) ? pick(r, ['round', 'square']) : ch(.12) ? 'shades' : 'none', bag: ch(.2) ? 'backpack' : ch(.16) ? 'crossbody' : ch(.08) ? 'waist' : 'none' });
  const jean = ['slim', 'straight'].includes(L.bottom), smart = L.top === 'tucked', topc = smart ? pick(r, ['#fbf8f0', '#cfe0f2', '#f7dcd6']) : c1;
  o.colors = { top: { col: topc, col2: smart ? '#8fa9cc' : c2, pat: pick(r, pat), trim: !smart && ch(.3) ? c2 : null }, outer: { col: den2 ? pick(r, ['#5b83b5', '#3d5f92', '#87a9cf']) : L.outer === 'flannel' ? pick(r, ['#c8463a', '#3f7a5c', '#3c5f93', c3]) : c3, col2: L.outer === 'flannel' ? '#2b2f3a' : c6, pat: L.outer === 'flannel' ? 'plaid' : '' },
    bottom: { col: jean ? den : L.bottom === 'leggings' ? pick(r, ['#2f3440', c4, '#4b3f5e']) : BOTTOMS[L.bottom].skirt ? pick(r, [c4, c6, c3]) : L.bottom === 'cargo' ? pick(r, ['#a8946a', '#6d7a4a', '#c9b68c']) : c4, col2: c6, pat: L.bottom === 'pleated' && ch(.5) ? 'plaid' : L.bottom === 'maxi' && ch(.5) ? 'floral' : '', belt: smart ? '#5b3c2b' : null }, shoes: { col: L.shoes === 'boot' ? pick(r, ['#9a6236', '#5a3e2c', '#3a3236']) : L.shoes === 'loafer' ? pick(r, ['#6b432c', '#3a2c2c', '#a5713c']) : pick(r, [c5, c5, c6, '#3a3f4d']), col2: c6 }, hat: { col: pick(r, [c6, c3, '#2f3440']), col2: '#fff4dc' }, bag: { col: pick(r, [c6, c3, '#8a5a3a', '#4a5264']) } };
  if (o.hat === 'sunhat') o.colors.hat = { col: '#ecd3a0', col2: c6 }; return o;
}
/* ---------- 19. Building one person ---------- */
const scratch = atlasCv(), sctx = scratch.getContext('2d', { willReadFrequently: true });
function buildPerson(o, close = true) {
  const T = TYPES[o.type], B = makeBody(T), Sk = new Skin(), level = close ? 2 : 1, q = close; B.hs = 1.055 * lerp(1, T.tall, .35);
  const H = makeHead(o.face, T), hat = o.hat && o.hat !== 'none', hair = hat && o.hair === 'afro' ? 'curls' : hat && o.hair === 'bun' ? 'ponytail' : o.hair;
  const top = TOPS[o.top], G = OUTERS[o.outer], D = top.dress; addSkin(Sk, B, o, level);
  if (D) addLower(Sk, B, D, level); else addLower(Sk, B, BOTTOMS[o.bottom], level);
  const low = D || BOTTOMS[o.bottom], under = low.skirt ? .012 : low.ease, tuck = low.skirt && !D ? { tuck: true, hem: 1.0, gather: 0, ease: min(top.ease, .01) } : {};
  addUpper(Sk, B, { ...top, ...tuck, ...(G && G.sleeve ? { sleeve: 0, ease: min(top.ease, .009), collar: G.hood || G.collar === 'shirt' ? null : top.collar, gather: 0, hem: D || tuck.hem ? tuck.hem || top.hem : max(top.hem, G.hem + .008) } : {}) }, 'top', level, 0, top.tuck || tuck.tuck ? 0 : under);
  if (G) addUpper(Sk, B, G, 'out', level, .006, under + .004); addShoes(Sk, B, o.shoes, level); addBag(Sk, B, o.bag, q);
  addHead(Sk, B, H, q); if (!HAIR[hair]?.fall && hair !== 'afro') addEars(Sk, B, H, q); addHair(Sk, B, H, hair, q, hat); addBeard(Sk, B, H, o.beard, q); addHat(Sk, B, H, o.hat, q); addGlasses(Sk, B, H, o.glasses, q);
  paintPerson(sctx, o); const cv = document.createElement('canvas'); cv.width = cv.height = close ? 1024 : 512; cv.getContext('2d').drawImage(scratch, 0, 0, cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const mat = celMaterial(tex), geo = Sk.geometry();
  // how far the arms must hang out to clear the hips and clothes
  const P = hang(B, (G || top).fall, 0, 0), thick = (G ? G.ease : top.ease) + (G && G.sleeve ? G.wide : 0); let armNeed = 0; for (let y = .92; y < 1.2; y += .04) armNeed = max(armNeed, (P(y)[0] + thick + B.armR(1.417 - y)[0] + .004 - T.sh) / (1.417 - y));
  return { o, geo, mat, tex, bp: B.bp, B, armNeed: clamp(armNeed, 0, .42), tris: geo.index.count / 3 };
}
function makeActor(body, r) {
  const mesh = new THREE.SkinnedMesh(body.geo, body.mat), bp = body.bp, bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
  BONES.forEach((n, i) => { const q = PARENT[n] ? bp[PARENT[n]] : [0, 0, 0]; bones[i].position.set(...add(bp[n], q, -1)); if (PARENT[n]) bones[BI[PARENT[n]]].add(bones[i]); });
  // the skeleton lives in the person's own space, so walking around the world never touches it: bones are only redone when the pose changes
  bones[0].updateMatrixWorld(true); const sk = new THREE.Skeleton(bones), redo = sk.update.bind(sk); sk.dirty = true; sk.update = () => { if (sk.dirty) { sk.dirty = false; redo(); } }; mesh.bindMode = 'detached'; mesh.bind(sk, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  const ink = new THREE.SkinnedMesh(body.geo, inkMat); ink.bindMode = 'detached'; ink.bind(sk, mesh.bindMatrix); ink.frustumCulled = false; mesh.boundingSphere = ink.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.3); ink.visible = false; mesh.add(ink);
  const tw = body.B.twist(.53), grip = (s) => { const n = add(body.B.armIn(s).map((x) => x * cos(tw)), [0, 0, 1], -sin(tw)), d = body.B.armDir(s), a = norm(cross(d, n)); return new THREE.Vector3(...a); };
  return { mesh, ink, bones, body, style: rollStyle(r, body.o), leg: measureLegs(bp), legScale: TYPES[body.o.type].tall, size: 1, armNeed: body.armNeed, blinkU: body.mat.userData.blink, grip: { L: grip(1), R: grip(-1) }, phase: r(), v: 0, x: 0, z: 0, vx: 0, dir: 1, lane: 0, pause: 0, next: 4 + r() * 24, look: 0, lookNow: 0, lookV: 0, lookIn: r() * 3, nod: 0, nodNow: 0, blink: r() * 4 };
}

/* ---------- Gestures ----------
   A gesture says where the wrist should be on this person's own body, which way the palm and
   fingers point, and where the elbow goes. The arm is then solved to fit, so one description
   works for every build and outfit. Arms ease in and out of gestures over the swinging walk. */
const unit = (x, y, z) => norm([x, y, z]);
const GEST = {
  hips: { name: 'Hands on hips', at: (g, s) => ['hips', g.side(s, 1.78, 1.035, .03)], fing: (s) => unit(-s * .3, -.3, .9), palm: (s) => unit(-s, -.1, .2), elbow: (s) => unit(s, -.05, -.55), curl: .1 },
  pocket: { name: 'Hands in pockets', at: (g, s) => ['hips', g.hoodie ? g.side(s, .62, 1.0, -.006) : g.inside(s)], fing: (g_, s, g) => (g.hoodie ? unit(-s * .85, -.35, -.25) : unit(s * .04, -1, -.06)), palm: (s) => unit(-s * .8, 0, -.6), elbow: (s) => unit(s, -.1, -.42), curl: .15 },
  phone: { name: 'Phone', one: true, at: (g, s) => ['chest', [s * .045, g.Y(1.135), g.front(1.16) + .17]], fing: (s) => unit(-s * .3, .62, .7), palm: (s) => unit(-s * .1, .62, -.75), elbow: (s) => unit(s * .55, -1, -.25), curl: .55, pitch: .5, prop: 1 },
  tap: { at: (g, s) => ['chest', [s * .075, g.Y(1.16), g.front(1.16) + .13]], fing: (s) => unit(-s * .75, .3, .6), palm: (s) => unit(-s * .3, -.55, .6), elbow: (s) => unit(s * .6, -1, -.2), curl: .35, move: (t) => [0, .008 * sin(t * 9) * (sin(t * 1.3) > 0), 0] },
  photo: { name: 'Taking a photo', at: (g, s) => ['chest', [s * .098, g.head + .0, g.front(1.3) + .27]], fing: (s) => unit(-s * .12, .97, .12), palm: (s) => unit(-s, -.05, -.2), elbow: (s) => unit(s * .7, -1, 0), curl: .32, pitch: -.03, prop: 2 },
  strap: { name: 'Holding straps', at: (g, s) => ['chest', [s * (g.strapX + .035), g.Y(1.2), g.front(1.27, s * .62) + .04]], fing: (s) => unit(-s * .3, .95, .05), palm: (s) => unit(-s * .55, .05, -.85), elbow: (s) => unit(s * .6, -1, -.35), curl: .95 },
  bag: { at: (g) => ['hips', [g.side(1, 1.45, 1.03, .05)[0], g.Y(1.045), .03]], fing: (s) => unit(-s * .1, -.55, .85), palm: (s) => unit(-s, -.3, 0), elbow: (s) => unit(s * .7, -.1, -.8), curl: .3 },
  watch: { one: true, at: (g, s) => ['chest', [s * .035, g.Y(1.2), g.front(1.2) + .15]], fing: (s) => unit(-s, .06, .2), palm: () => unit(0, -.8, -.6), elbow: (s) => unit(s * .8, -.75, 0), curl: .5, pitch: .42 },
  shade: { name: 'Shading eyes', one: true, at: (g, s) => ['head', [s * .125, g.head + .152, .1]], fing: (s) => unit(-s * .95, .12, .3), palm: () => unit(0, -.95, -.25), elbow: (s) => unit(s, -.45, .25), curl: .02, pitch: -.06 },
  point: { name: 'Pointing', one: true, far: true, palm: (s) => unit(-s, -.2, 0), elbow: (s) => unit(s * .5, -1, 0), curl: .12 },
  whatup: { at: (g, s) => ['chest', [s * .37, g.Y(1.12), g.front(1.16) + .13]], fing: (s) => unit(s * .5, .12, .85), palm: (s) => unit(-s * .1, 1, .05), elbow: (s) => unit(s * .4, -1, -.45), curl: .12, pitch: -.02 },
  rub: { at: (g, s) => ['chest', [-s * .13, g.Y(1.345), g.front(1.34) + .075]], fing: (s) => unit(-s, .3, -.25), palm: (s) => unit(-s * .2, -.2, -1), elbow: (s) => unit(s * .5, -1, .3), curl: .3 },
  palm: { at: (g, s) => ['chest', [s * .17, g.Y(1.25), g.front(1.2) + .25]], fing: (s) => unit(-s * .05, 1, .12), palm: () => unit(0, -.05, 1), elbow: (s) => unit(s * .6, -1, -.2), curl: .02 },
  talk: { name: 'Talking', at: (g, s) => ['chest', [s * .2, g.Y(1.13), g.front(1.16) + .19]], fing: (s) => unit(-s * .15, .28, .95), palm: (s) => unit(-s * .65, .75, 0), elbow: (s) => unit(s * .5, -1, -.4), curl: .22, move: (t, s) => [.05 * sin(t * 2.1 + s) + .02 * sin(t * 5.3), .055 * sin(t * 2.9 + s * 2) + .03 * sin(t * 4.7), .04 * sin(t * 2.4 + s)] },
};
function bodyGuide(p) { // this person's landmarks, measured on top of their clothes
  const B = p.body.B, o = p.body.o, G = OUTERS[o.outer] || TOPS[o.top], e = G.ease + .008, P = hang(B, G.fall, 0, 0), bp = p.body.bp, L = (a, b) => hypot(...add(bp[a], bp[b], -1)), Y = (y) => B.place([0, y, 0])[1];
  const on = (ph, y, x) => B.place(B.torso(ph, y, e + x, P(y))), Z3 = new THREE.Vector3(0, 0, 1), dir = (a, b) => V(add(bp[b], bp[a], -1)).normalize(), g = { Y, head: B.headAt[1], hoodie: o.outer === 'hoodie', strapX: B.T.sh * .5 * B.wide, inside: (s) => B.place(B.torso(s * 1.0, .955, -.03)), side: (s, ph, y, x) => on(s * ph, y, x), front: (y, ph = 0) => on(ph, y, 0)[2], up: L('upperArmL', 'forearmL'), fo: L('forearmL', 'handL') };
  for (const [N, s] of SIDES) { const tw = B.twist(.53), n = add(B.armIn(s).map((x) => x * cos(tw)), [0, 0, 1], -sin(tw)), d = B.armDir(s); g[N] = { u0: limbQuat(dir('upperArm' + N, 'forearm' + N), Z3, new THREE.Quaternion()).invert(), f0: limbQuat(dir('forearm' + N, 'hand' + N), Z3, new THREE.Quaternion()).invert(), h0: frameQ(d, n, new THREE.Quaternion()).invert(), axis: dir('forearm' + N, 'hand' + N) }; }
  return g;
}
const G3 = { m: new THREE.Matrix4(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() };
function frameQ(d, n, out) { const y = G3.a.set(...d).normalize(), z = G3.b.set(...n).addScaledVector(y, -y.dot(G3.b.set(...n))).normalize(), x = G3.c.crossVectors(y, z); return out.setFromRotationMatrix(G3.m.makeBasis(x, y, z)); }
const link = (B, n) => { const b = B[BI[n]]; b.updateMatrix(); if (PARENT[n]) b.matrixWorld.multiplyMatrices(B[BI[PARENT[n]]].matrixWorld, b.matrix); else b.matrixWorld.copy(b.matrix); return b.matrixWorld; };
function applyGestures(p, dt, time) {
  const act = p.act; let busy_ = false; for (const [N] of SIDES) if ((act && act[N]) || (p.hold && p.hold[N].w > .004)) busy_ = true; if (!busy_) { p.prop = 0; return; }
  const B = p.bones, g = p.guide ||= bodyGuide(p); p.hold ||= { L: { w: 0, v: 0, q: null }, R: { w: 0, v: 0, q: null } }; for (const n of ['root', 'hips', 'spine', 'chest', 'neck', 'head']) link(B, n); let prop = 0;
  for (const [N, s] of SIDES) {
    const h = p.hold[N], want = act && act[N]; if (want) h.is = want; const goal = want ? 1 : 0, f = 1 - exp(-dt * 60); h.v += ((goal - h.w) * 42 - h.v * 12.5) * dt; h.w = clamp(h.w + h.v * dt); if (h.w < .004 && !want) { h.q = null; h.v = 0; continue; }
    const G = GEST[h.is], up = B[BI['upperArm' + N]], fo = B[BI['forearm' + N]], hn = B[BI['hand' + N]], fi = B[BI['fingers' + N]], cm = link(B, 'clav' + N), cq = new THREE.Quaternion().setFromRotationMatrix(cm), S = up.position.clone().applyMatrix4(cm); let W_, fd, pn = G.palm(s), base = 'chest';
    if (G.far) { const yaw = p.pointYaw ?? s * .4, d = [sin(yaw) * cos(.16), sin(.16), cos(yaw) * cos(.16)]; W_ = S.clone().add(V(d).multiplyScalar((g.up + g.fo) * .975)); fd = d; base = null; } else { const [bn, at] = G.at(g, s); base = bn; const bp = p.body.bp[bn], off = G.move ? G.move(time + p.style.seed, s) : [0, 0, 0]; W_ = V(add(add(at, bp, -1), off)).applyMatrix4(B[BI[bn]].matrixWorld); fd = G.fing.length > 2 ? G.fing(0, s, g) : G.fing(s, g); }
    const bq = new THREE.Quaternion(); if (base) bq.setFromRotationMatrix(B[BI[base]].matrixWorld); const pole = V(G.elbow(s)).applyQuaternion(bq), to = W_.sub(S), full = to.length(), d = clamp(full, abs(g.up - g.fo) + .02, (g.up + g.fo) * .995); to.normalize();
    const al = (g.up ** 2 - g.fo ** 2 + d * d) / (2 * d), hh = sqrt(max(0, g.up ** 2 - al * al)), out = pole.addScaledVector(to, -pole.dot(to)).normalize(), el = to.clone().multiplyScalar(al).addScaledVector(out, hh), fa = to.clone().multiplyScalar(d).sub(el), front = out.clone().negate();
    const qU = limbQuat(el, front, new THREE.Quaternion()).multiply(g[N].u0), qF = limbQuat(fa, front, new THREE.Quaternion()).multiply(g[N].f0), qH = frameQ(V(fd).applyQuaternion(bq).toArray(), V(pn).applyQuaternion(bq).toArray(), new THREE.Quaternion()).multiply(g[N].h0);
    // turning the palm over happens along the forearm, not at the wrist alone
    const rel = qF.clone().invert().multiply(qH), ax = g[N].axis, tw = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w), part = new THREE.Quaternion().setFromAxisAngle(ax, wrapPi(tw) * .55); qF.multiply(part);
    const t = [cq.invert().multiply(qU), qU.clone().invert().multiply(qF), qF.clone().invert().multiply(qH), new THREE.Quaternion().setFromAxisAngle(p.grip[N], G.curl + .03 * sin(time * 1.7 + s))]; const joints = [up, fo, hn, fi];
    if (!h.q) h.q = joints.map((j) => j.quaternion.clone()); const k = 1 - exp(-dt * 8.5); h.q.forEach((q, i) => { q.slerp(t[i], h.w > .97 && !G.move ? max(k, f * .5) : k); joints[i].quaternion.slerp(q, h.w); }); if (G.prop && want && h.w > .45) prop = G.prop === 2 ? 2 : G.prop * s;
  }
  p.prop = prop;
}

/* ---------- What people do when they stop, and out of habit while they walk ---------- */
function habit(p, r) { // something a person keeps doing as they go
  const o = p.body.o, x = r(), skirt = TOPS[o.top].dress || BOTTOMS[o.bottom].skirt; p.habit = null; if (o.bag === 'backpack' && x < .4) p.habit = x < .22 ? { L: 'strap', R: 'strap' } : { [x < .31 ? 'L' : 'R']: 'strap' }; else if (o.bag === 'crossbody' && x < .3) p.habit = { L: 'bag' }; else if (x > .93) p.habit = { R: 'phone', pitch: .42 }; else if (x > .78 && !skirt && !OUTERS[o.outer]?.open && o.outer !== 'vest') p.habit = { L: 'pocket', R: 'pocket' };
}
function doing(p, kind) { // turn a named activity into what each arm does and where the eyes go
  const s = p.style.side > 0 ? ['L', 'R'] : ['R', 'L'], o = p.body.o, skirt = TOPS[o.top].dress || BOTTOMS[o.bottom].skirt; const A = { phone: { [s[1]]: 'phone', [s[0]]: p.style.idleArm > .5 ? 'tap' : null, pitch: .5, still: true }, hips: p.style.idleArm > .4 ? { L: 'hips', R: 'hips' } : { [s[0]]: 'hips' }, pocket: skirt ? {} : { L: 'pocket', R: 'pocket' }, photo: { L: 'photo', R: 'photo', pitch: -.04, still: true }, strap: { L: 'strap', R: 'strap' }, bag: { L: 'bag', pitch: .25 }, watch: { [s[0]]: 'watch', pitch: .42, yaw: 0 }, shade: { [s[1]]: 'shade', pitch: -.06 }, point: { [s[1]]: 'point' }, talk: p.style.idleArm > .45 ? { L: 'talk', R: 'talk' } : { [s[1]]: 'talk' }, look: {} }; return A[kind] ? { kind, ...A[kind] } : null;
}
function pickPause(p, r) { const o = p.body.o, l = ['phone', 'phone', 'look', 'look', 'hips', 'photo']; if (!o.hat || o.hat === 'none') l.push('shade'); if (o.bag === 'backpack') l.push('strap', 'strap'); if (o.bag === 'crossbody') l.push('bag'); if (!TOPS[o.top].dress && !BOTTOMS[o.bottom].skirt && !OUTERS[o.outer]?.open && o.outer !== 'vest') l.push('pocket', 'pocket'); return pick(r, l); }

/* ---------- Detail levels ----------
   Each finished person gets three simpler versions, made automatically from the full one:
   first drop what can never be seen (skin under a jacket, scalp under hair), then merge
   points where it changes the shape least. All versions share one set of vertices and one
   texture, so they cost almost no memory and any new clothing gets them for free. */
const LODS = [6500, 2300, 850]; // triangles, after the full version
const seeRT = { t: null };
function seenTriangles(renderer, geo) { // draw every triangle in its own color from all around, and note which ones show up
  const S = 384, idx = geo.index.array, pos = geo.attributes.position.array, n = idx.length / 3, P = new Float32Array(idx.length * 3); for (let i = 0; i < idx.length; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = pos[idx[i] * 3 + k];
  if (!seeRT.t) { seeRT.t = new THREE.WebGLRenderTarget(S, S, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); seeRT.m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: 'in vec3 position; uniform mat4 projectionMatrix, modelViewMatrix; flat out int id; void main(){ id = gl_VertexID / 3 + 1; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'precision highp float; precision highp int; flat in int id; out vec4 o; void main(){ o = vec4(float(id & 255), float((id >> 8) & 255), float((id >> 16) & 255), 255.) / 255.; }' }); seeRT.c = new THREE.OrthographicCamera(-1.02, 1.02, 1.02, -1.02, .1, 8); seeRT.b = new Uint8Array(S * S * 4); seeRT.s = new THREE.Scene(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const mesh = new THREE.Mesh(g, seeRT.m); mesh.frustumCulled = false; seeRT.s.add(mesh); const seen = new Uint8Array(n), old = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(), sh = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.setClearColor(0, 0); renderer.setRenderTarget(seeRT.t);
  const D = 20; for (let i = 0; i < D; i++) { const y = 1 - (i + .5) / D * 1.75, r = sqrt(1 - y * y), a = i * 2.39996; seeRT.c.position.set(cos(a) * r * 4, .95 + y * 4, sin(a) * r * 4); seeRT.c.lookAt(0, .95, 0); renderer.clear(); renderer.render(seeRT.s, seeRT.c); renderer.readRenderTargetPixels(seeRT.t, 0, 0, S, S, seeRT.b); const b = seeRT.b; for (let k = 0; k < b.length; k += 4) { const id = b[k] | (b[k + 1] << 8) | (b[k + 2] << 16); if (id) seen[id - 1] = 1; } }
  renderer.setRenderTarget(old); renderer.setClearColor(col, al); renderer.shadowMap.enabled = sh; seeRT.s.remove(mesh); g.dispose(); return seen;
}
function simplify(geo, keep, targets) {
  const pos = geo.attributes.position.array, uv = geo.attributes.uv.array, src = geo.index.array, nv = pos.length / 3, G = new Int32Array(nv), key = new Map(), X = [];
  for (let i = 0; i < nv; i++) { const k = `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`; let g = key.get(k); if (g === undefined) { key.set(k, g = X.length / 3); X.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } G[i] = g; }
  const ng = X.length / 3; if (keep) { const near = new Uint8Array(ng); for (let t = 0; t < keep.length; t++) if (keep[t]) for (let k = 0; k < 3; k++) near[G[src[t * 3 + k]]] = 1; for (let t = 0; t < keep.length; t++) keep[t] = near[G[src[t * 3]]] | near[G[src[t * 3 + 1]]] | near[G[src[t * 3 + 2]]]; }
  const T = []; for (let t = 0; t < src.length / 3; t++) { const a = src[t * 3], b = src[t * 3 + 1], c = src[t * 3 + 2]; if ((!keep || keep[t]) && G[a] !== G[b] && G[b] !== G[c] && G[a] !== G[c]) T.push(a, b, c); }
  let live = T.length / 3; const dead = new Uint8Array(live), tris = Array.from({ length: ng }, () => []), Q = new Float64Array(ng * 10), ver = new Int32Array(ng), gone = new Uint8Array(ng);
  const plane = (g, a, b, c, d, w) => { const q = g * 10; Q[q] += w * a * a; Q[q + 1] += w * a * b; Q[q + 2] += w * a * c; Q[q + 3] += w * a * d; Q[q + 4] += w * b * b; Q[q + 5] += w * b * c; Q[q + 6] += w * b * d; Q[q + 7] += w * c * c; Q[q + 8] += w * c * d; Q[q + 9] += w * d * d; };
  const nrm = (a, b, c) => { const ux = X[b * 3] - X[a * 3], uy = X[b * 3 + 1] - X[a * 3 + 1], uz = X[b * 3 + 2] - X[a * 3 + 2], vx = X[c * 3] - X[a * 3], vy = X[c * 3 + 1] - X[a * 3 + 1], vz = X[c * 3 + 2] - X[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  const E = new Map(); for (let t = 0; t < live; t++) { const v = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], g = v.map((i) => G[i]), n = nrm(...g), l = hypot(...n) || 1e-12, d = -(n[0] * X[g[0] * 3] + n[1] * X[g[0] * 3 + 1] + n[2] * X[g[0] * 3 + 2]) / l, head = X[g[0] * 3 + 1] > 1.4 ? 2.2 : 1; for (const i of g) { plane(i, n[0] / l, n[1] / l, n[2] / l, d, l * head); tris[i].push(t); }
    for (let k = 0; k < 3; k++) { const a = g[k], b = g[(k + 1) % 3], kk = a < b ? a * 1e6 + b : b * 1e6 + a, e = E.get(kk), w = a < b ? [v[k], v[(k + 1) % 3]] : [v[(k + 1) % 3], v[k]]; if (!e) E.set(kk, { a: min(a, b), b: max(a, b), w, n: n.map((x) => x / l), c: 1 }); else { e.c++; if (e.w[0] !== w[0] || e.w[1] !== w[1]) e.seam = 1; } } }
  for (const e of E.values()) if (e.c === 1 || e.seam) { const d = [X[e.b * 3] - X[e.a * 3], X[e.b * 3 + 1] - X[e.a * 3 + 1], X[e.b * 3 + 2] - X[e.a * 3 + 2]], m = norm(cross(d, e.n)), w = dot(d, d) * (e.c === 1 ? 4 : 1.2), o = -(m[0] * X[e.a * 3] + m[1] * X[e.a * 3 + 1] + m[2] * X[e.a * 3 + 2]); plane(e.a, ...m, o, w); plane(e.b, ...m, o, w); }
  const cost = (a, b) => { // error if a moves onto b
    const x = X[b * 3], y = X[b * 3 + 1], z = X[b * 3 + 2], p = a * 10, q = b * 10, s = (i) => Q[p + i] + Q[q + i]; const l = (X[a * 3] - x) ** 2 + (X[a * 3 + 1] - y) ** 2 + (X[a * 3 + 2] - z) ** 2; return x * x * s(0) + 2 * x * y * s(1) + 2 * x * z * s(2) + 2 * x * s(3) + y * y * s(4) + 2 * y * z * s(5) + 2 * y * s(6) + z * z * s(7) + 2 * z * s(8) + s(9) + l * 1.5e-7; };
  const H = []; const up = (h) => { let i = H.length; H.push(h); while (i) { const p = (i - 1) >> 1; if (H[p].c <= h.c) break; H[i] = H[p]; i = p; } H[i] = h; }, pop = () => { const top = H[0], h = H.pop(); if (H.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= H.length) break; if (k + 1 < H.length && H[k + 1].c < H[k].c) k++; if (H[k].c >= h.c) break; H[i] = H[k]; i = k; } H[i] = h; } return top; };
  const offer = (a, b) => { const x = cost(a, b), y = cost(b, a); up(x <= y ? { c: x, a, b, va: ver[a], vb: ver[b] } : { c: y, a: b, b: a, va: ver[b], vb: ver[a] }); }; for (const e of E.values()) offer(e.a, e.b); E.clear();
  const tryMerge = (a, b) => { const map = new Map(), mv = []; for (const t of tris[a]) { if (dead[t]) continue; let wa = -1, wb = -1; for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (G[v] === a) wa = v; else if (G[v] === b) wb = v; } if (wb >= 0) map.set(wa, wb); else mv.push(t); } if (!map.size) return false;
    for (const t of mv) { const g = [0, 1, 2].map((k) => G[T[t * 3 + k]]), k = g.indexOf(a), wa = T[t * 3 + k]; if (!map.has(wa)) { let best = -1, bd = 1e-4; for (const [u, w] of map) { const q = (uv[u * 2] - uv[wa * 2]) ** 2 + (uv[u * 2 + 1] - uv[wa * 2 + 1]) ** 2; if (q < bd) { bd = q; best = w; } } if (best < 0) return false; map.set(wa, best); } const n0 = nrm(...g); g[k] = b; const n1 = nrm(...g); if (dot(n0, n1) < .25 * hypot(...n0) * hypot(...n1)) return false; }
    for (const t of tris[a]) { if (dead[t]) continue; let hit = false; for (let k = 0; k < 3; k++) if (G[T[t * 3 + k]] === b) hit = true; if (hit) { dead[t] = 1; live--; } else { for (let k = 0; k < 3; k++) if (G[T[t * 3 + k]] === a) T[t * 3 + k] = map.get(T[t * 3 + k]); tris[b].push(t); } }
    gone[a] = 1; tris[a] = []; for (let i = 0; i < 10; i++) Q[b * 10 + i] += Q[a * 10 + i]; ver[b]++; tris[b] = tris[b].filter((t) => !dead[t]); const nb = new Set(); for (const t of tris[b]) for (let k = 0; k < 3; k++) nb.add(G[T[t * 3 + k]]); nb.delete(b); for (const x of nb) offer(b, x); return true; };
  const out = [], Ix = nv > 65535 ? Uint32Array : Uint16Array; for (const want of targets) { while (live > want && H.length) { const h = pop(); if (gone[h.a] || gone[h.b] || h.va !== ver[h.a] || h.vb !== ver[h.b]) continue; if (!tryMerge(h.a, h.b) && tryMerge(h.b, h.a)) continue; } const ix = new Ix(live * 3); let j = 0; for (let t = 0; t < dead.length; t++) if (!dead[t]) { ix[j++] = T[t * 3]; ix[j++] = T[t * 3 + 1]; ix[j++] = T[t * 3 + 2]; } out.push(ix); }
  return out;
}
function addLevels(renderer, body) {
  const seen = seenTriangles(renderer, body.geo), ix = simplify(body.geo, seen, LODS); body.lods = [body.geo, ...ix.map((a) => { const g = new THREE.BufferGeometry(); for (const k in body.geo.attributes) g.setAttribute(k, body.geo.attributes[k]); g.setIndex(new THREE.BufferAttribute(a, 1)); return g; })]; body.shades = body.lods.slice(1).map((g) => { const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(g.index); return c; }); body.lodTris = body.lods.map((g) => g.index.count / 3); return body;
}

const Places = (() => {
/* ==================== PLACES: a kit for building things ====================
   The same idea as the people: rounded forms made by code, surfaces painted on a canvas, lit in the same flat steps.
   Everything shares one set of painted tiles and one material, so a whole stretch of park is a single draw. */
const Col = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }, colMemo = new Map(), C3 = (c) => { let v = colMemo.get(c); if (!v) colMemo.set(c, v = Col(c)); return v; };
const mixc = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`, dark = (c, t = .25) => mixc(c, '#3a2352', t), pale = (c, t = .3) => mixc(c, '#fff4e0', t);

/* ---------- Painted tiles. White areas take the object's color; masked areas keep their own. ---------- */
let PX = innerWidth < 700 ? 256 : 512; const TILES = [], TILE = {}, tileM = [];
const tile = (name, metres, paint) => { TILE[name] = TILES.length; TILES.push(paint); tileM.push(metres); };
const seedOf = (s) => [...s].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7);
const strokes = (c, r, n, col, w, len, ang, al) => { c.strokeStyle = col; c.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = r() * 512, y = r() * 512, a = ang + (r() - .5) * .3, l = len * (.5 + r()); c.globalAlpha = al * (.4 + r() * .6); c.lineWidth = w * (.5 + r()); for (const ox of [0, 512, -512]) for (const oy of [0, 512, -512]) { if (x + ox < -80 || x + ox > 592 || y + oy < -80 || y + oy > 592) continue; c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + cos(a) * l, y + oy + sin(a) * l); c.stroke(); } } c.globalAlpha = 1; };
const S_ = '#8b7fa8'; // shade tone used inside tiles: cool, never gray
tile('plain', 2, (c, m, r) => { strokes(c, r, 60, S_, 26, 90, .1, .05); });
tile('planks', 1.28, (c, m, r) => { for (let i = 0; i < 8; i++) { const y = i * 64; c.fillStyle = ['#fff', '#f1ebe4', '#f8f3ee', '#e9e1da'][floor(r() * 4)]; c.fillRect(0, y, 512, 64); const j = r() * 512; c.fillStyle = '#6d5a72'; c.globalAlpha = .5; c.fillRect(0, y, 512, 3.5); c.fillRect(j, y, 3.5, 64); c.globalAlpha = .75; c.fillStyle = '#fff'; c.fillRect(0, y + 4, 512, 3); c.globalAlpha = .16; c.strokeStyle = '#6d5a72'; c.lineWidth = 2.2; for (let k = 0; k < 4; k++) { const yy = y + 14 + r() * 42, a = r() * 6; c.beginPath(); for (let x = 0; x <= 512; x += 16) c.lineTo(x, yy + sin(x / 512 * TAU + a) * 4); c.stroke(); } c.globalAlpha = 1; } });
tile('siding', 1.6, (c) => { for (let i = 0; i < 8; i++) { const g = c.createLinearGradient(0, i * 64, 0, i * 64 + 64); g.addColorStop(0, '#fff'); g.addColorStop(.8, '#f4eff2'); g.addColorStop(.86, '#c9bfd2'); g.addColorStop(1, '#a99db9'); c.fillStyle = g; c.fillRect(0, i * 64, 512, 64); } });
tile('brick', 1.6, (c, m, r) => { c.fillStyle = '#efe0c9'; c.fillRect(0, 0, 512, 512); m.fillStyle = '#000'; m.fillRect(0, 0, 512, 512); for (let j = 0; j < 12; j++) for (let i = -1; i < 6; i++) { const h = 512 / 12, x = i * 102.4 + (j % 2) * 51.2, y = j * h, t = r(); const col = t < .16 ? '#d9cfd8' : t < .3 ? '#fff' : t < .6 ? '#f2e9ea' : '#e7dce0'; for (const o of [0]) { c.fillStyle = col; c.beginPath(); c.roundRect(x + o + 4, y + 4, 94, h - 8, 6); c.fill(); m.fillStyle = '#fff'; m.beginPath(); m.roundRect(x + o + 4, y + 4, 94, h - 8, 6); m.fill(); } } });
tile('shingle', 1.8, (c, m, r) => { c.fillStyle = '#a294b4'; c.fillRect(0, 0, 512, 512); for (let j = 8; j >= -1; j--) for (let i = -1; i < 9; i++) { const x = i * 64 + (j & 1) * 32, y = j * 64; const t = ['#fff', '#eee6ec', '#f7f2f4', '#e3d9e3'][((i & 7) * 5 + j * 3 + 40) % 4]; c.fillStyle = '#8b7da0'; c.beginPath(); c.roundRect(x + 1, y, 62, 84, [0, 0, 31, 31]); c.fill(); c.fillStyle = t; c.beginPath(); c.roundRect(x + 2.5, y - 4, 59, 82, [0, 0, 29, 29]); c.fill(); } });
tile('stucco', 2.4, (c, m, r) => { strokes(c, r, 46, S_, 40, 70, .7, .055); strokes(c, r, 90, '#fff', 14, 40, .5, .5); for (let i = 0; i < 260; i++) { c.fillStyle = S_; c.globalAlpha = .1; c.beginPath(); c.arc(r() * 512, r() * 512, 1 + r() * 2.4, 0, TAU); c.fill(); } c.globalAlpha = 1; });
tile('stone', 1.8, (c, m, r) => { c.fillStyle = '#9c90ad'; c.fillRect(0, 0, 512, 512); for (let j = 0; j < 5; j++) { const h = 102.4, cut = [0, .28 + r() * .1, .62 + r() * .1, 1], off = r() * 400; for (let i = 0; i < 3; i++) for (const o of [-512, 0]) { const x = cut[i] * 512 + off + o, w = (cut[i + 1] - cut[i]) * 512; c.fillStyle = ['#fff', '#efe9ee', '#f7f3f3', '#e4dce4'][(i * 2 + j) % 4]; c.beginPath(); c.roundRect(x + 3, j * h + 3, w - 6, h - 6, 14); c.fill(); } } });
tile('stripe', 1, (c, m) => { m.fillStyle = '#000'; m.fillRect(0, 0, 512, 512); c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 2; i++) { c.fillStyle = m.fillStyle = '#fff'; c.fillRect(i * 256, 0, 128, 512); m.fillRect(i * 256, 0, 128, 512); } });
tile('metal', 1, (c, m, r) => { strokes(c, r, 40, S_, 6, 160, 0, .07); });
tile('slats', .8, (c, m, r) => { for (let i = 0; i < 8; i++) { c.fillStyle = ['#fff', '#f0eae6', '#e8dfda'][i % 3]; c.fillRect(i * 64, 0, 64, 512); c.fillStyle = '#5d4a68'; c.globalAlpha = .75; c.fillRect(i * 64, 0, 9, 512); c.globalAlpha = 1; } strokes(c, r, 46, '#6d5a72', 2, 120, PI / 2, .16); });
tile('pave', 4, (c, m, r) => { c.fillStyle = '#ddd2d6'; c.fillRect(0, 0, 512, 512); const w = [0, 128, 256, 384, 512]; for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) { const x = i * 128 + (j % 2) * 64; c.fillStyle = ['#fff', '#faf6f3', '#fdfaf6', '#f5f0ee', '#fbf7f4'][floor(r() * 5)]; if (i === -1 || i === 3) c.fillStyle = ['#fff', '#f3eeec'][j % 2]; c.beginPath(); c.roundRect(x + 1.6, j * 128 + 1.6, 124.8, 124.8, 7); c.fill(); } strokes(c, r, 26, S_, 18, 60, .4, .035); });
tile('grass', 5, (c, m, r) => { strokes(c, r, 60, '#b8d4a0', 60, 80, .3, .35); for (let i = 0; i < 90; i++) { const x = r() * 480 + 16, y = r() * 480 + 20; c.strokeStyle = r() < .5 ? '#fff' : '#9fbf8a'; c.globalAlpha = .55; c.lineWidth = 2.6; c.lineCap = 'round'; for (const d of [-4, 0, 4]) { c.beginPath(); c.moveTo(x + d * .5, y); c.lineTo(x + d, y - 9 - (d ? 0 : 4)); c.stroke(); } } c.globalAlpha = 1; });
tile('leaf', 1.9, (c, m, r) => { c.fillStyle = '#eef4e2'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 380; i++) { const x = r() * 512, y = r() * 512, a = r() * TAU, s = 12 + r() * 12; c.fillStyle = ['#fff', '#fbfdf0', '#dfead2', '#d3e2cc'][floor(r() * 4)]; for (const ox of [0, 512, -512]) for (const oy of [0, 512, -512]) { if (x + ox < -30 || x + ox > 542 || y + oy < -30 || y + oy > 542) continue; c.beginPath(); c.ellipse(x + ox, y + oy, s, s * .55, a, 0, TAU); c.fill(); } } });
tile('bark', .9, (c, m, r) => { strokes(c, r, 60, '#6d5a72', 7, 110, PI / 2, .3); strokes(c, r, 30, '#fff', 6, 90, PI / 2, .5); });
tile('check', 1.2, (c, m) => { m.fillStyle = '#000'; m.fillRect(0, 0, 512, 512); c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 512, 512); c.fillStyle = m.fillStyle = '#fff'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { c.fillRect(i * 128, j * 128, 128, 128); m.fillRect(i * 128, j * 128, 128, 128); } });
tile('bloom', 1, (c, m, r) => { m.fillStyle = '#000'; m.fillRect(0, 0, 512, 512); c.fillStyle = '#4f9a4e'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 260; i++) { c.fillStyle = ['#66b257', '#3f8748', '#7cc163'][floor(r() * 3)]; c.beginPath(); c.ellipse(r() * 512, r() * 512, 22, 10, r() * TAU, 0, TAU); c.fill(); } for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 512, s = 11 + r() * 7, col = floor(r() * 3); for (const ox of [0, 512, -512]) for (const oy of [0, 512, -512]) { if (x + ox < -30 || x + ox > 542 || y + oy < -30 || y + oy > 542) continue; for (const [k, f] of [[c, ['#fff', '#fff6d8', '#fff'][col]], [m, ['#fff', '#000', '#fff'][col]]]) { k.fillStyle = f; for (let p = 0; p < 5; p++) { k.beginPath(); k.arc(x + ox + cos(p * TAU / 5) * s, y + oy + sin(p * TAU / 5) * s, s * .72, 0, TAU); k.fill(); } } c.fillStyle = '#ffc93d'; c.beginPath(); c.arc(x + ox, y + oy, s * .5, 0, TAU); c.fill(); m.fillStyle = '#000'; m.beginPath(); m.arc(x + ox, y + oy, s * .5, 0, TAU); m.fill(); } } });
tile('waffle', .22, (c) => { c.strokeStyle = '#a8703a'; c.lineWidth = 34; c.globalAlpha = .55; for (const q of [-512, 0, 512]) for (const s of [1, -1]) { c.beginPath(); c.moveTo(256 + q - 512, s > 0 ? -256 : 768); c.lineTo(256 + q + 512, s > 0 ? 768 : -256); c.stroke(); } c.globalAlpha = 1; });
tile('soil', 1, (c, m, r) => { strokes(c, r, 90, '#5a4360', 16, 14, 0, .3); });
tile('glow', 1, () => {});
const glassy = (c) => { c.globalAlpha = .2; c.fillStyle = '#fff'; for (const [x, w] of [[90, 90], [215, 34], [390, 60]]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w, 0); c.lineTo(x + w - 190, 512); c.lineTo(x - 190, 512); c.fill(); } c.globalAlpha = 1; };
const own = (m) => { m.fillStyle = '#000'; m.fillRect(0, 0, 512, 512); };
tile('glass', 0, (c, m) => { own(m); const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#a8dcec'); g.addColorStop(.55, '#6fb4d2'); g.addColorStop(1, '#4d87b4'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); glassy(c); });
// shop windows: a warm room, shelves, and things to buy
const room = (c, wall, floorC) => { const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, wall); g.addColorStop(1, mixc(wall, '#fff1c9', .45)); c.fillStyle = g; c.fillRect(0, 0, 512, 512); c.fillStyle = floorC; c.fillRect(0, 440, 512, 72); }, shelf = (c, y, col = '#8a5a3c') => { c.fillStyle = col; c.fillRect(0, y, 512, 16); c.fillStyle = '#0002'; c.fillRect(0, y + 16, 512, 10); };
const disc = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }, rr = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const BRIGHT = ['#e8503a', '#ffb63d', '#3f9c95', '#e06a9a', '#5a9e5c', '#4d7fc0', '#8a62b8'];
const show_ = { candy(c, r) { room(c, '#b8628c', '#8a4a6c'); shelf(c, 190, '#fff'); shelf(c, 350, '#fff'); for (let i = 0; i < 6; i++) { const x = 22 + i * 82; rr(c, x, 88, 62, 102, 12, '#e8f6fb'); for (let k = 0; k < 16; k++) disc(c, x + 10 + (k % 4) * 14, 178 - floor(k / 4) * 14, 8, BRIGHT[(i + (k % 3 ? 0 : 2)) % 7]); rr(c, x + 6, 74, 50, 18, 6, '#e8503a'); } for (let i = 0; i < 5; i++) { const x = 58 + i * 100; c.fillStyle = '#fff'; c.fillRect(x - 4, 270, 8, 80); disc(c, x, 256, 34, BRIGHT[(i * 2) % 7]); c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath(); for (let t = 0; t < 14; t += .4) c.lineTo(x + cos(t) * t * 2.1, 256 + sin(t) * t * 2.1); c.stroke(); } },
  souvenir(c) { room(c, '#3d7f8f', '#6b4a3a'); shelf(c, 210); shelf(c, 372); for (let i = 0; i < 5; i++) { const x = 52 + i * 102; disc(c, x, 160, 38, '#d8f1f8'); c.fillStyle = '#fff'; c.fillRect(x - 30, 176, 60, 14); c.fillStyle = '#4f9a55'; c.beginPath(); c.moveTo(x, 132); c.lineTo(x + 18, 176); c.lineTo(x - 18, 176); c.fill(); rr(c, x - 34, 190, 68, 20, 5, '#8a5a3c'); } for (let i = 0; i < 4; i++) { const x = 62 + i * 128; c.fillStyle = BRIGHT[i + 1]; c.beginPath(); c.ellipse(x, 356, 54, 14, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(x, 344, 32, 36, 0, PI, TAU); c.fill(); c.fillStyle = '#fff'; c.fillRect(x - 32, 334, 64, 10); } },
  toy(c) { room(c, '#4f6fb8', '#8a5a3c'); shelf(c, 200, '#ffce4a'); shelf(c, 366, '#ffce4a'); for (let i = 0; i < 4; i++) { const x = 64 + i * 128, f = ['#b07a4a', '#e0c097', '#8a5d3f', '#d08a5a'][i]; disc(c, x - 26, 112, 15, f); disc(c, x + 26, 112, 15, f); disc(c, x, 138, 36, f); disc(c, x, 184, 34, f); disc(c, x, 150, 15, '#fff0d8'); disc(c, x - 12, 130, 4.5, '#222'); disc(c, x + 12, 130, 4.5, '#222'); disc(c, x, 144, 5, '#222'); } for (let i = 0; i < 6; i++) { rr(c, 18 + i * 82, 296, 70, 70, 8, BRIGHT[i]); rr(c, 32 + i * 82, 310, 42, 42, 5, '#fffaf0'); disc(c, 53 + i * 82, 331, 12, BRIGHT[(i + 3) % 7]); } },
  clothing(c) { room(c, '#e9dccb', '#b08a68'); c.fillStyle = '#6b5a72'; c.fillRect(0, 74, 512, 10); for (let i = 0; i < 5; i++) { const x = 52 + i * 102, f = BRIGHT[(i * 2 + 1) % 7]; c.strokeStyle = '#6b5a72'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, 80); c.lineTo(x, 104); c.stroke(); c.fillStyle = f; c.beginPath(); c.moveTo(x - 20, 104); c.lineTo(x + 20, 104); c.lineTo(x + 50, 134); c.lineTo(x + 36, 156); c.lineTo(x + 28, 148); c.lineTo(x + 30, 250); c.lineTo(x - 30, 250); c.lineTo(x - 28, 148); c.lineTo(x - 36, 156); c.lineTo(x - 50, 134); c.fill(); c.fillStyle = '#fff8'; c.fillRect(x - 30, 180, 60, 16); } shelf(c, 384, '#b08a68'); for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) rr(c, 24 + i * 124, 356 - k * 26, 92, 25, 7, BRIGHT[(i + k * 2) % 7]); },
  drinks(c) { room(c, '#5bb7a4', '#c9a36b'); shelf(c, 196, '#fff'); shelf(c, 366, '#fff'); for (let i = 0; i < 6; i++) { const x = 44 + i * 85, f = ['#ff8a4a', '#ffd04a', '#e8506a', '#8ecb5a', '#6fb4e0', '#b07ad0'][i]; for (const [y, s] of [[196, 1], [366, 1.15]]) { c.fillStyle = '#eafaff'; c.beginPath(); c.moveTo(x - 24 * s, y - 92 * s); c.lineTo(x + 24 * s, y - 92 * s); c.lineTo(x + 18 * s, y); c.lineTo(x - 18 * s, y); c.fill(); c.fillStyle = f; c.beginPath(); c.moveTo(x - 22 * s, y - 74 * s); c.lineTo(x + 22 * s, y - 74 * s); c.lineTo(x + 17 * s, y - 3); c.lineTo(x - 17 * s, y - 3); c.fill(); c.strokeStyle = '#e8503a'; c.lineWidth = 6; c.beginPath(); c.moveTo(x + 2, y - 60 * s); c.lineTo(x + 12 * s, y - 118 * s); c.stroke(); } } },
  diner(c) { room(c, '#d8694c', '#4a3a52'); for (let i = 0; i < 3; i++) { const x = 90 + i * 170; c.fillStyle = '#4a3a52'; c.fillRect(x - 3, 0, 6, 90); c.fillStyle = '#ffe08a'; c.beginPath(); c.moveTo(x - 46, 128); c.lineTo(x + 46, 128); c.lineTo(x + 18, 84); c.lineTo(x - 18, 84); c.fill(); c.globalAlpha = .28; c.fillStyle = '#fff1b0'; c.beginPath(); c.moveTo(x - 46, 128); c.lineTo(x + 46, 128); c.lineTo(x + 100, 440); c.lineTo(x - 100, 440); c.fill(); c.globalAlpha = 1; } for (let i = 0; i < 3; i++) { const x = 90 + i * 170; rr(c, x - 78, 300, 34, 140, 14, '#3f9c95'); rr(c, x + 44, 300, 34, 140, 14, '#3f9c95'); rr(c, x - 40, 350, 80, 14, 6, '#fff6e6'); c.fillStyle = '#6b5a72'; c.fillRect(x - 5, 364, 10, 76); disc(c, x - 14, 342, 9, '#e8503a'); rr(c, x + 6, 326, 14, 24, 4, '#fff'); } } };
for (const k in show_) tile(`show-${k}`, 0, (c, m, r) => { own(m); show_[k](c, r); glassy(c); });
tile('menu', 0, (c, m, r) => { own(m); c.fillStyle = '#35494a'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#f6efe0'; c.lineWidth = 9; c.lineCap = 'round'; c.strokeRect(26, 26, 460, 460); for (let i = 0; i < 5; i++) { const y = 210 + i * 54; disc(c, 82, y, 15, BRIGHT[i]); c.beginPath(); for (let x = 120; x < 120 + 190 - i % 2 * 50; x += 14) c.lineTo(x, y + sin(x * .9) * 5); c.stroke(); disc(c, 420, y, 7, '#ffd04a'); disc(c, 444, y, 7, '#ffd04a'); } c.strokeStyle = '#ffd04a'; c.lineWidth = 12; c.beginPath(); c.arc(256, 116, 46, PI, TAU); c.moveTo(196, 120); c.lineTo(316, 120); c.stroke(); });
tile('map', 0, (c, m) => { own(m); c.fillStyle = '#bfe0a0'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#f3e3c0'; c.lineWidth = 34; c.lineJoin = 'round'; c.beginPath(); c.moveTo(60, 512); c.bezierCurveTo(60, 300, 240, 380, 250, 230); c.bezierCurveTo(260, 90, 420, 200, 460, 0); c.moveTo(250, 240); c.bezierCurveTo(330, 330, 420, 300, 512, 340); c.stroke(); c.fillStyle = '#7cc4e0'; c.beginPath(); c.ellipse(130, 150, 80, 54, .3, 0, TAU); c.fill(); for (const [x, y, k] of [[380, 420, 0], [150, 330, 1], [330, 120, 2], [430, 230, 4], [230, 440, 5], [60, 60, 6]]) { c.fillStyle = BRIGHT[k]; c.beginPath(); c.moveTo(x, y + 34); c.arc(x, y, 24, .8, PI - .8, true); c.fill(); disc(c, x, y - 2, 10, '#fff'); } });
const TX = { value: null };
const paintTiles = () => { const n = TILES.length, data = new Uint8Array(PX * PX * 4 * n), mk = () => { const k = document.createElement('canvas'); k.width = k.height = PX; const x = k.getContext('2d', { willReadFrequently: true }); x.scale(PX / 512, PX / 512); return x; }, c = mk(), m = mk(); TILES.forEach((paint, i) => { for (const k of [c, m]) { k.globalAlpha = 1; k.fillStyle = '#fff'; k.fillRect(0, 0, 512, 512); } c.save(); m.save(); paint(c, m, rng(i * 77 + 5)); c.restore(); m.restore(); const a = c.getImageData(0, 0, PX, PX).data, b = m.getImageData(0, 0, PX, PX).data, o = i * PX * PX * 4, row = PX * 4; for (let y = 0; y < PX; y++) for (let x = 0; x < row; x += 4) { const s = (PX - 1 - y) * row + x, d = o + y * row + x; data[d] = a[s]; data[d + 1] = a[s + 1]; data[d + 2] = a[s + 2]; data[d + 3] = b[s]; } });
  const t = new THREE.DataArrayTexture(data, PX, PX, n); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; TX.value = t; };

/* ---------- One material for everything ---------- */
const placeMat = (far, land) => { const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampTex, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uTiles = TX; s.uniforms.uSee = uSee;
  s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec2 auv; attribute float layer; varying vec2 vT; varying float vLay;\nvoid main() { vT = auv; vLay = layer;').replace('#include <color_vertex>', `vColor.xyz = color;
#ifdef USE_INSTANCING_COLOR
 if (min(color.r, min(color.g, color.b)) > .97) vColor.xyz = instanceColor.xyz;
#endif`);
  s.fragmentShader = s.fragmentShader.replace('void main() {', `precision highp sampler2DArray; uniform sampler2DArray uTiles; uniform vec4 uSee; varying vec2 vT; varying float vLay;
void main() {${far ? '' : `
  if (uSee.w > .5) { float D = vViewPosition.z, H = uSee.z, k = D / H; vec2 o = (vViewPosition.xy - uSee.xy * k) / vec2(.5, 1.12) / mix(.55, 1., clamp(k, 0., 1.)); float gone = max((1. - smoothstep(.7, 1.15, length(o))) * smoothstep(.45, .95, H - D) * .86, 1. - smoothstep(.8, 1.7, D)); ivec2 q = ivec2(gl_FragCoord.xy) & 3; int b = ((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + ((q.y >> 1) & 1); if (gone > (float(b) + .5) / 16.) discard; }`}`)
    .replace('#include <color_fragment>', 'vec4 tl = texture(uTiles, vec3(vT, floor(vLay + .1))); diffuseColor.rgb = tl.rgb * mix(vec3(1.), vColor.xyz, tl.a);')
    .replace('#include <opaque_fragment>', `float rim = step(.12, fract(vLay + .1) - .05) * smoothstep(.70, .74, 1. - abs(dot(normal, normalize(vViewPosition)))) * smoothstep(.0, .25, normal.y + .25 * normal.x); outgoingLight += diffuseColor.rgb * rim * .3;
      if (floor(vLay + .1) == ${TILE.glow}.) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>`);
  if (land) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, .7 * smoothstep(24., 80., vFogDepth));'); if (far) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, .16 + .84 * smoothstep(30., 200., vFogDepth));');
}; m.customProgramCacheKey = () => (far ? 'placeFar' : land ? 'placeLand' : 'place'); return m; };

/* ---------- Shapes ---------- */
/* flat shadows on the ground, drawn once however many things overlap */
const shadeMat = (col, op, y) => { const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }); m.stencilWrite = true; m.stencilFunc = THREE.EqualStencilFunc; m.stencilRef = 0; m.stencilZPass = THREE.IncrementStencilOp; m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `vec4 wp = vec4(transformed, 1.);
#ifdef USE_INSTANCING
 wp = instanceMatrix * wp;
#endif
 wp = modelMatrix * wp; float up = max(wp.y - ${y.toFixed(3)}, 0.); wp.xyz = vec3(wp.x - up * .5556, ${y.toFixed(3)}, wp.z - up * .8333); vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`); }; m.customProgramCacheKey = () => 'flat' + y; return m; };
let LEAN = false; // true while building the simpler, distant version of something
class Make {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.L = []; this.I = []; this.M = new THREE.Matrix4(); this.Q = new THREE.Matrix3(); }
  // draw inside a moved and turned frame
  at(x, y, z, fn, ry = 0, rx = 0, rz = 0, s = 1) { const M = this.M, Q = this.Q; const S = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s); this.M = M.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), S)); this.Q = new THREE.Matrix3().getNormalMatrix(this.M); fn(this); this.M = M; this.Q = Q; return this; }
  put(pos, nor, uv, idx, o) { const base = this.P.length / 3, v = new THREE.Vector3(), l = (TILE[o.t || 'plain'] ?? 0) + (o.rim ? .25 : 0), c = typeof o.c === 'function' ? null : C3(o.c || '#ffffff'), flip = this.M.determinant() < 0; for (let i = 0; i < pos.length; i++) { const p = pos[i], k = c || C3(o.c(p)), sh = o.sh ? o.sh(p) : 1; v.set(p[0], p[1], p[2]).applyMatrix4(this.M); this.P.push(v.x, v.y, v.z); v.set(...nor[i]).applyMatrix3(this.Q).normalize(); this.N.push(v.x, v.y, v.z); this.U.push(uv[i][0], uv[i][1]); this.C.push(k[0] * sh, k[1] * sh, k[2] * (.35 + .65 * sh)); this.L.push(l); } for (let i = 0; i < idx.length; i += 3) flip ? this.I.push(base + idx[i], base + idx[i + 2], base + idx[i + 1]) : this.I.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]); return this; }
  // a box with soft edges, standing on y = 0
  box(w, h, d, o = {}) { const r = LEAN && !(o.r > .25) ? 0 : min(o.r ?? .03, w * .49, h * .49, d * .49), k = tileM[TILE[o.t || 'plain']] || 0, S = [w, h, d], pos = [], nor = [], uv = [], idx = [], tp = o.taper ?? 1, g = (s) => (!r ? [-s / 2, s / 2] : LEAN ? [-s / 2, -s / 2 + r, s / 2 - r, s / 2] : o.fine ? [-s / 2, -s / 2 + r * .32, -s / 2 + r, s / 2 - r, s / 2 - r * .32, s / 2] : [-s / 2, -s / 2 + r, s / 2 - r, s / 2]);
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) { if (o.skip && o.skip.includes('xyz'[a] + (s > 0 ? '+' : '-'))) continue; const b = (a + 1) % 3, c = (a + 2) % 3, B = g(S[b]), K = g(S[c]), base = pos.length; for (const y of K) for (const x of B) { const p = [0, 0, 0]; p[a] = s * S[a] / 2; p[b] = x; p[c] = y; const q = p.map((t, i) => clamp(t, -S[i] / 2 + r, S[i] / 2 - r)), n = r ? norm([p[0] - q[0], p[1] - q[1], p[2] - q[2]]) : [a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0], f = [q[0] + n[0] * r, q[1] + n[1] * r + h / 2, q[2] + n[2] * r]; if (tp !== 1) { const t = lerp(1, tp, f[1] / h); f[0] *= t; f[2] *= t; } pos.push(f); nor.push(n); let u, v; if (a === 0) { u = -s * p[2]; v = p[1] + h / 2; } else if (a === 1) { u = p[0]; v = -p[2]; } else { u = s * p[0]; v = p[1] + h / 2; } if (!k) { u = u / (a === 0 ? d : w) + .5; v = a === 1 ? v / d + .5 : v / h; } else { u /= k; v /= k; } uv.push(o.turn ? [v, u] : [u, v]); } const m = B.length; for (let j = 0; j < K.length - 1; j++) for (let i = 0; i < m - 1; i++) { const e = base + j * m + i; s > 0 ? idx.push(e, e + 1, e + m + 1, e, e + m + 1, e + m) : idx.push(e, e + m + 1, e + 1, e, e + m, e + m + 1); } }
    return this.put(pos, nor, uv, idx, o); }
  // a profile spun around the y axis: [[radius, height], ...]
  spin(pr, o = {}) { const seg = LEAN ? max(4, Math.round((o.seg || 14) * (o.wave ? .75 : .55))) : o.seg || 14, k = tileM[TILE[o.t || 'plain']] || 1, pos = [], nor = [], uv = [], idx = [], arc = o.arc ?? TAU, from = o.from || 0, R = max(...pr.map((p) => p[0])), rep = max(1, Math.round(arc * R / k)); const rows_ = []; let len = 0; const T = pr.slice(1).map((p, i) => { const dx = p[0] - pr[i][0], dy = p[1] - pr[i][1], l = hypot(dx, dy) || 1; return [dy / l, -dx / l, l]; }); pr.forEach((p, i) => { if (i) len += T[i - 1][2]; const a = T[i - 1], b = T[i]; if (a && b && a[0] * b[0] + a[1] * b[1] < (o.crease ?? .6)) { rows_.push([p, a, len], null, [p, b, len]); } else { const n = a && b ? [a[0] + b[0], a[1] + b[1]] : a || b, l = hypot(...n) || 1; rows_.push([p, [n[0] / l, n[1] / l], len]); } }); let prev = -1; for (const q of rows_) { if (!q) { prev = -1; continue; } const at = pos.length; for (let i = 0; i <= seg; i++) { const a = from + arc * i / seg, w = o.wave ? o.wave(a, q[0][1]) : 1; pos.push([sin(a) * q[0][0] * w, q[0][1], cos(a) * q[0][0] * w]); nor.push([sin(a) * q[1][0], q[1][1], cos(a) * q[1][0]]); uv.push([i / seg * (o.rep || rep), q[2] / k]); } if (prev >= 0) for (let i = 0; i < seg; i++) { const e = prev + i, f = at + i; idx.push(e, e + 1, f + 1, e, f + 1, f); } prev = at; } return this.put(pos, nor, uv, idx, { rim: true, ...o }); }
  cyl(r, h, o = {}) { const b = min(o.b ?? .015, r * .5, h * .4), q = o.r2 ?? r; return this.spin([[0, 0], [r - b, 0], [r, b], [q, h - b], [q - b, h], [0, h]], o); }
  ball(r, o = {}) { const n = o.n || 8, p = []; for (let i = 0; i <= n; i++) { const a = -PI / 2 + PI * i / n; p.push([cos(a) * r, sin(a) * r * (o.sy || 1)]); } p[0][0] = p[n][0] = 0; return this.spin(p, { crease: -1, ...o }); }
  // a rope, rail or stem along points
  tube(pts, r, o = {}) { if (LEAN && !o.keep && typeof r === 'number' && r < .021) return this; const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? .5), n0 = o.n || max(4, (pts.length - 1) * 4), n = LEAN && n0 > 2 ? max(2, Math.round(n0 * .5)) : n0, seg = LEAN ? (typeof r === 'number' && r < .1 ? 3 : 5) : o.seg || 7, k = tileM[TILE[o.t || 'plain']] || 1, pos = [], nor = [], uv = [], idx = [], P = cv.getPoints(n); let up = new THREE.Vector3(0, 1, 0), len = 0; const T = P.map((p, i) => P[min(n, i + 1)].clone().sub(P[max(0, i - 1)]).normalize()); if (abs(T[0].y) > .9) up.set(1, 0, 0); P.forEach((p, i) => { if (i) len += p.distanceTo(P[i - 1]); const side = up.clone().cross(T[i]).normalize(); up = T[i].clone().cross(side).normalize(); const R = typeof r === 'function' ? r(i / n) : r; for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, d = side.clone().multiplyScalar(cos(a)).addScaledVector(up, sin(a)); pos.push([p.x + d.x * R, p.y + d.y * R, p.z + d.z * R]); nor.push([d.x, d.y, d.z]); uv.push([len / k, j / seg]); } }); for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const e = i * (seg + 1) + j; idx.push(e, e + 1, e + seg + 2, e, e + seg + 2, e + seg + 1); } return this.put(pos, nor, uv, idx, { rim: true, ...o }); }
  // cloth or curved surface from f(u, v)
  sheet(f, nu, nv, o = {}) { if (LEAN) { nu = max(1, Math.round(nu * .5)); nv = max(1, Math.round(nv * .5)); } const pos = [], nor = [], uv = [], idx = [], e = 1e-3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), a = f(min(1, u + e), v), b = f(max(0, u - e), v), c = f(u, min(1, v + e)), d = f(u, max(0, v - e)); pos.push(p); nor.push(norm(cross([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]]))); uv.push(o.uv ? o.uv(u, v) : [u * (o.ru || 1), v * (o.rv || 1)]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); } return this.put(pos, nor, uv, idx, o); }
  // a flat outline given thickness, facing +z
  cut(sh, depth, o = {}) { const s = sh instanceof THREE.Shape ? sh : new THREE.Shape(sh.map((p) => new THREE.Vector2(...p))), b = LEAN ? 0 : o.b ?? .03, g = new THREE.ExtrudeGeometry(s, { depth: max(.001, depth - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: o.bs || 2, curveSegments: LEAN ? 3 : o.cs || 10 }), p = g.attributes.position, n = g.attributes.normal, k = tileM[TILE[o.t || 'plain']] || 1, pos = [], nor = [], uv = [], idx = []; for (let i = 0; i < p.count; i++) { pos.push([p.getX(i), p.getY(i), p.getZ(i) - depth / 2 + b]); nor.push([n.getX(i), n.getY(i), n.getZ(i)]); uv.push([p.getX(i) / k, p.getY(i) / k]); idx.push(i); } g.dispose(); return this.put(pos, nor, uv, idx, o); }
  // leaves, clouds, hills: a lumpy ball
  puff(rx, ry, rz, o = {}) { const big = rx > .8, nu = LEAN ? max(5, Math.round((o.nu || 16) * (big ? .62 : .5))) : o.nu || 16, nv = LEAN ? max(3, Math.round((o.nv || 10) * (big ? .62 : .5))) : o.nv || 10, sd = o.seed || 0, am = o.lump ?? .13, pos = [], nor = [], uv = [], idx = [], f = (u, v) => { const a = u * TAU, b = -PI / 2 + v * PI, d = [cos(b) * sin(a), sin(b), cos(b) * cos(a)], q = 1 + am * (sin(d[0] * 5 + sd) * sin(d[1] * 4.3 + sd * 2) + sin(d[2] * 5.2 + sd * 3) * .8 + .6 * sin(d[0] * 9 + d[1] * 8 + sd)); return [d[0] * rx * q, d[1] * ry * q, d[2] * rz * q]; }; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), e = .012, a = f(u + e, v), b = f(u - e, v), c = f(u, min(1, v + e)), d = f(u, max(0, v - e)); let n = norm(cross([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]])); if (j === 0) n = [0, -1, 0]; if (j === nv) n = [0, 1, 0]; pos.push(p); nor.push(n); const k = tileM[TILE[o.t || 'plain']] || 1; uv.push([u * max(1, Math.round(TAU * rx / k)), v * PI * ry / k]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); } return this.put(pos, nor, uv, idx, { rim: true, ...o }); }
  add(g, x, z, ry = 0) { const c = cos(ry), s = sin(ry), b = this.P.length / 3; for (let i = 0; i < g.P.length; i += 3) { this.P.push(g.P[i] * c + g.P[i + 2] * s + x, g.P[i + 1], -g.P[i] * s + g.P[i + 2] * c + z); this.N.push(g.N[i] * c + g.N[i + 2] * s, g.N[i + 1], -g.N[i] * s + g.N[i + 2] * c); } for (const k of ['U', 'C', 'L']) for (let i = 0; i < g[k].length; i++) this[k].push(g[k][i]); for (let i = 0; i < g.I.length; i++) this.I.push(g.I[i] + b); return this; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('auv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('layer', new THREE.Float32BufferAttribute(this.L, 1)); g.setIndex(this.I); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const low = (h = .5, k = .82) => (p) => lerp(k, 1, smoothstep(0, h, p[1])); // a little darker toward the ground

/* ---------- On the path. Everything faces +z and stands on y = 0. ---------- */
const IRON = '#33475a', WOODS = ['#c98a54', '#b8764a', '#d9a066'], BRASS = '#e2b04a';
const starS = (n, a, b, o = 0) => Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? b : a, t = i / n * PI + PI / 2 + o; return [cos(t) * r, sin(t) * r]; });
const scallop = (m, w, drop, y, z, o) => { if (LEAN) { const k = o.cols; m.at(0, y, z, () => { const n = max(1, Math.round(w / .5)); for (let i = 0; i < n; i++) m.sheet((u, v) => [-w / 2 + w * (i + u) / n, -v * drop * .8, 0], 1, 1, { c: k[(i * max(1, Math.round(k.length / n))) % k.length] }); }); return; } const n = max(2, Math.round(w / .24)), s = w / n; for (let i = 0; i < n; i++) { const c = o.cols[i % o.cols.length], sh = new THREE.Shape(); sh.moveTo(-s / 2, 0); sh.lineTo(-s / 2, -drop * .45); sh.quadraticCurveTo(-s / 2, -drop, 0, -drop); sh.quadraticCurveTo(s / 2, -drop, s / 2, -drop * .45); sh.lineTo(s / 2, 0); m.at(-w / 2 + s * (i + .5), y, z, () => m.cut(sh, .03, { c, b: 0, cs: 5 })); } };
// a cloth awning that sags a little, with a scalloped edge
const awning = (m, w, y, z, out, fall, cols, o = {}) => { const n = max(4, Math.round(w / .5) * 2), st = w / n; for (let i = 0; i < n; i++) { const x0 = -w / 2 + st * i, c = cols[i % cols.length]; m.sheet((u, v) => [x0 + u * st, y - fall * v - sin(v * PI) * .06 + sin(u * PI) * .015, z + out * v], 1, 5, { c: (p) => (p[1] > y - fall * .3 ? c : c) }); } m.at(0, 0, 0, () => scallop(m, w, .2, y - fall + .01, z + out, { cols })); m.tube([[-w / 2, y - fall, z + out], [w / 2, y - fall, z + out]], .022, { c: '#fffaf0', n: 1, seg: 6 }); for (const s of [-1, 1]) m.sheet((u, v) => [s * w / 2, lerp(y - (fall + .06 * sin(u * PI)) * u, y - fall - .02, v * u), z + out * u], 5, 1, { c: dark(cols[0], .12) }); };
const BENCH_COL = ['#3f9c95', '#e07b4a', '#4d7fc0', '#5a9e5c'];
const FIX = {
  bench: { name: 'Bench', r: [1.75, .5], make(m, r) { const w = pick(r, WOODS), iron = pick(r, ['#33475a', '#2f6b68', '#5a3f52']); for (const s of [-1, 0, 1]) { const x = s * .74; m.tube([[x, 0, .27], [x, .05, .25], [x, .24, .21], [x, .4, .24], [x, .43, .1], [x, .41, -.12], [x, .5, -.2], [x, .86, -.31]], .032, { c: iron, seg: 6, n: 20 }); m.tube([[x, .39, -.1], [x, .22, -.17], [x, .05, -.28], [x, 0, -.31]], .032, { c: iron, seg: 6, n: 8 }); m.tube([[x, .06, .24], [x, .12, .12], [x, .19, 0], [x, .12, -.12], [x, .06, -.25]], .02, { c: iron, seg: 5, n: 10 }); if (s) { m.tube([[x, .4, .23], [x, .56, .25], [x, .66, .2], [x, .66, .02], [x, .63, -.24]], .03, { c: iron, seg: 6, n: 14 }); m.at(x, .62, .22, () => m.ball(.045, { c: iron, n: 5, seg: 8 })); } } for (let i = 0; i < 4; i++) m.at(0, .435 + (i === 0 ? -.012 : 0), .2 - i * .115, () => m.box(1.78, .045, .1, { c: mixc(w, '#8a5a3c', (i % 2) * .16), t: 'planks', r: .016 })); for (let i = 0; i < 3; i++) m.at(0, .56 + i * .125, -.205 - i * .044, () => m.box(1.78, .1, .042, { c: mixc(w, '#8a5a3c', (i % 2 ? 0 : .14)), t: 'planks', r: .016 }), 0, -.29); } },
  lamp: { name: 'Lamppost', r: [.2, .2], tall: 3.9, make(m, r) { const c = pick(r, ['#2f5d62', '#33475a', '#5b3f58']), fl = pick(r, ['#e8506a', '#ffb63d', '#b07ad0', '#ff8a6a']); m.spin([[0, 0], [.2, 0], [.21, .05], [.19, .1], [.13, .16], [.12, .4], [.145, .44], [.145, .5], [.085, .58], [.06, .75], [.052, 2.7], [.085, 2.74], [.085, 2.8], [.05, 2.86], [.05, 3.1], [.11, 3.16], [.13, 3.2], [0, 3.2]], { c, seg: 12 }); m.at(0, 3.2, 0, () => { m.spin([[.1, 0], [.15, .06], [.205, .3], [.2, .34], [0, .34]], { c: '#fff0bd', t: 'glow', seg: 12 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.tube([[sin(a) * .115, .01, cos(a) * .115], [sin(a) * .215, .34, cos(a) * .215]], .011, { c, n: 1, seg: 4 }); } m.spin([[.24, .33], [.245, .36], [.14, .47], [.06, .53], [.035, .56], [.05, .6], [.03, .65], [0, .67]], { c, seg: 12 }); }); for (const s of [-1, 1]) { m.tube([[0, 2.62, 0], [s * .2, 2.72, 0], [s * .42, 2.7, 0], [s * .47, 2.6, 0]], .02, { c, seg: 5, n: 10 }); m.at(s * .46, 2.17, 0, () => { m.spin([[0, 0], [.12, .02], [.2, .12], [.22, .2], [.2, .21], [0, .19]], { c: '#8a5d3f', t: 'slats', seg: 10 }); m.at(0, .25, 0, () => m.puff(.29, .17, .29, { c: fl, t: 'bloom', nu: 12, nv: 8, seed: s + 2, lump: .06 })); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.tube([[sin(a) * .2, .2, cos(a) * .2], [0, .44, 0]], .008, { c, n: 1, seg: 4 }); } }); } } },
  bin: { name: 'Trash can', r: [.27, .27], make(m, r) { const c = pick(r, ['#3f9c95', '#5a9e5c', '#d8694c', '#4d7fc0']), cc = dark(c, .3); m.spin([[0, 0], [.22, 0], [.235, .04], [.235, .08]], { c: cc, seg: 16 }); m.spin([[.225, .08], [.24, .4], [.235, .74]], { c, t: 'slats', seg: 18, sh: low(.3, .85) }); for (const y of [.2, .62]) m.spin([[.235, y], [.255, y + .01], [.255, y + .05], [.235, y + .06]], { c: cc, seg: 18 }); m.spin([[.23, .74], [.275, .75], [.28, .79], [.26, .82], [.24, .83]], { c: cc, seg: 18 }); for (const a of [.7, 2.44, 3.84, 5.58]) m.tube([[sin(a) * .235, .8, cos(a) * .235], [sin(a) * .235, 1.0, cos(a) * .235]], .022, { c: cc, n: 1, seg: 5 }); m.spin([[0, .8], [.2, .81]], { c: '#2a2535', seg: 14 }); m.spin([[.225, .98], [.28, .98], [.285, 1.01], [.25, 1.08], [.15, 1.15], [.05, 1.18], [.045, 1.22], [0, 1.23]], { c, seg: 18 }); m.at(0, .42, .245, () => { m.cut(starS(3, .085, .05), .02, { c: '#fffaf0', b: .006 }); }); } },
  planter: { name: 'Planter', r: [.55, .55], make(m, r) { const c = pick(r, ['#e9dcc6', '#d98a62', '#8fb8b0']); m.spin([[0, 0], [.34, 0], [.36, .06], [.3, .1], [.36, .2], [.47, .42], [.54, .48], [.55, .54], [.5, .57], [.46, .52], [0, .5]], { c, t: 'stucco', seg: 18, sh: low(.4) }); m.spin([[.39, .26], [.425, .28], [.435, .33], [.43, .35]], { c: dark(c, .2), seg: 18 }); m.at(0, .58, 0, () => m.puff(.52, .24, .52, { c: pick(r, ['#e8506a', '#ffb63d', '#b07ad0', '#ff9ab0']), t: 'bloom', nu: 18, nv: 10, seed: 3, lump: .05 })); m.at(0, .95, 0, () => m.puff(.24, .42, .24, { c: '#74bb5c', t: 'leaf', nu: 12, nv: 9, lump: .08, seed: 1 })); } },
  sign: { name: 'Signpost', r: [.3, .3], tall: 2.6, make(m, r) { m.spin([[0, 0], [.2, 0], [.21, .08], [.1, .14], [.065, .2], [.055, 2.5], [.09, 2.52], [.1, 2.58], [.05, 2.66], [0, 2.7]], { c: '#8a5d3f', t: 'bark', seg: 10 }); const cs = ['#e8503a', '#3f9c95', '#ffb63d', '#4d7fc0'], arr = new THREE.Shape(); arr.moveTo(-.1, -.12); arr.lineTo(.56, -.12); arr.lineTo(.72, 0); arr.lineTo(.56, .12); arr.lineTo(-.1, .12); [[2.25, .3, 0], [1.96, PI - .35, 1], [1.67, -.2, 2]].forEach(([y, a, i]) => m.at(0, y, 0, () => { m.at(0, 0, .055, () => { m.cut(arr, .05, { c: cs[(i + floor(r() * 4)) % 4], b: .014 }); const ic = [() => { m.spin([[.05, 0], [.075, .012], [.05, .024]], { c: '#fffaf0', seg: 12 }); for (let k = 0; k < 6; k++) m.tube([[0, .012, 0], [sin(k * PI / 3) * .07, .012, cos(k * PI / 3) * .07]], .007, { c: '#fffaf0', n: 1, seg: 4 }); }, () => m.at(0, .012, 0, () => m.cut(starS(5, .085, .04), .02, { c: '#fffaf0', b: .005 }), 0, -PI / 2), () => { m.spin([[0, 0], [.03, 0], [.05, .02], [0, .02]], { c: '#fffaf0', seg: 10 }); m.at(0, .012, -.05, () => m.ball(.045, { c: '#fffaf0', n: 5, seg: 8 })); }][i]; m.at(.2, 0, .035, ic, 0, PI / 2); }); }, a)); } },
  map: { name: 'Park map', r: [.8, .25], make(m, r) { const c = pick(r, ['#2f6b68', '#4d6fa8', '#a8503c']); for (const s of [-1, 1]) m.at(s * .7, 0, 0, () => { m.box(.12, 1.95, .12, { c, r: .03 }); m.at(0, 1.95, 0, () => m.ball(.085, { c: BRASS, seg: 10, n: 6 })); }); m.at(0, .72, 0, () => { m.box(1.34, 1.02, .09, { c: dark(c, .2), r: .03 }); m.at(0, .06, .05, () => m.box(1.2, .9, .02, { t: 'map', r: .004 })); }); m.at(0, 1.78, 0, () => { m.sheet((u, v) => [lerp(-.92, .92, u), .26 - abs(u - .5) * .5 + (v - .5) * 0, lerp(-.22, .22, v)], 2, 1, { c: '#c9583f', t: 'shingle', ru: 1, rv: .3 }); m.cut([[-.86, -.0], [.86, 0], [0, .24]], .08, { c, b: .01 }); }); } },
  rail: { name: 'Railing', r: null, make(m, r, len = 4) { const c = '#fffaf0', n = Math.round(len / 2); for (let i = 0; i <= n; i++) m.at(-len / 2 + i * 2, 0, 0, () => { if (i === n && len > 3.9 && !m.solo) return; m.box(.13, .95, .13, { c: '#e9dcc6', r: .03, sh: low(.3) }); m.at(0, .95, 0, () => { m.box(.18, .05, .18, { c, r: .015 }); m.at(0, .11, 0, () => m.ball(.075, { c: BRASS, seg: 9, n: 6 })); }); }); for (const [y, q] of [[.86, .035], [.16, .024]]) m.tube([[-len / 2, y, 0], [len / 2, y, 0]], q, { c, n: 1, seg: 6 }); for (let i = 0; i < n; i++) { const x = -len / 2 + i * 2; for (let k = 0; k < 3; k++) { const a = x + .12 + k * .587; m.tube([[a, .16, 0], [a + .02, .55, 0], [a + .29, .8, 0], [a + .565, .55, 0], [a + .585, .16, 0]], .017, { c, n: 10, seg: 4 }); m.at(a + .29, .42, 0, () => m.ball(.05, { c: BRASS, n: 4, seg: 6 })); } } } },
  table: { name: 'Café table', r: [.95, .95], tall: 2.5, make(m, r, o = {}) { const a = o.a || pick(r, ['#e8503a', '#3f9c95', '#ffb63d', '#5a9e5c']), b = '#fffaf0', H = 2.42; m.spin([[0, 0], [.27, 0], [.28, .04], [.06, .09], [.05, .68], [.12, .72], [0, .72]], { c: IRON, seg: 12 }); m.spin([[0, .71], [.5, .71], [.52, .735], [.5, .76], [0, .76]], { c: b, seg: 20 }); m.spin([[.505, .712], [.53, .735], [.505, .758]], { c: a, seg: 20 }); m.tube([[0, .75, 0], [0, H, 0]], .026, { c: '#d9a066', n: 1, seg: 7 }); for (let i = 0; i < 8; i++) m.sheet((u, v) => { const t = (i + u) / 8 * TAU, R = v * 1.18, sag = 1 - .05 * sin(u * PI) * v; return [sin(t) * R * sag, H - .42 * v ** 1.35 - .03 * sin(u * PI) * v, cos(t) * R * sag]; }, 3, 5, { c: i % 2 ? b : a }); for (let i = 0; i < 16; i++) { const t0 = i / 16 * TAU, t1 = (i + 1) / 16 * TAU; m.sheet((u, v) => { const t = lerp(t0, t1, u), k = sin(u * PI); return [sin(t) * 1.17, H - .42 - v * (.06 + .1 * k), cos(t) * 1.17]; }, 4, 1, { c: floor(i / 2) % 2 ? b : a }); } m.at(0, H - .01, 0, () => m.ball(.05, { c: a, n: 5, seg: 8 })); const st = o.seats || 3; for (let i = 0; i < st; i++) { const t = i / st * TAU + .5; m.at(sin(t) * .82, 0, cos(t) * .82, () => { m.spin([[0, .43], [.17, .43], [.19, .455], [.17, .485], [0, .49]], { c: a, seg: 14 }); for (let k = 0; k < 4; k++) { const q = k / 4 * TAU + .78; m.tube([[sin(q) * .12, .44, cos(q) * .12], [sin(q) * .19, 0, cos(q) * .19]], .015, { c: IRON, n: 1, seg: 5 }); } m.tube([[-.15, .46, .1], [-.17, .72, .17], [0, .86, .2], [.17, .72, .17], [.15, .46, .1]], .016, { c: IRON, n: 12, seg: 5 }); m.tube([[-.165, .66, .155], [0, .68, .19], [.165, .66, .155]], .013, { c: IRON, n: 6, seg: 5 }); }, t); } m.at(.2, .76, .12, () => { m.cyl(.045, .13, { c: a, r2: .055, seg: 10 }); m.tube([[0, .1, 0], [.03, .22, 0]], .008, { c: b, n: 1, seg: 4 }); }); m.at(-.16, .76, -.05, () => m.spin([[0, 0], [.09, .005], [.13, .02], [.12, .03], [0, .02]], { c: '#fffaf0', seg: 12 })); } },
  fountain: { name: 'Drinking fountain', r: [.3, .3], make(m, r) { const c = pick(r, ['#8fb8b0', '#e9dcc6', '#c9a9b8']); m.spin([[0, 0], [.26, 0], [.27, .06], [.19, .1], [.15, .16], [.13, .62], [.17, .7], [.3, .78], [.33, .86], [.31, .9], [.27, .87], [.18, .82], [0, .81]], { c, t: 'stone', seg: 16, sh: low(.4) }); m.spin([[0, .835], [.265, .86]], { c: '#7cc4e0', seg: 14 }); m.tube([[0, .81, -.18], [0, .98, -.17], [0, 1.02, -.09], [0, .99, -.04]], .024, { c: BRASS, n: 8, seg: 6 }); m.tube([[0, .98, -.04], [0, 1.03, .04], [0, .98, .12], [0, .86, .15]], .012, { c: '#c4ecf8', n: 8, seg: 5 }); m.at(0, .1, .1, () => m.box(.34, .16, .3, { c: dark(c, .12), t: 'stone' })); } },
};

/* ---------- Carts: one cart, seven things to sell, each with an oversized topper you can read from far away ---------- */
// a spoked wheel standing upright, rolling along x, with its hub facing out
const wheel = (m, x, y, z, R, c) => m.at(x, y, z, () => { m.spin([[R - .05, -.028], [R, -.028], [R, .028], [R - .05, .028], [R - .05, -.028]], { c, seg: 22 }); m.spin([[0, -.04], [.06, -.035], [.06, .045], [.03, .06], [0, .06]], { c: BRASS, seg: 10 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.tube([[sin(a) * .05, 0, cos(a) * .05], [sin(a) * (R - .04), 0, cos(a) * (R - .04)]], .015, { c, n: 1, seg: 5 }); } }, 0, z > 0 ? PI / 2 : -PI / 2);
const cup = (m, h, R, c, lid = '#fffaf0') => { m.spin([[0, 0], [R * .72, 0], [R * .75, .02 * h], [R, h], [0, h]], { c, seg: 14 }); m.spin([[R * .8, h * .32], [R * .85, h * .33], [R * .95, h * .66], [R * .92, h * .67]], { c: '#fffaf0', seg: 14 }); if (lid) { m.spin([[R * .98, h * .98], [R * 1.1, h], [R * 1.1, h * 1.05], [R * .9, h * 1.1], [0, h * 1.12]], { c: lid, seg: 14 }); m.tube([[0, h * .9, 0], [R * .15, h * 1.35, 0], [R * .5, h * 1.6, 0], [R * .85, h * 1.62, 0]], R * .1, { c: '#e8503a', n: 10, seg: 7 }); } };
const swirl = (m, R, H, c, o = {}) => { const n = 46, turns = 3.4; m.tube(Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = t * turns * TAU, k = R * (1 - t) ** .8 * .62; return [sin(a) * k, R * .22 + t * H, cos(a) * k]; }), (t) => R * .42 * (1 - t * .82) + .004, { c, n: 60, seg: 8, ...o }); };
const TOPPERS = {
  'cotton-candy': [['#ff9ac0', '#fff3f7'], 'Cotton candy', (m) => { m.spin([[0, 0], [.03, 0], [.15, .5], [0, .5]], { c: '#fffaf0', t: 'stripe', seg: 12 }); [[0, .82, 0, .36, '#ffa9cc'], [.2, .66, .06, .24, '#ff9ac0'], [-.21, .7, -.03, .25, '#ffb8d6'], [.05, .68, .2, .23, '#ffa9cc'], [0, 1.08, -.02, .23, '#ffc4dd'], [-.02, .7, -.2, .24, '#ff9ac0']].forEach(([x, y, z, R, c], i) => m.at(x, y, z, () => m.puff(R, R * .92, R, { c, nu: 14, nv: 9, seed: i, lump: .07 }))); }, (m) => { for (const [x, c] of [[-.5, '#ffb0cf'], [-.2, '#a9d8f0'], [.1, '#ffb0cf']]) m.at(x, 0, .02, () => { m.tube([[0, 0, 0], [0, .24, 0]], .012, { c: '#fff', n: 1, seg: 5 }); m.at(0, .36, 0, () => m.puff(.13, .17, .13, { c, nu: 10, nv: 7, lump: .08 })); }); }],
  'hot-dog': [['#e8503a', '#ffd04a'], 'Hot dogs', (m) => { m.tube([[0, 0, 0], [0, .32, 0]], .05, { c: '#fffaf0', n: 1, seg: 8 }); m.at(0, .42, 0, () => { m.at(0, 0, 0, () => { for (const s of [-1, 1]) m.at(0, -.02, s * .14, () => m.puff(.62, .19, .2, { c: '#e6a95a', lump: .015, nu: 16, nv: 9 })); m.tube([[-.7, .08, 0], [-.45, .13, 0], [0, .15, 0], [.45, .13, 0], [.7, .08, 0]], (t) => .15 * min(1, sqrt(max(0, 1 - (abs(t - .5) * 2) ** 6)) + .15), { c: '#c9503a', n: 16, seg: 10 }); m.tube(Array.from({ length: 19 }, (_, i) => [-.55 + i / 18 * 1.1, .285, (i % 2 ? 1 : -1) * .065]), .028, { c: '#ffd04a', n: 60, seg: 6 }); }, .35, .25, .12); }); }, (m) => { for (let i = 0; i < 3; i++) m.at(-.5 + i * .26, .05, 0, () => { m.puff(.05, .045, .13, { c: '#e6a95a', nu: 8, nv: 6, lump: 0 }); m.at(0, .03, 0, () => m.puff(.03, .03, .15, { c: '#c9503a', nu: 7, nv: 5, lump: 0 })); }); for (const [x, c] of [[.32, '#e8503a'], [.44, '#ffd04a']]) m.at(x, 0, .05, () => m.spin([[0, 0], [.04, 0], [.045, .16], [.012, .2], [.006, .27], [0, .27]], { c, seg: 8 })); }],
  drinks: [['#3fa7c9', '#fffaf0'], 'Drinks', (m) => cup(m, .85, .32, '#3fa7c9'), (m) => { for (let i = 0; i < 4; i++) m.at(-.5 + i * .19, 0, .03, () => cup(m, .19, .07, ['#ff8a4a', '#5a9e5c', '#e8506a', '#ffd04a'][i])); }],
  balloons: [['#ffb63d', '#e8503a'], 'Balloons', (m) => { const cs = BRIGHT; for (let i = 0; i < 11; i++) { const a = i * 2.4, k = .1 + .4 * sqrt(i / 11), x = sin(a) * k, z = cos(a) * k * .8, y = .95 + (1 - k * 1.5) * .55 + (i % 3) * .07; m.at(x, y, z, () => { m.spin([[0, -.24], [.05, -.21], [.15, -.08], [.19, .06], [.17, .17], [.09, .24], [0, .26]], { c: cs[i % 7], seg: 12, crease: -1 }); m.at(0, -.255, 0, () => m.ball(.028, { c: dark(cs[i % 7], .15), n: 4, seg: 6 })); }); m.tube([[x, y - .26, z], [x * .4, .4, z * .4], [0, 0, 0]], .006, { c: '#fffaf0', n: 5, seg: 4 }); } }, (m) => { for (let i = 0; i < 3; i++) m.at(-.45 + i * .24, 0, 0, () => { m.box(.16, .16, .16, { c: BRIGHT[i + 2], r: .02 }); m.at(0, .16, 0, () => m.ball(.05, { c: '#fffaf0', n: 5, seg: 8 })); }); }],
  'ice-cream': [['#8fd3c1', '#fffaf0'], 'Ice cream', (m) => { m.at(0, .02, 0, () => m.spin([[0, 0], [.05, .02], [.3, .66], [.33, .68], [.31, .72], [0, .7]], { c: '#e2a45c', t: 'waffle', seg: 16 })); m.at(0, .72, 0, () => { swirl(m, .42, .62, '#fff3e0'); }); m.at(.02, 1.42, 0, () => { m.ball(.085, { c: '#e8303a', n: 6, seg: 10 }); m.tube([[0, .07, 0], [.03, .17, 0], [.09, .22, 0]], .009, { c: '#5a7a3c', n: 5, seg: 4 }); }); }, (m) => { for (let i = 0; i < 4; i++) m.at(-.5 + i * .18, .02, 0, () => { m.spin([[0, 0], [.02, .01], [.055, .14], [0, .14]], { c: '#e2a45c', seg: 8 }); m.at(0, .18, 0, () => m.ball(.062, { c: ['#ffb0cf', '#fff3e0', '#a9d8b8', '#8a5d3f'][i], n: 6, seg: 9 })); }); }],
  popcorn: [['#e8503a', '#fffaf0'], 'Popcorn', (m) => { for (let i = 0; i < 12; i++) { const t0 = i / 12 * TAU, t1 = (i + 1) / 12 * TAU; m.sheet((u, v) => { const t = lerp(t0, t1, u), R = lerp(.26, .37, v); return [sin(t) * R, v * .68 + (v > .99 ? sin(u * PI) * .05 : 0), cos(t) * R]; }, 3, 2, { c: i % 2 ? '#fffaf0' : '#e8503a' }); } const q = rng(4); for (let i = 0; i < 30; i++) { const a = q() * TAU, k = sqrt(q()) * .34, R = .085 + q() * .05; m.at(sin(a) * k, .7 + (1 - k * 2.4) * .3 * q() + .02, cos(a) * k, () => m.puff(R, R, R, { c: pick(q, ['#fff3cf', '#ffe49a', '#fffaf0']), nu: 8, nv: 6, lump: .22, seed: i })); } }, (m) => { for (let i = 0; i < 3; i++) m.at(-.48 + i * .24, 0, .02, () => { m.box(.15, .2, .11, { c: '#e8503a', t: 'stripe', taper: 1.25, r: .01 }); m.at(0, .22, 0, () => m.puff(.09, .06, .07, { c: '#ffe9a8', nu: 9, nv: 6, lump: .25, seed: i })); }); }],
  pinwheel: [['#8a62b8', '#ffd04a'], 'Pinwheels', null, (m) => { for (let i = 0; i < 4; i++) m.at(-.5 + i * .2, 0, 0, () => { m.tube([[0, 0, 0], [0, .24, 0]], .01, { c: '#fffaf0', n: 1, seg: 4 }); m.at(0, .27, .02, () => m.cut(starS(4, .1, .045, i), .015, { c: BRIGHT[i], b: 0 })); }); }],
};
const vane = (m, R) => { for (let i = 0; i < 8; i++) { const c = BRIGHT[i % 7]; m.at(0, 0, 0, () => { m.sheet((u, v) => { const a = u * .72, k = v * R; return [sin(a) * k, cos(a) * k, .16 * R * sin(u * PI) * v + .03]; }, 4, 3, { c }); }, 0, 0, i / 8 * TAU); } m.at(0, 0, .09, () => m.ball(.09, { c: '#ffd04a', n: 6, seg: 10 })); };
function cart(m, kind, r) {
  const [[a, b], , top, wares] = TOPPERS[kind], w = 1.7, d = 1.0, base = pale(a, .1); // the body rides above its axles; wheels stand clear of the sides, under the edge of the counter
  m.at(0, .42, 0, () => { m.box(w, .54, d, { c: base, r: .07, fine: true, sh: low(.4, .86) }); m.at(0, -.05, 0, () => m.box(w - .1, .07, d - .1, { c: dark(a, .35), r: .02 })); for (const s of [-1, 1]) for (const q of [-1, 1]) m.at(q * .41, .19, s * (d / 2 + .004), () => { m.box(.68, .3, .02, { c: b === '#fffaf0' ? '#fffaf0' : pale(b, .35), r: .008 }); m.at(0, .15, s * .016, () => m.cut(starS(5, .11, .05), .02, { c: a, b: .005 })); }); m.at(0, .54, 0, () => m.box(w + .22, .06, d + .34, { c: '#d9a066', t: 'planks', r: .025 })); });
  const WR = .29, WX = .56, WZ = d / 2 + .085; for (const x of [-WX, WX]) { m.tube([[x, WR, -WZ], [x, WR, WZ]], .026, { c: IRON, n: 1, seg: 7, keep: 1 }); for (const z of [-WZ, WZ]) wheel(m, x, WR, z, WR, '#fffaf0'); for (const z of [-.3, .3]) m.at(x, WR, z, () => m.box(.07, .13, .07, { c: IRON, r: .01 })); }
  m.tube([[w / 2 - .02, .8, .3], [w / 2 + .3, .86, .3], [w / 2 + .3, .86, -.3], [w / 2 - .02, .8, -.3]], .025, { c: BRASS, n: 14, seg: 6, tension: .1 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.tube([[x * .8, 1.0, z * .46], [x * .8, 2.12, z * .46]], .03, { c: '#fffaf0', n: 1, seg: 7 });
  // canopy: striped cloth, sagging between its corners
  const HW = 1.08, HD = .8, Y = 2.08, sides = [[0, HW, HD], [PI / 2, HD, HW], [PI, HW, HD], [-PI / 2, HD, HW]]; for (const [ry, h, e] of sides) m.at(0, 0, 0, () => { const n = h > .9 ? 8 : 6, st = 2 * h / n; for (let i = 0; i < n; i++) { const c = i % 2 ? b : a, u0 = -1 + 2 * i / n; m.sheet((u, v) => { const x = (u0 + u * 2 / n), t = 1 - v; return [x * h * lerp(.16, 1, t), Y + .44 * (1 - t ** 1.0) - .05 * sin(t * PI), e * lerp(.16, 1, t)]; }, 1, 5, { c }); } scallop(m, 2 * h, .2, Y + .01, e, { cols: Array.from({ length: Math.round(2 * h / .24) }, (_, i) => (floor(i * n / Math.round(2 * h / .24)) % 2 ? b : a)) }); }, ry);
  m.at(0, Y + .42, 0, () => m.box(.44, .07, .36, { c: '#fffaf0', r: .03 })); m.at(-.0, 1.02, .28, () => wares(m)); m.at(.56, 1.02, -.12, () => { m.box(.34, .22, .3, { c: '#5b6b7a', r: .03 }); m.at(0, .2, 0, () => m.box(.28, .16, .06, { c: '#8fd3e8', r: .02 }), 0, -.35); });
  if (top) m.at(0, Y + .47, 0, () => top(m)); else m.tube([[0, Y + .45, 0], [0, Y + 1.35, 0]], .035, { c: '#fffaf0', n: 1, seg: 7 });
}
for (const k in TOPPERS) FIX[`cart-${k}`] = { name: TOPPERS[k][1].replace(/s$/, '') + ' cart', r: [1.15, .85], tall: 3.6, cart: true, make: (m, r) => cart(m, k, r), spin: k === 'pinwheel' ? { y: 3.45, z: .06, axis: 'z', rate: 1.6, make: (m) => vane(m, .62) } : null };

/* ---------- Beside the path. The front is at z = 0 facing +z; the building runs back to -d. ---------- */
const CREAM = '#fff6e6', arch = (w, h, r = .5) => { const s = new THREE.Shape(), R = w / 2, k = R * r * 2; s.moveTo(-R, 0); s.lineTo(R, 0); s.lineTo(R, h - k); s.bezierCurveTo(R, h - k * .45, R * .55, h, 0, h); s.bezierCurveTo(-R * .55, h, -R, h - k * .45, -R, h - k); s.lineTo(-R, 0); return s; };
const pane = (m, w, h, t, o = {}) => { const s = arch(w, h, o.arch ? .5 : .001), g = new THREE.ShapeGeometry(s, 8), p = g.attributes.position, P = [], N = [], U = []; for (let i = 0; i < p.count; i++) { P.push([p.getX(i), p.getY(i), 0]); N.push([0, 0, 1]); U.push([p.getX(i) / w + .5, p.getY(i) / h]); } m.put(P, N, U, [...g.index.array], { t, c: '#ffffff' }); g.dispose(); };
const ring = (m, w, h, th, dp, c, ar) => { if (ar) { // an arched frame stands open at the bottom: one outline, up the outside and back down the inside
  const trim_ = (q) => q.filter((p, i) => !i || hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) > 1e-4), half = (w_, h_) => trim_(arch(w_, h_).getPoints(10).slice(1).map((p) => [p.x, p.y]).filter((p, i, l) => i < l.length - 1 || p[1] > 1e-4)); const O = half(w + 2 * th, h + th), I = half(w, h); if (O[O.length - 1][1] > 1e-4) O.push([-w / 2 - th, 0]); if (I[I.length - 1][1] > 1e-4) I.push([-w / 2, 0]); m.cut(O.concat(I.reverse()), dp, { c, b: min(.018, th * .33), bs: 1, cs: 10 }); return; }
  const s = arch(w + 2 * th, h + (ar ? th : 2 * th), ar ? .5 : .001), hole = arch(w, h, ar ? .5 : .001); s.holes.push(new THREE.Path(hole.getPoints(10).map((p) => new THREE.Vector2(p.x, p.y + (ar ? .001 : th))).reverse())); m.at(0, ar ? 0 : -th, 0, () => m.cut(s, dp, { c, b: min(.018, th * .33), bs: 1, cs: 10 })); };
// a window: glass or a shop display, in a deep frame with a sill
const win = (m, x, y, w, h, t, c, o = {}) => m.at(x, y, 0, () => { m.at(0, 0, .015, () => pane(m, w, h, t, o)); m.at(0, 0, .04, () => ring(m, w, h, .075, .14, c, o.arch)); if (o.cols !== 0) for (let i = 1; i < (o.cols || 2); i++) m.at(-w / 2 + w * i / (o.cols || 2), 0, .035, () => m.box(.045, h - .02, .05, { c, r: .01 })); if (o.bar) m.at(0, h * o.bar, .035, () => m.box(w, .045, .05, { c, r: .01 })); m.at(0, -.13, .08, () => m.box(w + .26, .08, .22, { c, r: .025 })); if (o.box) m.at(0, -.1, .2, () => { m.box(w * .92, .2, .24, { c: o.box, t: 'planks', r: .03 }); for (let i = 0; i < Math.round(w / .4); i++) m.at((i + .5) * .4 - w * .46 + .02, .24, 0, () => m.puff(.22, .16, .16, { c: ['#e8506a', '#ffb63d', '#ff9ab0'][i % 3], t: 'bloom', nu: 9, nv: 6, seed: i, lump: .08 })); }); });
const door = (m, x, w, h, c, trim, o = {}) => m.at(x, 0, 0, () => { m.at(0, 0, .02, () => m.cut(arch(w, h, o.arch ? .5 : .001), .07, { c, t: o.t || 'plain', b: .012, bs: 1 })); m.at(0, h * .42, .062, () => pane(m, w * .62, h * (o.arch ? .42 : .48), 'glass', { arch: o.arch })); m.at(0, h * .42, .07, () => ring(m, w * .62, h * (o.arch ? .42 : .48), .035, .04, trim, o.arch)); m.at(0, h * .1, .06, () => m.box(w * .62, h * .24, .03, { c: dark(c, .14), r: .012 })); ring_(m, w, h, trim, o.arch); m.at(w * .4, h * .44, .11, () => m.ball(.045, { c: BRASS, n: 5, seg: 8 })); m.at(0, 0, .2, () => m.box(w + .5, .1, .5, { c: '#d9cbd0', t: 'stone', r: .03 })); }), ring_ = (m, w, h, c, a) => m.at(0, 0, .05, () => ring(m, w, h, .1, .18, c, a));
const wallBox = (m, w, h, d, o) => m.at(0, 0, -d / 2, () => m.box(w, h, d, { r: .06, skip: ['y-'], sh: low(1.1, .87), ...o }));
const band = (m, w, d, y, h, out, c, o = {}) => m.at(0, y, -d / 2, () => m.box(w + out * 2, h, d + out * 2, { c, r: min(.05, h * .4), ...o }));
const lampW = (m, x, y, c = IRON) => m.at(x, y, 0, () => { m.tube([[0, -.1, .02], [0, .1, .16], [0, .16, .3], [0, .08, .34]], .02, { c, n: 10, seg: 5 }); m.at(0, -.12, .34, () => { m.ball(.1, { c: '#fff0bd', t: 'glow', n: 6, seg: 10 }); m.spin([[.15, .06], [.1, .15], [.02, .19], [0, .19]], { c, seg: 10 }); }); });
const post = (m, x, z, h, R, c, cap = CREAM) => m.at(x, 0, z, () => { m.box(R * 3, .16, R * 3, { c: cap, r: .03 }); m.spin([[R, .16], [R * 1.12, .22], [R * .95, .5], [R * .85, h - .2], [R * 1.2, h - .14], [R * 1.25, h - .08], [R * 1.25, h]], { c, seg: 12 }); });
const tub = (m, x, z, c, k = 1, seed = 1) => m.at(x, 0, z, () => { m.spin([[0, 0], [.2, 0], [.27, .4], [.3, .42], [.3, .48], [.25, .47], [0, .44]], { c, seg: 12 }); m.at(0, .5 + .42 * k, 0, () => m.puff(.3, .5 * k, .3, { c: '#74bb5c', t: 'leaf', nu: 12, nv: 9, lump: .07, seed })); });
const gable = (m, w, d, y, rise, over, c, o = {}) => { const W = w / 2 + over; for (const s of [-1, 1]) m.sheet((u, v) => { const k = 1 - v, sag = -.06 * sin(v * PI); return [s * W * v, y + rise * k + sag, lerp(over, -d - over, s > 0 ? u : 1 - u)]; }, 6, 5, { c, t: 'shingle', uv: (u, v) => [u * (d + 2 * over) / 1.8, -v * hypot(W, rise) / 1.8] }); for (const s of [-1, 1]) for (const z of [over, -d - over]) m.tube([[0, y + rise + .01, z], [s * W * .5, y + rise * .5 - .055, z], [s * W, y, z]], .055, { c: o.trim || CREAM, n: 6, seg: 6 }); m.tube([[0, y + rise + .03, over], [0, y + rise + .03, -d - over]], .08, { c: o.trim || CREAM, n: 1, seg: 7 }); for (const z of [-.05, -d + .05]) m.at(0, y - .02, z, () => m.cut([[-w / 2, 0], [w / 2, 0], [0, rise * (w / 2) / W * 1.0]], .1, { c: o.wall, t: o.t || 'plain', b: .01 })); };
const board = (m, y, w, h, c, trim, z = .1) => m.at(0, y, z, () => { m.cut(arch(w, h, .5), .12, { c, b: .03 }); m.at(0, -.0, -.02, () => m.cut(arch(w + .22, h + .11, .5), .1, { c: trim, b: .03 })); });

/* rooftop symbols: big, simple, readable from down the path */
const SYM = {
  candy: (m) => { m.at(0, .62, 0, () => { m.at(0, 0, 0, () => { m.ball(.56, { c: '#ff6f9f', n: 12, seg: 20, sy: .94 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.tube(Array.from({ length: 9 }, (_, k) => { const t = k / 8, b = a + t * 1.5, e = t * PI * .5; return [sin(b) * sin(e) * .57, cos(b) * sin(e) * .54, cos(e) * .575]; }), .055, { c: '#fffaf0', n: 14, seg: 6 }); } for (const s of [-1, 1]) m.at(s * .5, 0, 0, () => { m.sheet((u, v) => { const a = u * TAU, R = .1 + v * .34 * (1 + .16 * cos(a * 7)); return [v * .42 * s, sin(a) * R, cos(a) * R * .55]; }, 28, 4, { c: '#ffb3cd' }); }); }, 0, 0, .3); }); },
  souvenir: (m) => { m.spin([[0, 0], [.52, 0], [.55, .06], [.5, .22], [.42, .26], [0, .26]], { c: '#8a5a3c', seg: 20 }); m.at(0, .72, 0, () => m.spin([[.4, -.46], [.55, -.2], [.6, 0], [.55, .25], [.4, .45], [.2, .57], [0, .6]], { c: '#bfe8f6', seg: 20, crease: -1 })); m.at(0, .3, .1, () => { m.at(-.12, 0, .34, () => { m.spin([[0, .62], [.09, .4], [.07, .4], [.15, .2], [.1, .2], [.2, 0], [0, 0]].reverse(), { c: '#4f9a55', seg: 9 }); }); m.at(.2, 0, .3, () => { m.box(.2, .18, .2, { c: '#fffaf0', r: .02 }); m.at(0, .18, 0, () => m.spin([[.17, 0], [0, .16]], { c: '#e8503a', seg: 4, from: PI / 4 })); }); }); const q = rng(9); for (let i = 0; i < 14; i++) { const a = (q() - .5) * 2.4, b = q() * 1.6 - .3; m.at(sin(a) * cos(b) * .6, .74 + sin(b) * .55, cos(a) * cos(b) * .6, () => m.ball(.028, { c: '#ffffff', n: 4, seg: 6 })); } },
  toy: (m) => { const f = '#c48a55', k = '#ffe2bd'; m.at(0, .42, 0, () => { m.puff(.44, .44, .38, { c: f, lump: .01, nu: 18, nv: 12 }); m.at(0, -.02, .2, () => m.puff(.28, .3, .22, { c: k, lump: 0, nu: 14, nv: 10 })); for (const s of [-1, 1]) { m.at(s * .3, -.28, .28, () => { m.puff(.17, .19, .26, { c: f, lump: 0, nu: 12, nv: 9 }); m.at(0, .02, .2, () => m.puff(.1, .11, .08, { c: k, lump: 0, nu: 10, nv: 8 })); }); m.at(s * .46, .08, .06, () => m.puff(.14, .28, .15, { c: f, lump: 0, nu: 12, nv: 9 }), 0, -.3, s * .5); } m.at(0, .66, .03, () => { m.puff(.41, .37, .36, { c: f, lump: .01, nu: 18, nv: 12 }); for (const s of [-1, 1]) { m.at(s * .3, .28, 0, () => { m.puff(.15, .15, .09, { c: f, lump: 0, nu: 12, nv: 9 }); m.at(0, 0, .05, () => m.puff(.09, .09, .06, { c: k, lump: 0, nu: 10, nv: 8 })); }); m.at(s * .14, .06, .335, () => m.ball(.042, { c: '#2a2030', n: 6, seg: 9 })); } m.at(0, -.09, .29, () => { m.puff(.17, .13, .13, { c: k, lump: 0, nu: 12, nv: 9 }); m.at(0, .06, .115, () => m.puff(.06, .045, .04, { c: '#2a2030', lump: 0, nu: 9, nv: 7 })); }); }); m.at(0, .36, .32, () => { for (const s of [-1, 1]) m.at(s * .12, 0, 0, () => m.puff(.13, .1, .06, { c: '#e8503a', lump: 0, nu: 10, nv: 7 })); m.ball(.055, { c: '#c43a2a', n: 5, seg: 8 }); }); }); },
  clothing: (m) => { const s = new THREE.Shape(); s.moveTo(-.4, 0); s.lineTo(.4, 0); s.lineTo(.38, .72); s.lineTo(.52, .6); s.lineTo(.74, .82); s.lineTo(.42, 1.2); s.quadraticCurveTo(.3, 1.28, .18, 1.28); s.quadraticCurveTo(0, 1.1, -.18, 1.28); s.quadraticCurveTo(-.3, 1.28, -.42, 1.2); s.lineTo(-.74, .82); s.lineTo(-.52, .6); s.lineTo(-.38, .72); s.lineTo(-.4, 0); m.at(0, .05, 0, () => { m.cut(s, .3, { c: '#4d7fc0', b: .07, bs: 3 }); m.at(0, .6, .16, () => m.cut(starS(5, .24, .11), .05, { c: '#ffd04a', b: .015 })); m.tube([[-.2, 1.27, .1], [0, 1.13, .14], [.2, 1.27, .1]], .035, { c: '#fffaf0', n: 10, seg: 6 }); m.tube([[-.38, .06, .1], [0, .05, .16], [.38, .06, .1]], .03, { c: '#fffaf0', n: 8, seg: 6 }); }); },
  drinks: (m) => cup(m, 1.15, .43, '#ff8a4a'),
  burger: (m) => { m.spin([[0, 0], [.7, 0], [.78, .08], [.78, .18], [.72, .24], [0, .24]], { c: '#d9964a', seg: 24 }); m.spin([[0, .24], [.74, .24], [.84, .29], [.82, .34], [0, .34]], { c: '#79b84a', seg: 40, wave: (a, y) => (y > .25 ? 1 + .05 * sin(a * 11) : 1) }); m.spin([[0, .34], [.74, .34], [.78, .4], [.78, .5], [.72, .55], [0, .55]], { c: '#7a4632', seg: 24 }); m.at(0, .56, 0, () => { m.box(1.24, .035, 1.24, { c: '#ffc93d', r: .015 }); for (const [x, z, ry] of [[.56, .56, PI / 4], [-.56, .56, -PI / 4]]) m.at(x, .02, z, () => m.sheet((u, v) => [lerp(-.26, .26, u) * (1 - v), -v * .2, .02 + sin(v * PI * .5) * .09], 4, 4, { c: '#ffc93d' }), ry); }, .12); m.spin([[0, .6], [.76, .6], [.79, .66], [.79, .72], [0, .72]], { c: '#e2503a', seg: 24 }); m.spin([[0, .72], [.76, .72], [.82, .8], [.8, .98], [.68, 1.18], [.45, 1.33], [.2, 1.4], [0, 1.41]], { c: '#e2a052', seg: 24, crease: -1 }); const q = rng(2); for (let i = 0; i < 26; i++) { const a = q() * TAU, k = sqrt(q()) * .62, y = 1.415 - .42 * (k / .8) ** 2.2; m.at(sin(a) * k, y, cos(a) * k, () => m.puff(.035, .02, .055, { c: '#fff3cf', nu: 6, nv: 4, lump: 0 }), q() * 3, .3 * cos(a), 0); } },
  pizza: (m) => m.at(0, .08, 0, () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(.68, 1.22); s.quadraticCurveTo(0, 1.52, -.68, 1.22); s.lineTo(0, 0); m.cut(s, .16, { c: '#ffc94a', b: .035 }); m.tube([[-.7, 1.2, 0], [-.36, 1.36, 0], [0, 1.41, 0], [.36, 1.36, 0], [.7, 1.2, 0]], .125, { c: '#d9964a', n: 16, seg: 9 }); for (const [x, y] of [[-.24, .95], [.22, 1.04], [.04, .62], [.3, .8], [-.1, 1.18]]) m.at(x, y, .08, () => m.spin([[.12, 0], [.12, .03], [.1, .045], [0, .045]], { c: '#d2442f', seg: 14 }), 0, PI / 2); for (const [x, y, a] of [[-.02, .9, .5], [.12, .42, -.6], [-.34, 1.12, 1]]) m.at(x, y, .1, () => m.puff(.1, .045, .02, { c: '#5a9e4a', nu: 8, nv: 5, lump: 0 }), 0, 0, a); m.sheet((u, v) => [lerp(-.1, .06, u) * (1 - v * .6) - .1, .26 - v * .2, .09 + .02 * sin(u * PI)], 4, 4, { c: '#ffc94a' }); }),
  taco: (m) => m.at(0, .05, 0, () => { for (const s of [-1, 1]) m.at(0, 0, s * .1, () => m.sheet((u, v) => { const a = lerp(0, PI, u), R = v * .82; return [cos(a) * R, sin(a) * R * .9, s * (.05 + .2 * sin(v * PI / 2) * sin(a))]; }, 20, 6, { c: (p) => (p[1] > .55 ? '#f0b44a' : '#f6c566'), rim: 1 })); const q = rng(5); for (let i = 0; i < 30; i++) { const a = lerp(.25, PI - .25, q()), R = .72 + q() * .14, c = pick(q, ['#6fb84a', '#7cc85a', '#e2503a', '#8a5236', '#ffd04a', '#6fb84a']); m.at(cos(a) * R, sin(a) * R * .92, (q() - .5) * .22, () => m.puff(.12, .1, .11, { c, nu: 8, nv: 6, lump: .22, seed: i })); } m.tube([[-.82, .02, .12], [0, -.02, .16], [.82, .02, .12]], .05, { c: '#e2a03a', n: 10, seg: 6 }); }),
  noodles: (m) => { m.spin([[0, 0], [.32, 0], [.34, .1], [.44, .14], [.74, .46], [.82, .74], [.76, .74], [.68, .62], [0, .6]], { c: '#d2442f', seg: 24, crease: .2 }); m.spin([[.8, .6], [.835, .62], [.845, .69], [.815, .71]], { c: '#fffaf0', seg: 24 }); const q = rng(3); m.at(0, .64, 0, () => { m.spin([[.74, 0], [0, .02]], { c: '#d98a3a', seg: 20 }); for (let i = 0; i < 12; i++) { const a = q() * TAU, R = q() * .34; m.tube(Array.from({ length: 12 }, (_, k) => { const t = k / 11 * 5 + a; return [sin(a) * R + cos(t) * .28, .05 + q() * .12, cos(a) * R + sin(t) * .28]; }), .034, { c: pick(q, ['#ffe08a', '#ffd873', '#ffe9a8']), n: 30, seg: 5 }); } m.at(-.34, .14, .2, () => { m.puff(.2, .11, .2, { c: '#fffaf0', nu: 12, nv: 7, lump: 0 }); m.at(0, .07, 0, () => m.ball(.09, { c: '#ffb02e', n: 6, seg: 10 })); }); m.at(.36, .13, .2, () => m.spin([[.17, 0], [.17, .05], [.15, .07], [0, .07]], { c: '#ffd9dd', seg: 14 }), 0, .4); }); for (const x of [.1, .24]) m.tube([[x, .78, -.05], [x * 2.6 + .3, 1.68, -.35]], (t) => lerp(.02, .036, t), { c: '#7a4632', n: 2, seg: 7 }); },
  salad: (m) => { m.spin([[0, 0], [.3, 0], [.34, .06], [.66, .34], [.82, .66], [.77, .67], [.6, .5], [0, .46]], { c: '#d9a066', t: 'planks', seg: 24, crease: .2 }); const q = rng(8); for (let i = 0; i < 34; i++) { const a = i * 2.4, k = sqrt(i / 34) * .62; m.at(sin(a) * k, .62 + (.66 - k) * .5 + q() * .06, cos(a) * k, () => m.puff(.2, .1, .17, { c: pick(q, ['#6fb84a', '#8ccf5a', '#5a9e4a', '#a5d86a']), nu: 9, nv: 6, lump: .28, seed: i }), q() * 6, q() * .7 - .35, q() * .7 - .35); } for (const [x, z] of [[.3, .36], [-.34, .3], [.02, .52], [-.1, .02], [.42, -.1]]) m.at(x, .88 + (.6 - hypot(x, z)) * .2, z, () => m.ball(.13, { c: '#e2402f', n: 7, seg: 11 })); for (const [x, z] of [[.06, .28], [-.42, -.02]]) m.at(x, .95, z, () => m.spin([[.13, 0], [.13, .035], [.11, .045], [0, .045]], { c: '#cdeaa0', seg: 14 }), 0, .7, .2); },
};
const symAt = (m, k, y, z, s = 1.15, c = CREAM) => { m.at(0, y, z, () => { m.box(1.9, .16, 1.0, { c, r: .04 }); m.at(0, .16, 0, () => SYM[k](m), 0, 0, 0, s); }); };

const BLD = {
  candy: { name: 'Candy shop', shop: true, make(m) { const w = 7, d = 6, h = 3.2, A = '#ff9ac0', B = CREAM; wallBox(m, w, h, d, { c: '#ffc6d8', t: 'stucco' }); band(m, w, d, 0, .32, .06, '#c96a94', { t: 'stone' });
    m.at(0, h - .02, -.12, () => { const s = new THREE.Shape(); s.moveTo(-3.55, 0); s.lineTo(3.55, 0); s.lineTo(3.55, .4); s.bezierCurveTo(2.7, .4, 2.6, 1.15, 1.5, 1.15); s.bezierCurveTo(1.1, 1.65, -1.1, 1.65, -1.5, 1.15); s.bezierCurveTo(-2.6, 1.15, -2.7, .4, -3.55, .4); s.lineTo(-3.55, 0); m.cut(s, .34, { c: '#ffc6d8', b: .05, t: 'stucco' }); m.at(0, 0, .16, () => m.tube([[-3.5, .44, 0], [-2.95, .56, 0], [-2.3, 1.02, 0], [-1.5, 1.2, 0], [-.8, 1.47, 0], [0, 1.55, 0], [.8, 1.47, 0], [1.5, 1.2, 0], [2.3, 1.02, 0], [2.95, .56, 0], [3.5, .44, 0]], .1, { c: B, n: 50, seg: 8 })); for (const s2 of [-1, 1]) m.at(s2 * 2.25, .45, .2, () => { m.ball(.2, { c: '#e8506a', n: 8, seg: 12, sy: .9 }); }); }); band(m, w, d, h - .1, .16, .1, B); m.at(0, h + .06, -d / 2 - .2, () => m.box(w - .3, .1, d - .5, { c: '#c9a3b8' }));
    door(m, 0, 1.1, 2.25, '#e8506a', B, { arch: true }); for (const s of [-1, 1]) { win(m, s * 2.1, .72, 1.9, 1.5, 'show-candy', B, { cols: 0 }); m.at(s * .86, .1, .34, () => { for (let i = 0; i < 9; i++) m.at(0, i * .2, 0, () => m.cyl(.075, .205, { c: i % 2 ? '#e8506a' : B, b: .004, seg: 10 })); m.at(0, 2.12, 0, () => { m.spin([[0, -.09], [.3, -.09], [.34, 0], [.3, .09], [0, .09]], { c: ['#ffd04a', '#6fc4b8'][s > 0 ? 0 : 1], seg: 20 }); m.tube(Array.from({ length: 22 }, (_, i) => { const t = i / 21; return [sin(t * 12) * t * .27, .1, cos(t * 12) * t * .27]; }), .028, { c: B, n: 50, seg: 5 }); }, 0, PI / 2); }); } awning(m, 6.5, 2.92, .06, 1.05, .42, [A, B]); symAt(m, 'candy', h + 1.36, -.3, 1.15, '#c96a94'); } },
  souvenir: { name: 'Souvenir shop', shop: true, make(m) { const w = 7, d = 6, h = 3.2, c = '#5fb0a8'; wallBox(m, w, h, d, { c, t: 'siding' }); band(m, w, d, 0, .3, .05, '#d9cbd0', { t: 'stone' }); gable(m, w, d, h, 1.9, .5, '#d8694c', { wall: c, t: 'siding' }); for (const s of [-1, 1]) m.at(s * (w / 2 - .08), .3, -.05, () => m.box(.22, h - .3, .22, { c: CREAM, r: .03 })); m.at(0, 3.78, .03, () => { win(m, 0, 0, .9, .82, 'glass', CREAM, { arch: true, cols: 2 }); });
    door(m, -1.9, 1.1, 2.2, '#ffb63d', CREAM); win(m, 1.05, .72, 3.3, 1.5, 'show-souvenir', CREAM, { cols: 3, box: '#d8694c' }); awning(m, 6.3, 2.95, .06, 1.1, .42, ['#ffb63d', CREAM]); lampW(m, -3.05, 2.05); tub(m, -3.0, .55, '#d8694c', 1); m.at(0, h + 1.95, -1.5, () => { m.box(1.6, .3, 1.2, { c: CREAM, r: .04 }); m.at(0, .3, 0, () => SYM.souvenir(m), 0, 0, 0, 1.2); }); } },
  toy: { name: 'Toy shop', shop: true, make(m) { const w = 7, d = 6, h = 3.2; wallBox(m, w, h, d, { c: '#ffcf5a', t: 'stucco' }); band(m, w, d, 0, .32, .06, '#4d7fc0'); for (let i = 0; i < 7; i++) m.at(-3 + i, h, -.3, () => m.box(.62, .5, .6, { c: BRIGHT[[0, 5, 2, 0, 4, 5, 0][i]], r: .06 })); band(m, w, d, h - .14, .2, .08, '#4d7fc0'); m.at(0, h + .05, -d / 2 - .2, () => m.box(w - .4, .1, d - .6, { c: '#c9a868' }));
    m.at(-2.44, 0, .02, () => { m.at(0, 0, -.55, () => { m.spin([[0, 0], [1.02, 0], [1.02, .3], [.96, .32], [.96, 4.0], [1.12, 4.1], [1.12, 4.28], [0, 4.3]], { c: '#e8604a', t: 'brick', seg: 24, sh: low(1, .87) }); m.at(0, 4.28, 0, () => { m.spin([[1.32, 0], [.95, .5], [.5, 1.15], [.08, 1.85], [0, 1.9]], { c: '#4d7fc0', t: 'shingle', seg: 24, crease: -1 }); m.spin([[1.3, -.03], [1.36, 0], [1.3, .05]], { c: CREAM, seg: 24 }); m.tube([[0, 1.85, 0], [0, 2.5, 0]], .03, { c: CREAM, n: 1, seg: 6 }); m.sheet((u, v) => [u * .7, 2.46 - v * .36 * (1 - u * .75) - u * .06, .09 * sin(u * 5)], 7, 2, { c: '#ffd04a' }); }); for (const y of [1.2, 2.85]) m.at(0, y, .97, () => { win(m, 0, 0, .7, .95, 'glass', CREAM, { arch: true, cols: 2 }); }); }); });
    door(m, -.55, 1.1, 2.2, '#5a9e5c', CREAM, { arch: true }); win(m, 1.75, .74, 2.9, 1.5, 'show-toy', CREAM, { cols: 0 }); m.at(1.0, 0, 0, () => awning(m, 4.8, 2.95, .06, 1.0, .42, ['#e8503a', '#ffd04a', '#4d7fc0', '#5a9e5c'])); m.at(3.25, 0, .5, () => { for (const [x, y, z, c, a] of [[0, 0, 0, '#e8503a', .2], [-.02, .42, 0, '#4d7fc0', -.15], [.02, .84, .02, '#5a9e5c', .3]]) m.at(x, y, z, () => { m.box(.42, .42, .42, { c, r: .05 }); m.at(0, .21, .212, () => m.cut(starS(5, .13, .06), .02, { c: '#fffaf0', b: 0 })); }, a); }); symAt(m, 'toy', h + .4, -.75, 1.12, '#e8503a'); m.at(1.2, 0, 0, () => 0); } },
  clothing: { name: 'Clothes shop', shop: true, make(m) { const w = 7, d = 6, h = 3.2, c = '#f1e3d3', T = '#33526e'; wallBox(m, w, h, d, { c, t: 'stone' }); band(m, w, d, 0, .34, .06, T); for (const x of [-3.28, -.98, .98, 3.28]) m.at(x, .34, .03, () => { m.box(.34, h - .5, .2, { c: CREAM, r: .03 }); m.at(0, h - .58, 0, () => m.box(.46, .16, .3, { c: BRASS, r: .03 })); }); m.at(0, h - .1, .02, () => { band(m, w, d, 0, .5, .08, T); m.at(0, .5, 0, () => band(m, w, d, 0, .16, .2, CREAM)); for (let i = 0; i < 22; i++) m.at(-3.36 + i * .32, .38, .16, () => m.box(.14, .12, .12, { c: CREAM, r: .015 })); }); m.at(0, h + .56, 0, () => { for (const x of [-3.3, 3.3]) m.at(x, 0, -.2, () => { m.box(.46, .5, .46, { c: CREAM, r: .04 }); m.at(0, .72, 0, () => m.ball(.24, { c: BRASS, n: 8, seg: 12 })); }); for (const s of [-1, 1]) { m.at(s * 2.1, 0, -.2, () => m.box(2, .3, .2, { c: CREAM, r: .04 })); } m.at(0, 0, -d / 2 - .3, () => m.box(w - .6, .08, d - .8, { c: '#b9aab8' })); });
    door(m, 0, 1.2, 2.3, T, CREAM); for (const s of [-1, 1]) { win(m, s * 2.12, .62, 1.86, 1.72, 'show-clothing', T, { cols: 0 }); m.at(s * 2.12, 0, 0, () => awning(m, 2.1, 2.92, .06, .85, .4, [T, T, CREAM, CREAM])); tub(m, s * .98, .6, T, 1.15, s + 3); } symAt(m, 'clothing', h + .6, -.6, 1.15); } },
  drinks: { name: 'Drinks shop', shop: true, make(m) { const w = 7, d = 6, h = 3.2, c = '#a9dccb', R = 3.62; wallBox(m, w, h, d, { c, t: 'planks', turn: true }); band(m, w, d, 0, .3, .06, '#3f8f84'); m.sheet((u, v) => { const a = lerp(PI, 0, u); return [cos(a) * R, h + sin(a) * 1.7, lerp(.45, -d - .3, v)]; }, 20, 4, { c: '#ff8a5a', t: 'stripe', uv: (u, v) => [v * 6.7, u * 5] }); for (const z of [-.06, -d + .06]) m.at(0, h - .02, z, () => { const s = new THREE.Shape(); s.moveTo(-3.46, 0); s.lineTo(3.46, 0); s.absellipse(0, 0, 3.46, 1.6, 0, PI, false); m.cut(s, .1, { c, t: 'planks', b: .01, cs: 20 }); }); m.tube(Array.from({ length: 15 }, (_, i) => { const a = PI * i / 14; return [cos(a) * R, h + sin(a) * 1.7, .45]; }), .1, { c: CREAM, n: 28, seg: 8 }); m.at(0, 3.42, .02, () => { m.at(0, .45, 0, () => { m.spin([[0, 0], [.62, 0], [.62, .06], [0, .06]], { c: CREAM, seg: 24 }); m.spin([[0, .061], [.5, .062]], { c: '#ffb63d', seg: 24 }); for (let i = 0; i < 8; i++) m.at(0, .07, 0, () => m.at(0, 0, .29, () => m.box(.12, .02, .26, { c: '#ffe08a', r: .01, taper: 1 })), i / 8 * TAU); }, 0, PI / 2); });
    // a serving hatch with stools instead of a second window
    door(m, 2.35, 1.1, 2.2, '#ff8a5a', CREAM); win(m, -1.05, 1.06, 4.1, 1.24, 'show-drinks', CREAM, { cols: 0 }); m.at(-1.05, .94, .32, () => m.box(4.4, .09, .62, { c: '#d9a066', t: 'planks', r: .03 })); for (let i = 0; i < 4; i++) m.at(-2.55 + i * 1.0, 0, .82, () => { m.spin([[0, 0], [.17, 0], [.17, .03], [.035, .06], [.03, .62], [.17, .64], [.19, .69], [.17, .74], [0, .75]], { c: i % 2 ? '#ffb63d' : '#ff8a5a', seg: 12 }); }); m.at(-1.05, 0, 0, () => awning(m, 4.5, 2.98, .06, 1.1, .42, ['#3f8f84', CREAM])); symAt(m, 'drinks', h + 1.62, -.9, 1.1); } },

  burger: { name: 'Burger place', make(m, r) { const w = 8.5, d = 8, h = 4.2, R = '#d8432f'; wallBox(m, w, h, d, { c: CREAM, r: .7, fine: true }); m.at(0, 0, -d / 2, () => { for (const [y, hh, c, o] of [[0, .4, '#5b6b7a', .05], [.95, .12, '#c9d3da', .05], [2.95, .12, '#c9d3da', .05], [3.12, .42, R, .06], [3.6, .12, '#c9d3da', .08], [h - .05, .22, R, .12]]) m.at(0, y, 0, () => m.box(w + o * 2, hh, d + o * 2, { c, r: .72, fine: true })); m.at(0, .4, 0, () => m.box(w + .02, .55, d + .02, { c: '#3f9c95', t: 'check', r: .7, fine: true })); }); for (const s of [-1, 1]) win(m, s * 2.55, 1.2, 2.5, 1.6, 'show-diner', '#c9d3da', { cols: 0 }); door(m, 0, 1.4, 2.5, R, '#c9d3da'); m.at(0, 0, 0, () => awning(m, 2.1, 2.98, .05, 1.3, .3, [R, CREAM])); for (const s of [-1, 1]) lampW(m, s * 1.02, 2.6, '#5b6b7a'); m.at(0, h + .15, -d / 2, () => m.box(w - .8, .1, d - .8, { c: '#b9aab8' })); m.at(0, h + .1, -.9, () => { m.spin([[0, 0], [1.15, 0], [1.15, .22], [1.05, .28], [0, .28]], { c: '#c9d3da', seg: 24 }); m.spin([[1.16, .06], [1.19, .11], [1.16, .16]], { c: '#fff0bd', t: 'glow', seg: 24 }); m.at(0, .28, 0, () => SYM.burger(m), 0, .12, 0, 1.3); }); } },
  pizza: { name: 'Pizzeria', make(m, r) { const w = 8.5, d = 8, h = 4.2, G = '#4a8a55'; wallBox(m, w, h, d, { c: '#d87a58', t: 'brick' }); band(m, w, d, 0, .4, .06, '#e6d6c4', { t: 'stone' }); gable(m, w, d, h, 1.7, .55, '#c4583c', { wall: '#d87a58', t: 'brick' }); m.at(2.9, h + .2, -2.4, () => { m.box(.9, 2.1, .9, { c: '#c96a4a', t: 'brick' }); m.at(0, 2.1, 0, () => m.box(1.1, .16, 1.1, { c: '#e6d6c4', t: 'stone' })); }); for (const s of [-1, 1]) { win(m, s * 2.65, .85, 2.2, 2.0, 'show-diner', CREAM, { arch: true, cols: 3 }); for (const q of [-1, 1]) m.at(s * 2.65 + q * 1.42, .85, .05, () => m.box(.42, 1.6, .06, { c: G, t: 'siding', r: .02 })); } door(m, 0, 1.4, 2.6, G, CREAM, { arch: true, t: 'planks' }); awning(m, 7.6, 3.55, .06, 1.35, .5, [G, CREAM, '#d8432f', CREAM]); tub(m, -1.15, .5, '#e6d6c4', 1.2, 2); tub(m, 1.15, .5, '#e6d6c4', 1.2, 5); m.at(0, h + 1.35, .05, () => { m.at(0, .2, -.35, () => m.box(1.5, .5, .9, { c: CREAM, r: .04 })); m.at(0, .62, -.3, () => SYM.pizza(m), 0, 0, 0, 1.3); }); } },
  taco: { name: 'Taco place', make(m, r) { const w = 8.5, d = 8, h = 4.2, c = '#f0a45a'; wallBox(m, w, h, d, { c, t: 'stucco', r: .3, fine: true, taper: .975 }); band(m, w, d, 0, .5, .07, '#3f9c95', { t: 'stucco', r: .12 }); m.at(0, h - .25, -.2, () => { const s = new THREE.Shape(); s.moveTo(-4.2, 0); s.lineTo(4.2, 0); s.lineTo(4.2, .5); s.quadraticCurveTo(3.6, .52, 3.45, .8); s.quadraticCurveTo(2.7, .82, 2.5, 1.12); s.quadraticCurveTo(1.7, 1.16, 1.4, 1.62); s.quadraticCurveTo(0, 2.05, -1.4, 1.62); s.quadraticCurveTo(-1.7, 1.16, -2.5, 1.12); s.quadraticCurveTo(-2.7, .82, -3.45, .8); s.quadraticCurveTo(-3.6, .52, -4.2, .5); s.lineTo(-4.2, 0); m.cut(s, .5, { c, t: 'stucco', b: .12, bs: 3 }); m.at(0, .02, .27, () => m.tube([[-4.1, .56, 0], [-3.5, .74, 0], [-2.6, 1.05, 0], [-1.5, 1.6, 0], [0, 1.86, 0], [1.5, 1.6, 0], [2.6, 1.05, 0], [3.5, .74, 0], [4.1, .56, 0]], .085, { c: '#d8432f', n: 44, seg: 7 })); }); for (let i = 0; i < 8; i++) m.at(-3.5 + i, 3.55, .1, () => m.cyl(.1, .5, { c: '#8a5a3c', t: 'bark', seg: 9 }), 0, PI / 2); door(m, 0, 1.4, 2.5, '#3f7fb0', '#d8432f', { arch: true, t: 'planks' }); for (const s of [-1, 1]) win(m, s * 2.6, 1.1, 1.9, 1.65, 'show-diner', '#3f7fb0', { arch: true, cols: 2, box: '#d8432f' });
    for (const [x, k] of [[-3.75, 1.15], [3.75, .9]]) m.at(x, 0, .75, () => { m.spin([[0, 0], [.3, 0], [.36, .36], [.3, .38], [0, .34]], { c: '#c96a4a', seg: 12 }); const g = { c: '#5a9e5c', seg: 10, t: 'slats' }; m.tube([[0, .3, 0], [0, .9, 0], [0, 1.62, 0]], (t) => .19 * (t > .85 ? sqrt(max(.02, 1 - ((t - .85) / .15) ** 2)) : 1), { ...g, n: 14 }); m.tube([[.05, .75, 0], [.38, .8, 0], [.42, 1.0, 0], [.42, 1.3, 0]], (t) => .11 * (t > .85 ? sqrt(max(.02, 1 - ((t - .85) / .15) ** 2)) : 1), { ...g, n: 14 }); m.tube([[-.05, .95, 0], [-.33, 1.0, 0], [-.36, 1.15, 0], [-.36, 1.38, 0]], (t) => .1 * (t > .85 ? sqrt(max(.02, 1 - ((t - .85) / .15) ** 2)) : 1), { ...g, n: 14 }); m.at(0, 1.66, 0, () => m.puff(.1, .07, .1, { c: '#ff7aa0', nu: 8, nv: 5 })); }, 0, 0, 0, k);
    m.tube([[-4.1, 3.05, .9], [-2, 2.72, 1.0], [0, 2.98, 1.05], [2, 2.72, 1.0], [4.1, 3.05, .9]], .012, { c: CREAM, n: 24, seg: 4 }); for (let i = 0; i < 17; i++) { const t = i / 16, x = lerp(-4, 4, t), y = 2.86 + .13 * cos(t * 4 * PI); m.at(x, y, 1.0, () => m.sheet((u, v) => [lerp(-.2, .2, u), -v * .38 + (v > .9 ? sin(u * PI * 3) ** 2 * .06 : 0), .03 * sin(v * 3)], 6, 2, { c: BRIGHT[i % 7] })); } for (const s of [-1, 1]) m.tube([[s * 4.1, 0, .9], [s * 4.1, 3.1, .9]], .05, { c: '#8a5a3c', n: 1, seg: 7 }); m.at(0, h + 1.5, -.3, () => { m.box(1.5, .3, .8, { c: '#3f9c95', r: .05 }); m.at(0, .34, 0, () => SYM.taco(m), 0, 0, 0, 1.3); }); m.at(0, h - .02, -d / 2 - .3, () => m.box(w - .9, .08, d - 1.2, { c: '#c98a5a' })); } },
  noodles: { name: 'Noodle house', make(m, r) { const w = 8.5, d = 8, h = 4.2, R = '#c23b30', K = '#2f6b68'; wallBox(m, w, h, d, { c: '#fbeed6', t: 'stucco' }); band(m, w, d, 0, .45, .08, '#8a7a92', { t: 'stone' }); for (const x of [-4.1, -1.45, 1.45, 4.1]) post(m, x, .25, h - .15, .15, R, '#8a7a92'); m.at(0, h - .45, .1, () => m.box(w + .5, .22, .3, { c: R, r: .03 })); m.at(0, 2.88, .06, () => m.box(w - .1, .14, .14, { c: R, r: .03 }));
    const roof = (y, W, D, rise, zc, c, t0) => { for (const [ry, a, b] of [[0, W, D], [PI / 2, D, W], [PI, W, D], [-PI / 2, D, W]]) m.at(0, y, zc, () => m.sheet((u, v) => { const k = lerp(1, t0, v), x = (u - .5) * 2, lift = .42 * (abs(x) ** 3) * (1 - v) ** 2; return [x * a * k, rise * (v ** 1.45) + lift, b * k]; }, 14, 6, { c, t: 'shingle', uv: (u, v) => [(u - .5) * 2 * a * lerp(1, t0, v) / 1.8, v * hypot(rise, b * (1 - t0)) / 1.8] }), ry); for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) m.tube(Array.from({ length: 7 }, (_, i) => { const v = i / 6, k = lerp(1.01, t0, v); return [sx * W * k, y + rise * v ** 1.45 + .42 * (1 - v) ** 2 + .03, zc + sz * D * k]; }), .085, { c: BRASS, n: 14, seg: 6 }); for (const [ry, a, b] of [[0, W, D], [PI / 2, D, W], [PI, W, D], [-PI / 2, D, W]]) m.at(0, y, zc, () => m.tube(Array.from({ length: 13 }, (_, i) => { const x = i / 6 - 1; return [x * a, .42 * abs(x) ** 3, b]; }), .07, { c: R, n: 24, seg: 6 }), ry); };
    roof(h - .08, 5.1, 4.95, 1.15, -d / 2, K, .52); m.at(0, h + .9, -d / 2, () => m.box(4.6, .95, 4.4, { c: '#fbeed6', t: 'stucco', r: .05 })); for (let i = 0; i < 5; i++) m.at(-1.76 + i * .88, h + 1.12, -d / 2 + 2.21, () => pane(m, .66, .5, 'glass')); roof(h + 1.7, 3.1, 3.0, 1.0, -d / 2, K, .3); door(m, 0, 1.5, 2.5, R, '#5b3f58', { t: 'planks' }); for (const s of [-1, 1]) { m.at(s * 2.78, .95, .02, () => { m.at(0, 0, .015, () => pane(m, 2.1, 1.7, 'show-diner')); ring(m, 2.1, 1.7, .09, .16, '#5b3f58'); for (let i = 1; i < 4; i++) m.at(-1.05 + i * .525, 0, .05, () => m.box(.05, 1.7, .05, { c: '#5b3f58', r: .01 })); for (const y of [.42, 1.2]) m.at(0, y, .05, () => m.box(2.1, .05, .05, { c: '#5b3f58', r: .01 })); }); m.at(s * 1.45, 2.6, .95, () => { m.tube([[0, .75, -.6], [0, .72, 0], [0, .42, 0]], .015, { c: IRON, n: 6, seg: 4 }); m.spin([[0, -.34], [.12, -.33], [.14, -.27], [.27, -.12], [.31, .04], [.27, .2], [.14, .35], [.12, .41], [0, .42]], { c: '#e8402f', seg: 14, crease: -1, wave: (a) => 1 + .02 * cos(a * 14) }); for (const y of [-.33, .36]) m.at(0, y, 0, () => m.cyl(.13, .07, { c: BRASS, seg: 12 })); for (let k = 0; k < 5; k++) m.tube([[sin(k * 1.25) * .05, -.33, cos(k * 1.25) * .05], [sin(k * 1.25) * .07, -.6, cos(k * 1.25) * .07]], .014, { c: '#ffd04a', n: 1, seg: 4 }); }); } for (let i = 0; i < 4; i++) m.at(-.57 + i * .38, 2.5, .12, () => m.sheet((u, v) => [lerp(-.18, .18, u), -v * .62, .02 * sin(v * 4 + i)], 2, 4, { c: '#33526e' })); m.at(0, h + .55, -.55, () => { m.box(1.5, .22, 1.2, { c: R, r: .05 }); m.at(0, .22, 0, () => SYM.noodles(m), 0, .1, 0, 1.25); }); } },
  salad: { name: 'Salad garden', make(m, r) { const w = 8.5, d = 8, h = 4.2, G = '#5a9e6a', W = '#e6b57a'; wallBox(m, w, h - .7, d, { c: W, t: 'planks' }); band(m, w, d, 0, .4, .06, '#d9cbd0', { t: 'stone' }); band(m, w, d, h - .78, .2, .14, CREAM);
    // a glasshouse on top
    m.at(0, h - .58, -d / 2, () => { for (const s of [-1, 1]) { m.sheet((u, v) => [s * lerp(3.7, .05, v), 1.75 * v + .55, lerp(-3.4, 3.4, u)], 6, 1, { c: '#ffffff', t: 'glass', uv: (u, v) => [u * 3, v] }); m.sheet((u, v) => [s * 3.7, v * .58, lerp(-3.4, 3.4, u)], 2, 1, { t: 'glass', uv: (u, v) => [u * 3, v] }); for (let i = 0; i <= 6; i++) { const z = -3.4 + i * 6.8 / 6; m.tube([[s * 3.72, 0, z], [s * 3.72, .57, z], [s * .02, 2.33, z]], .045, { c: CREAM, n: 8, seg: 5, tension: 0 }); } m.tube([[s * 3.72, .57, -3.4], [s * 3.72, .57, 3.4]], .05, { c: CREAM, n: 1, seg: 6 }); m.tube([[s * 1.86, 1.46, -3.4], [s * 1.86, 1.46, 3.4]], .035, { c: CREAM, n: 1, seg: 5 }); } for (const z of [-3.41, 3.41]) m.sheet((u, v) => { const x = lerp(-3.7, 3.7, u), top = .55 + 1.75 * (1 - abs(x) / 3.7); return [x, v * top, z]; }, 12, 1, { t: 'glass', uv: (u, v) => [u * 2, v] }); for (const x of [-1.85, 0, 1.85]) m.tube([[x, 0, 3.44], [x, .55 + 1.75 * (1 - abs(x) / 3.7), 3.44]], .04, { c: CREAM, n: 1, seg: 5 }); m.tube([[0, 2.34, -3.5], [0, 2.34, 3.5]], .07, { c: CREAM, n: 1, seg: 6 }); });
    door(m, 0, 1.4, 2.4, G, CREAM); for (const s of [-1, 1]) { win(m, s * 2.6, .95, 2.4, 1.55, 'show-diner', CREAM, { cols: 3, box: G }); m.at(s * 4.12, 1.7, .1, () => { for (let i = 0; i < 6; i++) m.at(0, i * .34 - 1.4, 0, () => m.puff(.26, .24, .2, { c: ['#74bb5c', '#86ca68', '#66b05c'][i % 3], t: 'leaf', nu: 10, nv: 7, seed: i + s, lump: .15 })); }); } awning(m, 7.4, 3.3, .06, 1.25, .42, [G, G, '#cdeaa0', '#cdeaa0']); m.at(0, h - .5, -.2, () => { m.box(1.7, .5, 1.0, { c: G, r: .06 }); m.at(0, .5, .05, () => SYM.salad(m), 0, .1, 0, 1.25); }); } },
};
for (const k in BLD) { const b = BLD[k]; b.w = b.shop ? 7 : 8.5; b.d = b.shop ? 6 : 8; b.key = k; }

/* ---------- In the background. "parts" are the pieces that move: place(i, t, o) sets where copy i is at time t. ---------- */
const STEEL = '#e9eef2', flagOn = (m, x, y, z, c, k = 1) => { m.tube([[x, y, z], [x, y + 1.1 * k, z]], .035 * k, { c: CREAM, n: 1, seg: 5 }); m.sheet((u, v) => [x + u * .9 * k, y + (1.05 - v * .45 * (1 - u * .7) - u * .1) * k, z + .1 * k * sin(u * 5)], 6, 2, { c }); };
const crown = (m, y, bits, cs) => bits.forEach(([x, dy, z, R], i) => m.at(x, y + dy, z, () => m.puff(R, R * .88, R, { c: (p) => mixc(cs[i % cs.length], '#2f6a5a', clamp(.3 - (dy + p[1]) * .3) * .42), t: 'leaf', nu: 18, nv: 12, lump: .065, seed: i * 1.7 + bits.length })));
const trunk = (m, h, R, c = '#8a5d3f') => m.spin([[R * 1.7, 0], [R * 1.15, .16], [R, .5], [R * .8, h]], { c, t: 'bark', seg: 9, sh: low(.5) });
const horse = (m, c) => { const mane = '#fffaf0', H = { c, lump: 0 }; m.puff(.24, .27, .52, { ...H, nu: 14, nv: 9 }); m.tube([[0, .08, .34], [0, .36, .52], [0, .62, .62]], (t) => lerp(.2, .12, t), { c, n: 8, seg: 9 }); m.at(0, .68, .74, () => m.puff(.105, .115, .24, { ...H, nu: 10, nv: 8 }), 0, .42); for (const s of [-1, 1]) { m.at(s * .06, .84, .6, () => m.spin([[.045, 0], [0, .13]], { c, seg: 6 })); m.at(s * .1, .73, .7, () => m.ball(.022, { c: '#2a2030', n: 4, seg: 6 })); m.tube([[s * .13, -.12, .36], [s * .14, -.34, .58], [s * .14, -.58, .44]], (t) => lerp(.085, .045, t), { c, n: 6, seg: 7 }); m.tube([[s * .13, -.12, -.36], [s * .14, -.38, -.34], [s * .14, -.62, -.6]], (t) => lerp(.1, .045, t), { c, n: 6, seg: 7 }); m.at(s * .14, -.61, .44, () => m.ball(.055, { c: BRASS, n: 4, seg: 6 })); m.at(s * .14, -.65, -.61, () => m.ball(.055, { c: BRASS, n: 4, seg: 6 })); } m.tube([[0, .84, .56], [0, .74, .42], [0, .5, .36], [0, .3, .26]], (t) => .075 * (1 - t * .3), { c: mane, n: 8, seg: 6 }); m.tube([[0, .12, -.5], [0, .16, -.72], [0, -.1, -.84], [0, -.36, -.78]], (t) => .08 * sin(PI * clamp(t * .85 + .12)), { c: mane, n: 10, seg: 7 }); m.at(0, .24, -.04, () => m.puff(.2, .06, .22, { c: '#c23b50', lump: 0, nu: 10, nv: 6 })); m.sheet((u, v) => { const a = lerp(-1.75, 1.75, u); return [sin(a) * .255, cos(a) * .285, lerp(-.2, .14, v)]; }, 10, 1, { c: '#4d7fc0' }); };
const FAR = {
  oak: { name: 'Shade tree', tree: true, make(m, r) { const g = pick(r, [['#74bb5c', '#86ca68', '#69b058'], ['#86ca68', '#9ad472', '#78bd60'], ['#62b068', '#74bd70', '#58a462']]), h = 2 + r() * .5; trunk(m, h + .6, .17); for (const s of [-1, 1]) m.tube([[0, h - .4, 0], [s * .35, h + .1, .1 * s], [s * .75, h + .5, .2]], (t) => .09 * (1 - t * .5), { c: '#8a5d3f', t: 'bark', n: 6, seg: 6 }); crown(m, h + 1.1, [[0, .35, 0, 1.25], [.85, -.12, .25, .85], [-.85, -.05, .2, .9], [.1, -.15, .85, .8], [-.1, -.1, -.8, .85], [.2, 1.1, .05, .78]], g); } },
  pine: { name: 'Pine', tree: true, make(m, r) { const c = pick(r, ['#4fa36f', '#5ab07a', '#459766']); trunk(m, 1.1, .15); for (let i = 0; i < 4; i++) { const R = 1.35 - i * .29, y = .85 + i * .92; m.spin([[R * .55, y + .16], [R, y], [R * .96, y + .1], [R * .5, y + .72], [R * .1, y + 1.35], [0, y + 1.4]], { c: mixc(c, '#8fd08a', i * .07), t: 'leaf', seg: 16, wave: (a, yy) => (yy < y + .12 ? 1 + .07 * cos(a * 8) : 1) }); } } },
  blossom: { name: 'Blossom tree', tree: true, make(m, r) { const h = 1.8; m.tube([[0, 0, 0], [.08, .7, 0], [-.06, 1.4, .05], [.05, h + .8, 0]], (t) => lerp(.2, .1, t), { c: '#7a5566', t: 'bark', n: 10, seg: 8 }); for (const s of [-1, 1]) m.tube([[0, h - .3, 0], [s * .5, h + .2, .1], [s * .9, h + .5, .15 * s]], (t) => .08 * (1 - t * .5), { c: '#7a5566', t: 'bark', n: 6, seg: 6 }); const cs = ['#ffb3cd', '#ffc6da', '#ffa2c2']; [[0, 1.45, 0, 1.0], [.85, .95, .2, .8], [-.85, 1.0, .1, .85], [.1, .85, .75, .72], [-.05, .95, -.75, .75], [.3, 2.05, 0, .6]].forEach(([x, y, z, R], i) => m.at(x, h + y - .3, z, () => m.puff(R, R * .82, R, { c: (p) => mixc(cs[i % 3], '#b06a9a', clamp(.3 - p[1] * .5) * .5), t: 'leaf', nu: 14, nv: 10, lump: .1, seed: i * 2 }))); } },
  bush: { name: 'Bushes', tree: true, make(m, r) { const cs = ['#74bb5c', '#86ca68', '#66b05c']; [[0, .42, 0, .55], [.6, .3, .1, .42], [-.62, .33, .05, .45], [.2, .28, .42, .36]].forEach(([x, y, z, R], i) => m.at(x, y, z, () => m.puff(R, R * .85, R, { c: (p) => mixc(cs[i % 3], '#2f6a5a', clamp(.2 - p[1]) * .5), t: 'leaf', nu: 13, nv: 9, lump: .1, seed: i + 1 }))); const q = rng(3); for (let i = 0; i < 9; i++) m.at((q() - .5) * 1.5, .5 + q() * .32, .35 + q() * .2, () => m.ball(.06, { c: pick(q, ['#ff9ab0', '#ffd04a', '#fffaf0']), n: 4, seg: 7 })); } },
  bed: { name: 'Flower bed', tree: true, make(m, r) { const c = pick(r, ['#e8506a', '#ffb63d', '#b07ad0']); m.at(0, 0, 0, () => { m.spin([[1.5, 0], [1.55, .1], [1.5, .22], [1.36, .22], [1.34, .12]], { c: '#e9dcc6', t: 'stone', seg: 22 }); m.spin([[1.36, .16], [.9, .42], [0, .5]], { c, t: 'bloom', seg: 22, crease: -1 }); m.at(0, .4, 0, () => m.puff(.62, .5, .62, { c: pale(c, .4), t: 'bloom', nu: 14, nv: 9, lump: .06 })); }, 0, 0, 0, [1, 1, .62]); } },
  carousel: { name: 'Carousel', ride: true, r: 5.4, make(m) { const R = 5; m.spin([[0, 0], [R + .3, 0], [R + .3, .2], [R + .12, .22], [R + .12, .42], [0, .42]], { c: '#d9cbd0', t: 'stone', seg: 40 }); m.spin([[R + .13, .24], [R + .16, .3], [R + .13, .36]], { c: BRASS, seg: 40 }); m.spin([[1.15, .42], [1.2, .7], [1.02, .85], [1.02, 3.9], [1.3, 4.1]], { c: '#fff1e0', seg: 20 }); for (let i = 0; i < 8; i++) m.at(0, 0, 0, () => m.at(0, 1.2, 1.03, () => { pane(m, .62, 1.9, 'glass', { arch: true }); ring(m, .62, 1.9, .05, .08, BRASS, true); }), i / 8 * TAU);
      for (let i = 0; i < 16; i++) { const t0 = i / 16 * TAU, t1 = (i + 1) / 16 * TAU, c = i % 2 ? CREAM : '#e8506a'; m.sheet((u, v) => { const t = lerp(t0, t1, u), Q = lerp(R + .25, .2, v); return [sin(t) * Q, 4.55 + 2.1 * v ** 1.35 - .08 * sin(u * PI) * (1 - v), cos(t) * Q]; }, 3, 7, { c }); m.sheet((u, v) => { const t = lerp(t0, t1, u), k = sin(u * PI); return [sin(t) * (R + .27), 4.56 - v * (.35 + .28 * k), cos(t) * (R + .27)]; }, 6, 1, { c: i % 2 ? '#3f9c95' : BRASS }); m.at(sin(t0) * (R + .32), 4.6, cos(t0) * (R + .32), () => m.ball(.12, { c: '#fff0bd', t: 'glow', n: 5, seg: 8 })); } m.spin([[.25, 6.6], [.42, 6.7], [.3, 6.95], [.12, 7.1], [.2, 7.3], [0, 7.55]], { c: BRASS, seg: 12 }); flagOn(m, 0, 7.4, 0, '#4d7fc0', .9); },
    parts: [{ n: 16, make: (m) => { horse(m, '#ffffff'); }, cols: ['#fff6e6', '#c48a55', '#b8c4d0', '#ffd9b0'], place: (i, t, o) => { const a = -t * .42 + (i >> 1) / 8 * TAU + (i % 2 ? .3 : 0), R = i % 2 ? 2.6 : 4.1; o.position.set(sin(a) * R, 1.75 + .28 * sin(t * 1.9 + i * 1.3), cos(a) * R); o.rotation.set(0, a - PI / 2, 0); } }, { n: 16, make: (m) => { m.tube([[0, .42, 0], [0, 4.5, 0]], .035, { c: '#ffffff', n: 1, seg: 6 }); }, cols: [BRASS], place: (i, t, o) => { const a = -t * .42 + (i >> 1) / 8 * TAU + (i % 2 ? .3 : 0), R = i % 2 ? 2.6 : 4.1; o.position.set(sin(a) * R, 0, cos(a) * R); o.rotation.set(0, 0, 0); } }] },
  ferris: { name: 'Ferris wheel', ride: true, r: 15, make(m) { const H = 15.5, c = '#f3f0ea'; m.box(16, .5, 9, { c: '#d9cbd0', t: 'stone', r: .1 }); for (const z of [-2.1, 2.1]) for (const x of [-6, 6]) m.tube([[x, .4, z * 1.7], [x * .5, H * .52, z * 1.25], [0, H, z * .9]], .3, { c: '#4d7fc0', n: 6, seg: 8 }); for (const z of [-2.7, 2.7]) for (const y of [4.2, 8.6]) { const k = 1 - y / H; m.tube([[-6 * k, y, z * (1 + .1 * k)], [6 * k, y, z * (1 + .1 * k)]], .14, { c: '#4d7fc0', n: 1, seg: 6 }); } m.at(0, H, -2.3, () => m.cyl(.42, 4.6, { c: BRASS, seg: 14 }), 0, PI / 2); m.at(0, 0, 4.9, () => { m.box(5, .7, 1.4, { c: '#e8503a', r: .08 }); for (const x of [-2.2, 2.2]) m.tube([[x, .7, 0], [x, 2.8, 0]], .07, { c: CREAM, n: 1, seg: 7 }); awning(m, 4.8, 3.0, -.8, 1.6, .4, ['#e8503a', CREAM]); }); },
    parts: [{ n: 1, make: (m) => { const R = 13; for (const z of [-1.1, 1.1]) { for (const [q, w, c] of [[R, .2, '#fffaf0'], [R - 1.3, .13, '#ffd04a']]) m.tube(Array.from({ length: 48 }, (_, i) => [sin(i / 48 * TAU) * q, cos(i / 48 * TAU) * q, z]), w, { c, closed: true, n: 96, seg: 7 }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = (i + .5) / 16 * TAU; m.tube([[0, 0, z * .9], [sin(a) * R, cos(a) * R, z]], .085, { c: i % 2 ? '#e8503a' : '#fffaf0', n: 1, seg: 6 }); m.tube([[sin(a) * R, cos(a) * R, z], [sin(b) * (R - 1.3), cos(b) * (R - 1.3), z], [sin(a + TAU / 16) * R, cos(a + TAU / 16) * R, z]], .06, { c: '#fffaf0', n: 2, seg: 5, tension: 0 }); m.at(sin(b) * R, cos(b) * R, z * 1.12, () => m.ball(.2, { c: '#fff0bd', t: 'glow', n: 5, seg: 8 })); } m.at(0, 0, z * 1.35, () => { m.cut(starS(12, 2.1, 1.3), .2, { c: '#ffd04a', b: .05 }); m.at(0, 0, z > 0 ? .13 : -.13, () => m.cut(starS(5, .9, .4), .12, { c: '#e8503a', b: .03 })); }); } for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; m.tube([[sin(a) * R, cos(a) * R, -1.1], [sin(a) * R, cos(a) * R, 1.1]], .09, { c: '#d9cbd0', n: 1, seg: 6 }); } }, cols: ['#ffffff'], place: (i, t, o) => { o.position.set(0, 15.5, 0); o.rotation.set(0, 0, -t * .13); } }, { n: 16, cols: BRIGHT, make: (m) => { m.tube([[0, 0, 0], [0, -.55, 0]], .06, { c: '#ffffff', n: 1, seg: 5 }); m.at(0, -2.35, 0, () => { m.spin([[0, 0], [.6, .05], [.85, .3], [.88, .8], [.84, .84], [.7, .84], [.7, .4], [0, .35]], { c: '#ffffff', seg: 14 }); for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + .78; m.tube([[sin(a) * .8, .8, cos(a) * .8], [sin(a) * .8, 1.6, cos(a) * .8]], .05, { c: '#ffffff', n: 1, seg: 5 }); } m.spin([[1.0, 1.55], [.98, 1.64], [.5, 1.9], [.1, 2.02], [0, 2.02]], { c: '#ffffff', seg: 14 }); }); }, place: (i, t, o) => { const a = t * .13 + i / 16 * TAU; o.position.set(sin(a) * 13, 15.5 + cos(a) * 13, 0); o.rotation.set(0, 0, .05 * sin(t * .8 + i)); } }] },
  coaster: { name: 'Roller coaster', ride: true, r: 20, track: null, get path() { if (this.track) return this.track; const p = [[-17, 2.2, 8], [-8, 2.0, 10], [2, 2.4, 9.5], [9, 6.5, 8.4], [14.5, 13.5, 4.5], [16.5, 16, -2], [13, 11.5, -7.5], [6.5, 3.4, -8.6], [-.5, 6.8, -6], [-5.5, 11.2, -3.5], [-10.5, 7.2, -4.2], [-13.5, 3, -8.4], [-18, 5.6, -7.6], [-20.5, 7.6, -1], [-20, 4.2, 5]]; return (this.track = new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q)), true, 'catmullrom', .5)); },
    make(m) { const cv = this.path, n = 150, up = new THREE.Vector3(0, 1, 0), P = cv.getSpacedPoints(n), side = P.map((p, i) => { const T = cv.getTangentAt((i % n) / n), a = cv.getTangentAt(((i + 2) % n) / n), bank = clamp(T.clone().cross(a).y * 5.5, -.75, .75), s = up.clone().cross(T).normalize(); return s.applyAxisAngle(T, -bank); }); for (const s of [-1, 1]) m.tube(P.slice(0, n).map((p, i) => [p.x + side[i].x * .55 * s, p.y + side[i].y * .55 * s, p.z + side[i].z * .55 * s]), .11, { c: '#e8503a', closed: true, n: 300, seg: 6 }); m.tube(P.slice(0, n).map((p, i) => [p.x, p.y - .5, p.z]), .2, { c: '#c43a2a', closed: true, n: 220, seg: 7 }); for (let i = 0; i < n; i++) { const p = P[i], d = side[i]; m.tube([[p.x - d.x * .6, p.y - d.y * .6, p.z - d.z * .6], [p.x, p.y - .42, p.z], [p.x + d.x * .6, p.y + d.y * .6, p.z + d.z * .6]], .055, { c: '#fffaf0', n: 2, seg: 4, tension: 0 }); if (i % 5 === 0) { const h = p.y - .6; m.tube([[p.x, h, p.z], [p.x, 0, p.z]], .15, { c: '#fffaf0', n: 1, seg: 7 }); if (h > 4) { const q = norm([d.x, 0, d.z]); for (const s of [-1, 1]) { m.tube([[p.x, h - .8, p.z], [p.x + q[0] * s * h * .2, 0, p.z + q[2] * s * h * .2]], .11, { c: '#fffaf0', n: 1, seg: 6 }); } for (let y = 3; y < h - 1; y += 3) { const k = (h - .8 - y) / (h - .8) * h * .2; m.tube([[p.x - q[0] * k, y, p.z - q[2] * k], [p.x + q[0] * k, y, p.z + q[2] * k]], .07, { c: '#fffaf0', n: 1, seg: 5 }); } } } } m.at(-7.5, 0, 10, () => { m.box(9, 1.3, 3.6, { c: '#d9cbd0', t: 'stone', r: .06 }); for (const x of [-4, 0, 4]) for (const z of [-1.6, 1.6]) m.tube([[x, 1.3, z], [x, 4.4, z]], .1, { c: CREAM, n: 1, seg: 7 }); gable(m, 9, 3.4, 4.4, 1.1, .5, '#4d7fc0', { wall: CREAM }); }); this.side = side; this.P = P; },
    parts: [{ n: 6, cols: ['#ffd04a', '#3f9c95', '#3f9c95', '#3f9c95', '#3f9c95', '#3f9c95'], make: (m) => { m.at(0, .16, 0, () => { m.box(1.0, .42, 1.5, { c: '#ffffff', r: .14, fine: true }); m.at(0, .3, -.62, () => m.box(.9, .62, .16, { c: '#dddddd', r: .07 })); m.at(0, .3, -.02, () => m.box(.9, .5, .14, { c: '#dddddd', r: .06 })); for (const s of [-1, 1]) for (const z of [-.36, .3]) m.at(s * .23, .52, z, () => { m.puff(.14, .22, .12, { c: '#ff9a7a', nu: 8, nv: 6, lump: 0 }); m.at(0, .34, 0, () => m.ball(.12, { c: '#ffd2b0', n: 5, seg: 8 })); for (const q of [-1, 1]) m.tube([[q * .1, .08, 0], [q * .2, .42, .04], [q * .2, .62, .02]], .035, { c: '#ffd2b0', n: 5, seg: 5 }); }); }); }, place(i, t, o) { const F = FAR.coaster, cv = F.path, L = F.len ||= cv.getLength(); if (!F.lut) { let e = 0, u = 0; const lut = [0]; while (u < 1) { const y = cv.getPointAt(u % 1).y, T = cv.getTangentAt(u % 1).y; const v = T > .12 && y < 15.6 && u < .42 ? 4.2 : max(3.4, sqrt(max(0, 2 * 7.2 * (16.8 - y)))); u += v * .1 / L; lut.push(min(1, u)); } F.lut = lut; } const T0 = (F.lut.length - 1) * .1, q = ((t % T0) + T0) % T0 / .1, k = floor(q), u = ((lerp(F.lut[k], F.lut[min(F.lut.length - 1, k + 1)], q - k) - i * 1.72 / L) % 1 + 1) % 1, p = cv.getPointAt(u), f = cv.getTangentAt(u), a = cv.getTangentAt((u + .013) % 1), s = new THREE.Vector3(0, 1, 0).cross(f).normalize().applyAxisAngle(f, -clamp(f.clone().cross(a).y * 5.5, -.75, .75)), up = f.clone().cross(s); o.position.copy(p); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, up, f)); } }] },
  swings: { name: 'Swing ride', ride: true, r: 7, make(m) { m.spin([[0, 0], [3.4, 0], [3.4, .35], [3.2, .4], [0, .4]], { c: '#d9cbd0', t: 'stone', seg: 32 }); m.spin([[1.2, .4], [1.25, 1.2], [.7, 1.8], [.62, 8.6], [.9, 9]], { c: '#8a62b8', seg: 16 }); for (let i = 0; i < 4; i++) m.spin([[.66, 2.4 + i * 1.6], [.8, 2.5 + i * 1.6], [.8, 2.8 + i * 1.6], [.66, 2.9 + i * 1.6]], { c: BRASS, seg: 16 }); },
    parts: [{ n: 1, cols: ['#ffffff'], make: (m) => { for (let i = 0; i < 12; i++) { const t0 = i / 12 * TAU, t1 = (i + 1) / 12 * TAU; m.sheet((u, v) => { const t = lerp(t0, t1, u), Q = lerp(4.3, .3, v); return [sin(t) * Q, 1.6 * v ** 1.2, cos(t) * Q]; }, 3, 5, { c: i % 2 ? '#fffaf0' : '#ffb63d' }); m.sheet((u, v) => { const t = lerp(t0, t1, u); return [sin(t) * 4.32, -v * (.3 + .25 * sin(u * PI)), cos(t) * 4.32]; }, 5, 1, { c: i % 2 ? '#8a62b8' : '#e8506a' }); m.at(sin(t0) * 4.36, .05, cos(t0) * 4.36, () => m.ball(.12, { c: '#fff0bd', t: 'glow', n: 5, seg: 8 })); } m.spin([[.4, 1.55], [.55, 1.7], [.2, 2.0], [0, 2.4]], { c: BRASS, seg: 12 }); m.spin([[.3, -.05], [4.2, -.05]], { c: '#e6d6c4', seg: 24 }); }, place: (i, t, o) => { o.position.set(0, 9, 0); o.rotation.set(0, t * .8, 0); } }, { n: 16, cols: BRIGHT, make: (m) => { for (const x of [-.22, .22]) for (const z of [-.16, .16]) m.tube([[x * .3, 0, 0], [x, -4.4, z]], .016, { c: '#f0ead8', n: 1, seg: 4 }); m.at(0, -4.75, 0, () => { m.box(.5, .1, .42, { c: '#ffd04a', r: .03 }); m.at(0, .1, -.19, () => m.box(.5, .5, .06, { c: '#ffd04a', r: .02 })); m.at(0, .32, 0, () => { m.puff(.17, .26, .13, { c: '#ffffff', nu: 8, nv: 6, lump: 0 }); m.at(0, .38, 0, () => m.ball(.13, { c: '#f0c09a', n: 5, seg: 8 })); for (const s of [-1, 1]) m.tube([[s * .09, -.2, .05], [s * .1, -.2, .32], [s * .1, -.55, .36]], .06, { c: '#c0c8e0', n: 6, seg: 6 }); }); }); }, place: (i, t, o) => { const a = t * .8 + i / 16 * TAU, R = i % 2 ? 4 : 3; o.position.set(sin(a) * R, 8.9, cos(a) * R); o.rotation.set(0, a, 0); o.rotateX(-.52 + .03 * sin(t * 2 + i)); o.rotateY(PI / 2 * 1); o.rotation.order = 'XYZ'; } }] },
  drop: { name: 'Drop tower', ride: true, r: 4, make(m) { m.spin([[0, 0], [3.2, 0], [3.2, .4], [0, .4]], { c: '#d9cbd0', t: 'stone', seg: 28 }); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .78, x = sin(a) * .85, z = cos(a) * .85, b = a + TAU / 4, x2 = sin(b) * .85, z2 = cos(b) * .85; m.tube([[x, 0, z], [x, 24, z]], .16, { c: '#3f9c95', n: 1, seg: 7 }); for (let k = 0; k < 12; k++) m.tube([[x, k * 2, z], [x2, k * 2 + 2, z2]], .07, { c: '#fffaf0', n: 1, seg: 5 }); } m.at(0, 24, 0, () => { m.spin([[0, 0], [1.7, 0], [1.75, .2], [1.5, .8], [.6, 1.8], [.1, 2.8], [0, 2.8]], { c: '#e8503a', seg: 16 }); flagOn(m, 0, 2.7, 0, '#ffd04a', 1.3); }); },
    parts: [{ n: 1, cols: ['#ffffff'], make: (m) => { m.spin([[1.25, 0], [1.9, 0], [2, .15], [2, .5], [1.9, .6], [1.25, .6]], { c: '#ffd04a', seg: 24 }); for (let i = 0; i < 12; i++) m.at(0, 0, 0, () => m.at(0, .1, 2.1, () => { m.box(.55, .12, .5, { c: '#e8503a', r: .03 }); m.at(0, .1, -.2, () => m.box(.55, .95, .12, { c: '#e8503a', r: .04 })); m.at(0, .38, .02, () => { m.puff(.16, .26, .13, { c: BRIGHT[(i * 3) % 7], nu: 8, nv: 6, lump: 0 }); m.at(0, .38, 0, () => m.ball(.13, { c: i % 3 ? '#e8b890' : '#8a5a3c', n: 5, seg: 8 })); }); }), i / 12 * TAU); }, place: (i, t, o) => { const T = 15, q = ((t + 5) % T) / T, y = q < .45 ? lerp(1, 21.4, smoothstep(0, .45, q)) : q < .58 ? 21.4 : q < .7 ? 21.4 - 20.4 * min(1, ((q - .58) / .1) ** 2) * (q < .68 ? 1 : 1) : 1; o.position.set(0, max(1, y), 0); o.rotation.set(0, 0, 0); } }] },
  tent: { name: 'Big top', ride: true, r: 9, make(m) { const R = 8.5, N = 20; for (let i = 0; i < N; i++) { const t0 = i / N * TAU, t1 = (i + 1) / N * TAU, c = i % 2 ? CREAM : '#e8503a'; m.sheet((u, v) => { const t = lerp(t0, t1, u), Q = R * (1 - .04 * sin(u * PI)); return [sin(t) * Q * lerp(1.05, 1, v), v * 3.4, cos(t) * Q * lerp(1.05, 1, v)]; }, 2, 1, { c }); m.sheet((u, v) => { const t = lerp(t0, t1, u), Q = lerp(R + .5, .15, v ** .8); return [sin(t) * Q, 3.3 + 6.2 * v ** 1.75 - .14 * sin(u * PI) * (1 - v), cos(t) * Q]; }, 2, 9, { c }); m.sheet((u, v) => { const t = lerp(t0, t1, u); return [sin(t) * (R + .53), 3.32 - v * (.4 + .35 * sin(u * PI)), cos(t) * (R + .53)]; }, 5, 1, { c: i % 2 ? '#4d7fc0' : '#ffd04a' }); if (i % 2 === 0) m.tube([[sin(t0) * (R + .5), 3.3, cos(t0) * (R + .5)], [sin(t0) * (R + 2.6), 0, cos(t0) * (R + 2.6)]], .03, { c: CREAM, n: 1, seg: 4 }); } m.at(0, 9.4, 0, () => { m.ball(.35, { c: BRASS, n: 6, seg: 12 }); flagOn(m, 0, .3, 0, '#4d7fc0', 1.8); }); m.at(0, 0, R + .32, () => { for (const s of [-1, 1]) m.sheet((u, v) => [s * lerp(.2 + v * 0 + .9 * (1 - v) ** 1.5, 1.7, u), v * 2.9, .1 + .08 * sin(u * 9)], 8, 6, { c: '#c43a2a' }); m.at(0, 0, 0, () => m.sheet((u, v) => [lerp(-1.4, 1.4, u), v * 2.7, .02], 1, 1, { c: '#4a2a44' })); m.at(0, 2.85, .12, () => { m.box(4, .6, .16, { c: '#ffd04a', r: .06 }); for (let i = -2; i <= 2; i++) m.at(i * .72, .3, .09, () => m.cut(starS(5, .2, .09), .05, { c: '#e8503a', b: .01 })); }); }); } },
  balloon: { name: 'Hot air balloon', ride: true, air: true, r: 5, make(m) { const N = 16; for (let i = 0; i < N; i++) { const t0 = i / N * TAU, t1 = (i + 1) / N * TAU, c = ['#e8503a', '#ffd04a', '#fffaf0', '#3f9c95'][i % 4]; m.sheet((u, v) => { const t = lerp(t0, t1, u), a = lerp(.22, PI, v), k = sin(a) ** .82 * (a < 1.57 ? lerp(.72, 1, a / 1.57) : 1), Q = 4.3 * k * (1 + .025 * sin(u * PI)); return [sin(t) * Q, 6.8 - 4.9 * cos(a) + 0, cos(t) * Q]; }, 3, 14, { c, rim: 1 }); } m.box(1.3, 1.0, 1.3, { c: '#b8764a', t: 'slats', r: .1 }); m.at(0, 1.0, 0, () => m.box(1.45, .12, 1.45, { c: '#8a5a3c', r: .05 })); for (const x of [-1, 1]) for (const z of [-1, 1]) m.tube([[x * .6, 1.05, z * .6], [x * .75, 2.2, z * .75]], .03, { c: CREAM, n: 1, seg: 4 }); } },
};
for (const k in FAR) FAR[k].key = k;
const HILL = (m) => { const q = rng(11); for (let i = 0; i < 15; i++) { const z = -168 + i * 24, R = 26 + q() * 16; m.at(118 + q() * 26, -5, z, () => m.puff(R * .8, 13 + q() * 9, R, { c: pick(q, ['#8fc26a', '#7fb868', '#9acb74']), t: 'grass', nu: 18, nv: 9, lump: .05, seed: i })); } };
const CLOUD = (m) => { const q = rng(6); for (let i = 0; i < 4; i++) m.at(-3 + i * 2.1, q() * .8, q() - .5, () => m.puff(1.6 + q(), 1.0 + q() * .5, 1.4, { c: '#ffffff', nu: 14, nv: 9, lump: .06, seed: i })); };

/* ---------- The park: a stretch that repeats, with everything set out along the path ---------- */
const LOOP = 120, FARLOOP = 360, wrapL = (d) => d - LOOP * Math.round(d / LOOP), toward = (s) => (s > 0 ? -PI / 2 : PI / 2), PARK = { group: new THREE.Group(), chunks: [], movers: [], solids: [], patios: [], built: false, on: true, shade: true, reduced: false, held: null, far: [] };
const LOTS = [[1, 7, 'candy'], [1, 19, 'burger'], [1, 44, 'toy'], [1, 56, 'noodles'], [1, 82, 'clothing'], [1, 94, 'salad'], [-1, 19, 'pizza'], [-1, 31, 'souvenir'], [-1, 57, 'drinks'], [-1, 69, 'taco']];
const CARTS = [[1, 31.5, 'cotton-candy'], [1, 70, 'hot-dog'], [1, 108, 'balloons'], [-1, 6, 'popcorn'], [-1, 44, 'ice-cream'], [-1, 84, 'drinks'], [-1, 100, 'pinwheel']];
const NEAR = [[-1, 97, 'carousel', 15.5], [1, 32, 'swings', 17], [1, 109, 'tent', 21]], AWAY = [[-1, 38, 'ferris', 46, .5], [1, 118, 'coaster', 50, -PI / 2], [-1, 158, 'drop', 34, 0], [-1, 232, 'coaster', 52, PI / 2], [1, 292, 'ferris', 48, -.5], [1, 205, 'drop', 38, 0], [1, 70, 'balloon', 30, 0, 17], [-1, 255, 'balloon', 36, 0, 22]];
let matNear, matFar, matShade, matShadeStudio;
const kit = () => { if (matNear) return; paintTiles(); matNear = placeMat(false); matFar = placeMat(true); matShade = shadeMat('#4c4668', .36, .036); matShadeStudio = shadeMat('#1c4a5c', .3, .004); matShade.visible = PARK.shade; };
const place = (geo, o = {}) => { const g = new THREE.Group(), a = new THREE.Mesh(geo, o.far ? matFar : matNear); g.add(a); g.hi = a; if (o.lean) { const b = new THREE.Mesh(o.lean, matNear); b.visible = false; g.add(b); g.lo = b; } if (o.shade) { const s = g.sh = new THREE.Mesh(o.lean || geo, o.shade); s.renderOrder = 1; g.add(s); s.frustumCulled = !o.far; } return g; };
// the moving pieces of a ride
const lean = (fn) => { LEAN = true; try { return fn(); } finally { LEAN = false; } };
const moving = (F, o = {}) => (F.parts || []).map((p) => { const mk = () => { const m = new Make(); p.make(m); return m.geo(); }, thin = o.far || o.park ? lean(mk) : null, geo = o.far ? thin : mk(), list = [new THREE.InstancedMesh(geo, o.far ? matFar : matNear, p.n)]; if (o.shade) { const s = new THREE.InstancedMesh(thin || geo, o.shade, p.n); s.instanceMatrix = list[0].instanceMatrix; s.renderOrder = 1; list.push(s); } const c = new THREE.Color(); for (let i = 0; i < p.n; i++) list[0].setColorAt(i, c.set(p.cols[i % p.cols.length])); list.forEach((q) => (q.frustumCulled = false)); return { p, list, tick: (t) => { for (let i = 0; i < p.n; i++) { O3.position.set(0, 0, 0); O3.rotation.set(0, 0, 0); O3.scale.set(1, 1, 1); p.place(i, t, O3); O3.updateMatrix(); list[0].setMatrixAt(i, O3.matrix); } list[0].instanceMatrix.needsUpdate = true; } }; }), O3 = new THREE.Object3D();
const once = new Map(), geoOf = (F, thin, seed = 3) => { const k = F.key + seed + !!thin; if (!once.has(k)) { const mk = () => { const m = new Make(); F.make(m, rng(seed)); return m.geo(); }; once.set(k, thin ? lean(mk) : mk()); } return once.get(k); };
async function buildPark(tell) {
  if (PARK.built) return; kit(); const G = PARK.group, ch = Array.from({ length: 12 }, () => new Make()), ct = ch.map(() => new Make()), ix = (s, z) => (floor(((z % LOOP) + LOOP) % LOOP / 20) * 2 + (s > 0 ? 1 : 0)), both = (s, z, x, ry, make, name) => { const zz = ((z % LOOP) + LOOP) % LOOP, i = ix(s, zz), m = new Make(); make(m); if (PARK.log) PARK.log.push({ name, m, x, z: -zz, ry }); ch[i].add(m, x, -(zz - z0(zz)), ry); lean(() => { const t = new Make(); make(t); ct[i].add(t, x, -(zz - z0(zz)), ry); }); }, z0 = (z) => floor(((z % LOOP) + LOOP) % LOOP / 20) * 20 + 10, r = rng(21);
  const put = (F, s, x, z, ry, seed = floor(r() * 99), o) => { both(s, z, s * x, ry, (m) => F.make(m, rng(seed), o), F.name); }, solid = (x, z, R) => PARK.solids.push({ x, z: -z, r: R });
  const taken = { 1: [], '-1': [] }, free = (s, a, b) => taken[s].every(([p, q]) => b < p || a > q);
  tell('Building the shops'); await wait_();
  for (const [s, z, k] of LOTS) { const B = BLD[k], x = B.shop ? 6.25 : 8.7; put(B, s, x, z, toward(s), 3); taken[s].push([z - B.w / 2 - .4, z + B.w / 2 + .4]); // paved forecourt, and tables outside the restaurants
    both(s, z, s * (5.9 + (x - 5.9) / 2), 0, (m) => m.box(x - 5.9, .02, B.w + 1.2, { c: '#ecdcc0', t: 'pave', r: .004, skip: ['y-'] }), 'paving'); if (!B.shop) for (const q of [-1, 1]) { put(FIX.table, s, 7.08, z + q * 2.5, r() * 3, undefined, { a: { burger: '#e8503a', pizza: '#4a8a55', taco: '#ffb63d', noodles: '#c23b30', salad: '#7ac06a' }[k] }); } await wait_(); }
  tell('Setting out the path'); await wait_();
  for (const [s, z, k] of CARTS) { put(FIX[`cart-${k}`], s, 4.55, z, toward(s), 5); for (const q of [-.55, 0, .55]) solid(s * 4.55, z + q, .72); const F = FIX[`cart-${k}`]; if (F.spin) { const m = new Make(); F.spin.make(m); const g = new THREE.Mesh(m.geo(), matNear); PARK.movers.push({ obj: g, z: -z, x: s * 4.55 - s * F.spin.z, y: F.spin.y, near: true, tick: (t) => { g.rotation.set(0, toward(s), 0); g.rotateZ(-t * F.spin.rate); } }); G.add(g); } }
  // railings wherever there is no building, with lamps, trees and beds behind them
  const rail = (s, x, z, len, ry, end) => both(s, z, s * x, ry, (m) => m.at(0, 0, 0, () => { m.solo = end; FIX.rail.make(m, r, len > 3 ? 4 : 2); }, 0, 0, 0, [len / (len > 3 ? 4 : 2), 1, 1]), 'Railing');
  for (const s of [1, -1]) { const t = taken[s].slice().sort((a, b) => a[0] - b[0]); t.forEach(([, a], i) => { const b = t[(i + 1) % t.length][0] + (i === t.length - 1 ? LOOP : 0), n = max(1, Math.ceil((b - a) / 4.2)), w = (b - a) / n; for (let k = 0; k < n; k++) rail(s, 6.12, a + w * (k + .5), w, toward(s), true); }); }
  for (const [s, z, k] of LOTS) { const B = BLD[k]; if (B.shop) continue; PARK.patios.push({ s, z: -z, w: B.w / 2 + .15 }); for (const q of [-1, 1]) { rail(s, 7.4, z + q * (B.w / 2 + .4), 2.56, 0, true); PARK.solids.push({ x: s * 7.08, z: -(z + q * 2.5), r: .8, patio: true }); PARK.solids.push({ x: s * 8.0, z: -(z + q * 1.2), r: .3, patio: true }); } }
  // One register for everything along the edge. Each thing claims a stretch; if it's taken, the thing moves to the nearest place that isn't.
  const claims = { 1: [], '-1': [] }, clash = (s, z, h) => claims[s].some((c) => abs(wrapL(c.z - z)) < c.h + h), claim = (s, z, h) => { for (let k = 0; k < 60; k++) { const q = z + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .25; if (!clash(s, q, h)) { claims[s].push({ z: q, h }); return q; } } return null; };
  for (const [s, z] of CARTS) claims[s].push({ z, h: 1.55 }); const DOORS = { candy: 0, souvenir: -1.9, toy: -.55, clothing: 0, drinks: 2.35 };
  for (const [s, z, k] of LOTS) { const B = BLD[k]; claims[s].push({ z: z - s * (DOORS[k] || 0), h: B.shop ? .85 : 1.0 }); } // keep doorways clear
  for (const [s, z] of LOTS.filter((l) => BLD[l[2]].shop)) claims[s].push({ z, h: 3.75, lampsOnly: true });
  // lamps first, since they need clear air above: never under a shop awning or beside a cart's canopy
  for (const s of [1, -1]) for (let i = 0; i < 10; i++) { const z = claim(s, (s > 0 ? 1 : 7) + i * 12, .45); if (z === null) continue; put(FIX.lamp, s, 5.74, z, PI / 2, s + 2); solid(s * 5.74, z, .2); }
  for (const s of [1, -1]) claims[s] = claims[s].filter((c) => !c.lampsOnly);
  // in front of a shop, things stand a little further out, clear of its window boxes
  const out = (s, z, h) => { const l = LOTS.find(([S, Z, k]) => S === s && BLD[k].shop && abs(wrapL(Z - z)) < 3.7 + h); return !l ? 0 : l[2] === 'drinks' ? .72 : .42; };
  const set = (k, s, x, z, h, R) => { const q = claim(s, z, h); if (q === null) return null; x -= out(s, q, h); put(FIX[k], s, x, q, toward(s)); if (R) solid(s * x, q, R); return q; };
  for (const [s, z, k, x] of [[1, 34.6, 'map', 5.55], [-1, 40.2, 'sign', 5.5], [1, 66.4, 'sign', 5.5], [-1, 80.2, 'map', 5.55], [1, 104.6, 'fountain', 5.45], [-1, 48.6, 'fountain', 5.45], [-1, 111, 'sign', 5.5]]) set(k, s, x, z, { map: 1.05, sign: .75, fountain: .5 }[k], { map: .5, sign: .28, fountain: .34 }[k]);
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const z = set('bench', s, 5.42, (s > 0 ? 13 : 1) + i * 13.3, 1.05); if (z === null) continue; for (const q of [-.55, 0, .55]) solid(s * (5.4 - out(s, z, 1.05)), z + q, .36); if (i % 2 === 0) set('bin', s, 5.5, z + 1.5, .42, .3); }
  for (const [s, z] of [[1, 73.6], [-1, 88], [-1, 9.6], [1, 28.2], [1, 111.6], [-1, 53]]) set('planter', s, 5.32, z, .7, .55);
  tell('Planting trees'); await wait_();
  const ridesAt = (s, x, z, R) => NEAR.some(([q, c, k, X]) => q === s && hypot(X - x, wrapL(c - z)) < FAR[k].r + R + .6), used = []; for (let i = 0; i < 520 && used.length < 96; i++) { const s = r() < .5 ? 1 : -1, z = r() * LOOP, x = 7.4 + r() ** 1.5 * 27, k = pick(r, x < 10 ? ['bush', 'bed', 'blossom', 'oak', 'bush'] : ['oak', 'oak', 'pine', 'blossom', 'pine', 'bush']), R = { oak: 1.7, pine: 1.2, blossom: 1.5, bush: .9, bed: 1.4 }[k]; if (x < 6.4 + R || ridesAt(s, x, z, R) || LOTS.some(([q, c, b]) => q === s && abs(wrapL(c - z)) < BLD[b].w / 2 + R + .75 && x < 6.3 + (BLD[b].shop ? 6 : 10.6) + R) || used.some((u) => u.s === s && hypot(u.x - x, wrapL(u.z - z)) < u.R + R)) continue; used.push({ s, x, z, R }); const i_ = ix(s, z), from = [ch[i_].I.length, ct[i_].I.length]; put(FAR[k], s, x, z, k === 'bed' ? toward(s) : r() * TAU, floor(r() * 9)); if (x > 18) PARK.far.push({ i: i_, from, to: [ch[i_].I.length, ct[i_].I.length] }); }
  ch.forEach((m, i) => { if (!m.P.length) return; const g = place(m.geo(), { shade: matShade, lean: ct[i].geo() }); g.userData.z = -(floor(i / 2) * 20 + 10); g.userData.far = PARK.far.filter((f) => f.i === i); PARK.chunks.push(g); G.add(g); }); await wait_();
  tell('Starting the rides'); await wait_();
  for (const [list, far] of [[NEAR, false], [AWAY, true]]) for (const [s, z, k, x, ry = 0, y = 0] of list) { const F = FAR[k], g = place(geoOf(F, far), { far, shade: far ? null : matShade, lean: far ? null : geoOf(F, true) }); const mv = moving(F, { far, park: true, shade: far ? null : matShade }); mv.forEach((q) => q.list.forEach((l) => g.add(l))); g.rotation.y = ry; g.position.set(s * x, y, 0); G.add(g); PARK.movers.push({ obj: g, z: -z, x: s * x, y, near: !far, bob: F.air, tick: (t) => mv.forEach((q) => q.tick(t + z)) }); await wait_(); }
  // ground, hills and sky
  const gr = new Make(), flat = (x0, x1, y, c, t) => { const k = tileM[TILE[t]]; gr.put([[x0, y, 100], [x1, y, 100], [x1, y, -120], [x0, y, -120]], Array(4).fill([0, 1, 0]), [[x0 / k, -100 / k], [x1 / k, -100 / k], [x1 / k, 120 / k], [x0 / k, 120 / k]], [0, 1, 2, 0, 2, 3], { c, t }); }; flat(-6, 6, 0, '#ecdcc0', 'pave'); for (const s of [-1, 1]) { flat(min(s * 6.2, s * 230), max(s * 6.2, s * 230), .012, '#9ccb74', 'grass'); flat(min(s * 5.98, s * 6.24), max(s * 5.98, s * 6.24), .02, '#cdb79c', 'plain'); } const gm = new THREE.Mesh(gr.geo(), placeMat(false, true)); gm.receiveShadow = true; gm.frustumCulled = false; PARK.ground = gm; G.add(gm);
  const hl = new Make(); HILL(hl); hl.at(0, 0, 0, () => 0); const hg = hl.geo(); for (const s of [1, -1]) { const m = new THREE.Mesh(hg, matFar); m.scale.x = s; m.frustumCulled = false; G.add(m); (PARK.hills ||= []).push(m); }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color('#a9dcf0') }, b: { value: new THREE.Color('#5fb4e4') } }, vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float h; uniform vec3 a, b; void main() { gl_FragColor = vec4(mix(a, b, smoothstep(.02, .55, h)), 1.);\n#include <colorspace_fragment>\n}' })); sky.renderOrder = -2; sky.frustumCulled = false; const cm = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, transparent: true, opacity: .92 }), cl = new Make(); CLOUD(cl); const cg = cl.geo(); PARK.sky = new THREE.Group(); PARK.sky.add(sky); const q = rng(8); for (let i = 0; i < 11; i++) { const m = new THREE.Mesh(cg, cm), a = i / 11 * TAU + q() * .4, R = 150; m.position.set(sin(a) * R, 24 + q() * 34, cos(a) * R); m.scale.setScalar(3 + q() * 3.2); m.scale.y *= .62; m.rotation.y = a; m.renderOrder = -1; PARK.sky.add(m); } G.add(PARK.sky); PARK.built = true; thin(); tell('');
}
const wait_ = () => new Promise((r) => setTimeout(r, 0));
// keep the stretch around wherever the crowd is; only what can be seen moves
function tickPark(t, mid, cam) { if (!PARK.built) return; for (const g of PARK.chunks) { g.position.z = g.userData.z + LOOP * Math.round((mid - g.userData.z) / LOOP); const d = max(0, abs(g.position.z - cam.position.z) - 10); g.hi.visible = d < 15; g.lo.visible = d >= 15 && d < 74; g.sh.visible = d < 46; } for (const m of PARK.movers) { const L = m.near ? LOOP : FARLOOP; m.obj.position.set(m.x, m.y + (m.bob ? sin(t * .25 + m.z) * 1.6 : 0), m.z + L * Math.round((mid - m.z) / L)); const d = abs(m.obj.position.z - cam.position.z); if (d < (m.near ? 75 : PARK.reduced ? 0 : 170)) { m.obj.visible = true; m.tick(PARK.reduced && m.obj.hi ? (PARK.held ??= t) : t); if (m.obj.lo) { const n = d < 30; m.obj.hi.visible = n; m.obj.lo.visible = !n; m.obj.sh.visible = d < 46; } } else m.obj.visible = false; } PARK.ground.position.z = 20 * Math.round(cam.position.z / 20); for (const h of PARK.hills) h.position.z = 24 * 15 * Math.round(cam.position.z / 360); PARK.sky.position.set(cam.position.x, 0, cam.position.z); }
// the graphics options: leave out the farthest trees and rides and stop the rest, hide the ground shadows, and repaint the tiles at another size
const thin = () => { for (const g of PARK.chunks) [g.hi, g.lo].forEach(({ geometry: q }, k) => { const u = q.userData; u.all ??= q.index; if (PARK.reduced && !u.some) { const far = g.userData.far.map((f) => [f.from[k], f.to[k]]); u.some = new THREE.BufferAttribute(u.all.array.filter((_, i) => !far.some(([a, b]) => i >= a && i < b)), 1); } q.setIndex(PARK.reduced ? u.some : u.all); }); };
const setScenery = (reduced) => { if (PARK.reduced === reduced) return; PARK.reduced = reduced; PARK.held = null; thin(); }, setShade = (on) => { PARK.shade = on; if (matShade) matShade.visible = on; }, setTiles = (px) => { if (PX === px) return; PX = px; const old = TX.value; if (!old) return; paintTiles(); old.dispose(); };
// things to walk around: call hit(dx, dz, r) for each solid near a spot
function solidsNear(x, z, reach, hit) { for (const o of PARK.solids) { const dz = wrapL(o.z - z); if (abs(dz) < reach + o.r) hit(o.x - x, dz, o.r, o); } }
// where the player may stand: the path, and the open patios outside the restaurants
function open(x, z) { if (abs(x) <= 5.84) return true; if (abs(x) > 7.9) return false; const s = sign(x); return PARK.patios.some((p) => p.s === s && abs(wrapL(p.z - z)) <= p.w - .24); }
const showcase = (k, seed) => { kit(); const F = FIX[k] || BLD[k] || FAR[k], m = new Make(); m.solo = true; F.make(m, rng(seed)); const geo = m.geo(), g = place(geo, { shade: matShadeStudio }), mv = moving(F, { shade: matShadeStudio }); mv.forEach((q) => q.list.forEach((l) => g.add(l))); if (F.spin) { const w = new Make(); F.spin.make(w); const q = new THREE.Mesh(w.geo(), matNear); q.position.set(0, F.spin.y, F.spin.z); g.add(q); mv.push({ tick: (t) => (q.rotation.z = -t * F.spin.rate) }); } const b = new THREE.Box3().copy(geo.boundingBox); if (k === 'ferris') b.max.y = 30; if (k === 'swings') { b.min.x = b.min.z = -7; b.max.x = b.max.z = 7; b.max.y = 12; } return { g, box: b, tris: geo.index.count / 3 + mv.reduce((s, q) => s + (q.p ? q.list[0].geometry.index.count / 3 * q.p.n : 0), 0), tick: (t) => mv.forEach((q) => q.tick(t)) }; };
const LISTS = [['On the path', FIX, Object.keys(FIX)], ['Beside the path', BLD, Object.keys(BLD)], ['In the background', FAR, ['carousel', 'ferris', 'coaster', 'swings', 'drop', 'tent', 'balloon', 'oak', 'pine', 'blossom', 'bush', 'bed']]];
return { setScenery, setShade, setTiles, open, PARK, buildPark, tickPark, solidsNear, showcase, LISTS, wrapL };

})();
/* ---------- 20. Stage ---------- */
const stage = document.getElementById('stage'), $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true }); const DPR = min(2, devicePixelRatio); let res = DPR; renderer.setPixelRatio(DPR); renderer.info.autoReset = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; stage.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .1, 420), controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.maxPolarAngle = 1.62; controls.minDistance = .8; controls.maxDistance = 40;
scene.add(new THREE.AmbientLight('#aeb4e6', 2.25)); const sun = new THREE.DirectionalLight('#fff0d8', 1.78); scene.add(sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .02; sun.shadow.bias = -.0006; sun.shadow.radius = 1.2;
const setSun = (x, z, s) => { sun.position.set(x + 4, 8, z + 6); sun.target.position.set(x, .8, z); const c = sun.shadow.camera; c.left = -s; c.right = s; c.top = s * .7; c.bottom = -s * .7; c.near = 1; c.far = 40; c.updateProjectionMatrix(); };
const flat = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: rampTex }), studio = new THREE.Group(), plaza = new THREE.Group(); scene.add(studio, plaza);
const STUDIO = '#79c7c1'; { const f = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshBasicMaterial({ color: STUDIO })); f.rotation.x = -PI / 2; const s = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.ShadowMaterial({ color: '#1c4a5c', opacity: .3 })); s.rotation.x = -PI / 2; s.position.y = .002; s.receiveShadow = true; studio.add(f, s); }
plaza.add(Places.PARK.group);

/* ---------- 21. State ---------- */
const test = new URLSearchParams(location.search).has('test'), state = { view: 'types', walk: true, slow: false, turn: false, ink: false, opt: true, place: 'cart-ice-cream', tint: 3, count: innerWidth < 700 ? 60 : 100, seed: 1 };
let actors = [], pool = [], me = rollPerson(23, { type: 'average' }), clock = 0, busyRun = 0; const wait = () => new Promise((r) => setTimeout(r, 0));
const drop = (b) => { (b.lods || [b.geo]).concat(b.shades || []).forEach((g) => g.dispose()); b.tex.dispose(); b.mat.dispose(); };
function clearActors() { groups = []; hero = null; const bs = new Set(actors.map((a) => a.body)); actors.forEach((a) => { scene.remove(a.mesh); a.mesh.geometry = a.body.geo; a.mesh.skeleton.dispose(); a.label?.remove(); }); actors = []; for (const b of bs) if (!pool.includes(b)) drop(b); }
// shadows are cast by a stand-in one detail level simpler. It is drawn only while shadows are being made.
const shadeMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), hideNow = (r, sc, c, g) => { g.drawRange.count = 0; }, showNow = (r, o, c, sc, g) => { g.drawRange.count = Infinity; };
function place(body, r) { const a = makeActor(body, r); a.v = state.walk ? a.style.pace : 0; a.ink.visible = state.ink; a.tread = state.view !== 'crowd'; a.lod = 0; a.wait = Math.random() * .05; if (body.shades) { const m = a.shade = new THREE.SkinnedMesh(body.shades[0], shadeMat); m.bindMode = 'detached'; m.bind(a.mesh.skeleton, a.mesh.bindMatrix); m.frustumCulled = false; m.boundingSphere = a.mesh.boundingSphere; m.castShadow = true; m.visible = false; m.onBeforeRender = hideNow; m.onBeforeShadow = showNow; a.mesh.add(m); } scene.add(a.mesh); actors.push(a); return a; }
const busy = (t) => { $('busy').hidden = !t; $('busy').textContent = t || ''; };
async function show(view) {
  state.view = view; const run = ++busyRun; document.querySelectorAll('nav [data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view)); $('wardrobe').hidden = view !== 'wardrobe'; $('places').hidden = view !== 'places'; clearShow(); document.body.dataset.view = view; if (hero) quit(); clearActors(); studio.visible = view !== 'crowd'; plaza.visible = view === 'crowd'; scene.background = new THREE.Color(view === 'crowd' ? '#a9dcf0' : STUDIO); scene.fog = view === 'crowd' ? new THREE.Fog('#a9dcf0', 28, 68) : null; frame();
  if (view === 'types') { const ks = Object.keys(TYPES); setSun(0, 0, 6.5); for (let i = 0; i < ks.length; i++) { busy(`Building ${i + 1} of ${ks.length}`); await wait(); if (run !== busyRun) return; const a = place(buildPerson(rollPerson(state.seed * 100 + i, { type: ks[i], walk: ['light', 'easy', 'march', 'amble', 'stroll', 'bouncy', 'sway', 'brisk', 'loose', 'bustle'][i] }), innerWidth >= 760), rng(i + state.seed)); a.i = i; const l = document.createElement('div'); l.className = 'tag'; const b = document.createElement('b'); b.textContent = TYPES[ks[i]].name; l.append(b, `${WALKS[a.body.o.walk].name.toLowerCase()} walk`); $('tags').append(l); a.label = l; layout(); if (test) continue; } }
  if (view === 'wardrobe') { setSun(0, 0, 1.8); wear(); }
  if (view === 'places') { busy('Building'); await wait(); if (run !== busyRun) return; exhibit(); }
  if (view === 'crowd') { setSun(0, -4, 15); await Places.buildPark((t) => run === busyRun && busy(t)); if (run !== busyRun) return; const N = 36; for (let i = pool.length; i < N; i++) { busy(`Dressing ${i + 1} of ${N} people`); if (i % 2 === 0) await wait(); if (run !== busyRun) return; pool.push(addLevels(renderer, buildPerson(rollPerson(state.seed * 1000 + i), false))); }
    fill(); }
  busy('');
}
function fill() { // put the chosen number of people on the promenade
  clearActors(); const r = rng(state.seed + 9), N = pool.length, order = []; while (order.length < state.count) { const c = pool.map((_, i) => i); for (let i = N - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } order.push(...c); }
  for (let i = 0; i < state.count; i++) { const a = place(pool[order[i]], r); a.dir = i % 2 ? 1 : -1; a.x = a.lane = (r() * 2 - 1) * 5.4; a.z = centre - 30 + (i + r()) / state.count * 60; a.size = .97 + r() * .06; a.mesh.scale.setScalar(a.size); }
  gather(r); actors.forEach((a) => a.mesh.scale.setScalar(a.size));
}
function layout() { const cols = innerWidth < 760 ? 5 : 10; actors.forEach((a, i) => { a.x = ((i % cols) - (cols - 1) / 2) * .93; a.z = cols === 5 ? (i < 5 ? -3.3 : 1.4) : 0; a.mesh.position.set(a.x, 0, a.z); }); }
function frame() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; const half = Math.tan(camera.fov * PI / 360), panel = state.view === 'wardrobe' || state.view === 'places', side = panel && w > 760; camera.clearViewOffset(); if (side) camera.setViewOffset(w, h, 180, 0, w, h); else if (panel) camera.setViewOffset(w, h, 0, h * .175, w, h); if (state.view !== 'places' && !hero) camera.fov = 28; controls.maxDistance = state.view === 'places' ? 160 : 40; camera.updateProjectionMatrix(); if (hero) return; if (state.view === 'places') return aimShow(side);
  if (state.view === 'crowd') { camera.position.set(.6, 2.0, 12); controls.target.set(0, 1.0, 0); } else { const [W2, H2, y] = state.view === 'types' ? (w < 760 ? [4.9, 4.2, .4] : [10.1, 2.7, .82]) : [1.3, side ? 2.15 : 5.0, .9]; const d = max(W2 / 2 / (half * camera.aspect), H2 / 2 / half); camera.position.set(state.view === 'wardrobe' ? d * .3 : 0, y + d * (state.view === 'types' && w < 760 ? .42 : .1), d); controls.target.set(0, y, 0); } controls.update(); }

/* ---------- 22. The crowd ----------
   People walk alone or in groups of two to four. Everyone keeps a pace and steps around strangers.
   Now and then a person or a whole group pulls over, or just stops where they are, does something, and moves on. */
let centre = -15, hero = null; const SPAN = 60, wrapZ = (z) => centre + near_(z - centre), near_ = (d) => d - SPAN * Math.round(d / SPAN), rows = Array.from({ length: 22 }, () => []), rowOf = (z) => clamp(floor((z - centre + 33) / 3), 0, 21), R_ = Math.random; let groups = [];
const between = (a, b) => a + (b - a) * R_();
function gather(r) { // sort the crowd into parties
  const all = actors.filter((a) => a !== hero); groups = []; let i = 0; while (i < all.length) { const x = r(), n = min(all.length - i, x < .42 ? 1 : x < .8 ? 2 : x < .93 ? 3 : 4), m = all.slice(i, i + n); i += n; const lead = m[0], g = { m, dir: lead.dir, x: lead.x, z: lead.z, vx: 0, v: 0, lane: clamp(lead.x, -5.2 + n * .3, 5.2 - n * .3), pace: m.reduce((s, a) => s + a.style.pace, 0) / n * (n > 1 ? .93 : 1), next: 3 + r() * 26, mode: 'go', t: 0, talk: 0, talkT: 0 }; g.v = state.walk ? g.pace : 0; groups.push(g);
    m.forEach((a, k) => { a.party = g; a.dir = g.dir; a.slot = n === 1 ? [0, 0] : n === 4 ? [(k % 2 ? 1 : -1) * .4, k < 2 ? .5 : -.5] : [(k - (n - 1) / 2) * .76, (k % 2 ? -1 : 1) * .1 * (n - 1)]; a.x = clamp(g.x + a.slot[0], -5.6, 5.6); a.z = g.z + a.slot[1] * g.dir; a.v = g.v; a.vx = 0; a.head = a.dir > 0 ? 0 : PI; habit(a, r); a.act = a.habit; a.gaze = a.habit?.pitch ? { pitch: a.habit.pitch } : null; a.mesh.position.set(a.x, 0, a.z); a.mesh.rotation.y = a.head; }); }
}
function beginPause(g) { // the party has come to its spot: decide what everyone does
  const n = g.m.length; g.mode = 'pause'; g.t = n > 1 ? between(9, 26) : between(5, 15); g.cx = g.m.reduce((s, a) => s + a.x, 0) / n; g.m.forEach((a) => (a.z = g.m[0].z + near_(a.z - g.m[0].z))); g.cz = g.m.reduce((s, a) => s + a.z, 0) / n; { const [x, z] = clearSpot(g.cx, g.cz, n > 1 ? .95 : .4); g.m.forEach((a) => {}); g.cx = x; g.cz = z; } const kind = n === 1 ? pickPause(g.m[0], R_) : R_() < .68 ? 'chat' : R_() < .55 ? 'sight' : 'apart'; g.kind = kind; g.talkT = 0; const away = R_() < .65 ? (g.x > 0 ? -1 : 1) * between(.5, 1.5) : between(-.8, .8); g.sight = [g.cx + sin(away) * 14, g.cz + cos(away) * 14 * g.dir];
  g.m.forEach((a, k) => { a.still = true; a.actT = 0; if (n === 1) { a.spot = clearSpot(a.x, a.z, .4); a.face = a.head + (R_() < .5 ? between(-1.2, 1.2) : 0); a.act = doing(a, kind); if (kind === 'photo' || kind === 'shade') { a.face = Math.atan2(g.sight[0] - a.x, g.sight[1] - a.z); } } else if (kind === 'chat') { const open = n === 2 ? 2.35 : TAU / n, th = (k - (n - 1) / 2) * open + (g.x > 0 ? PI / 2 : -PI / 2), R = n === 2 ? .52 : .6 + n * .05; a.spot = clearSpot(g.cx + sin(th) * R, g.cz + cos(th) * R, .36); a.face = Math.atan2(g.cx - a.spot[0], g.cz - a.spot[1]) * 1; if (n === 2) a.face += 0; } else { a.spot = clearSpot(a.x, a.z, .4); a.face = kind === 'sight' ? Math.atan2(g.sight[0] - a.x, g.sight[1] - a.z) + between(-.12, .12) : a.head + between(-.5, .5); a.act = doing(a, kind === 'sight' ? (k === 0 ? 'point' : pick(R_, ['look', 'hips', 'photo', 'shade'])) : pickPause(a, R_)); if (a.act?.kind === 'shade' && a.body.o.hat !== 'none') a.act = doing(a, 'look'); } });
}
const out_ = (p, R, step = 9) => { let hit = 0; Places.solidsNear(p.x, p.z, 1.2, (dx, dz, r) => { const d = hypot(dx, dz), o = min(step, r + R - d); if (o > 0 && d > 1e-4) { if (abs(p.x) > 4.9 && abs(p.x) > abs(p.x + dx) + .02) p.x -= sign(p.x) * min(o, .03); else { p.x -= dx / d * o; p.z -= dz / d * o; } hit = max(hit, o); } }); p.x = clamp(p.x, -5.95, 5.95); return hit; };
const clearSpot = (x, z, R) => { const q = { x, z }; for (let i = 0; i < 6; i++) if (!out_(q, R)) break; return [clamp(q.x, -5.4, 5.4), q.z]; };
function direct(g, dt) { // what the party is up to
  const n = g.m.length, far = abs(near_(g.z - centre)) > 26; g.next -= dt * (state.walk ? 1 : 0);
  if (g.mode === 'go') { if (g.next < 0 && !far) { g.mode = 'aim'; g.t = 7; g.edge = R_() < .66 ? (g.lane >= 0 ? 1 : -1) * between(3.6, 4.7) : g.lane; g.back = g.lane; g.lane = g.edge; } }
  else if (g.mode === 'aim') { g.t -= dt; if (abs(g.x - g.edge) < .35 || g.t < 0 || far) beginPause(g); }
  else { g.t -= dt; if (g.t < 0 && state.walk) { g.mode = 'go'; g.next = between(16, 48); g.lane = clamp(g.back * .8 + between(-.8, .8), -5, 5); const c = g.m[0].z + g.m.reduce((s, a) => s + near_(a.z - g.m[0].z), 0) / n; g.z = c; g.x = g.m.reduce((s, a) => s + a.x, 0) / n; g.v = 0; g.m.forEach((a) => { a.still = false; a.act = a.habit; a.gaze = a.habit?.pitch ? { pitch: a.habit.pitch } : null; }); } }
  if (n > 1) { g.talkT -= dt; if (g.talkT < 0) { g.talkT = between(1.8, 5.5); g.talk = R_() < .16 ? -1 : floor(R_() * n); } }
}
function attend(p, g, dt) { // where the eyes go, and small changes of gesture
  const n = g.m.length, me_ = g.m.indexOf(p), toYaw = (x, z) => wrapPi(Math.atan2(x - p.x, z - p.z) - p.mesh.rotation.y);
  if (n > 1 && (g.mode !== 'pause' || g.kind === 'chat')) { const talking = g.talk === me_, other = talking || g.talk < 0 ? g.m[(me_ + 1 + floor(clock * .37 + me_) % (n - 1 || 1)) % n] : g.m[g.talk], still = g.mode === 'pause', glance = still || sin(clock * .9 + p.style.seed) > (talking ? -.1 : .35); p.gaze = glance && other !== p ? { yaw: toYaw(other.x, other.z) * (still ? 1 : .8), pitch: .02, nod: !talking && g.talk >= 0 ? .09 * max(0, sin(clock * 7)) * (sin(clock * .8 + p.style.seed * 3) > .72) : 0 } : p.habit?.pitch ? { pitch: p.habit.pitch } : null;
    p.actT = (p.actT || 0) - dt; if (p.actT < 0) { p.actT = between(1.6, 4.5); if (talking && R_() < (still ? .75 : .4)) p.act = still ? doing(p, 'talk') : { [p.style.side > 0 ? 'R' : 'L']: 'talk' }; else if (still) { const x = R_(); p.act = x < .3 ? p.rest ||= pick(R_, [doing(p, 'pocket'), doing(p, 'hips'), p.habit]) : x < .5 ? p.act?.kind === 'talk' ? null : p.act : null; } else p.act = p.habit; } }
  else if (g.mode === 'pause') { const a = p.act; if (a?.kind === 'point' || g.kind === 'sight') { const y = toYaw(...g.sight); p.pointYaw = clamp(y, -1.2, 1.2); p.gaze = a?.kind === 'phone' ? { pitch: .5 } : { yaw: y, pitch: a?.pitch ?? -.03 }; } else p.gaze = a && a.pitch != null ? { pitch: a.pitch, yaw: a.still ? .0 : undefined } : null; if (a?.kind === 'point' && g.t < 4) p.act = null; }
}
// where someone in the crowd will be, and facing, t seconds from now: their feet land there
function crowdAhead(p, t, o) { const wx = p.rx ?? p.wx ?? 0, wz = p.rz ?? p.wz ?? 0, k = min(t, .25), d = wrapPi(p.headTo - p.head), reach_ = 1.9 * t; o.x = wx * t + (p.kx || 0) * k; o.z = wz * t + (p.kz || 0) * k; o.h = p.head + clamp(d * (1 - exp(-4 * t)), -reach_, reach_); return o; }
function stepCrowd(dt) {
  if (!groups.length) return; rows.forEach((l) => (l.length = 0)); for (const p of actors) rows[rowOf(p.z)].push(p); // people only need to know about others within a few steps
  for (const g of groups) { direct(g, dt); const go = state.walk && g.mode !== 'pause'; let lag = 0; for (const p of g.m) lag = max(lag, near_(g.z + p.slot[1] * g.dir - p.z) * g.dir); g.v += clamp((go ? g.pace * clamp(1.5 - lag, .35, 1) : 0) - g.v, -1.4 * dt, 1.1 * dt); if (go) { g.z = wrapZ(g.z + g.dir * g.v * dt); } if (g.mode === 'pause') { const k = wrapZ(g.cz) - g.cz; if (k) { g.cz += k; g.z += k; g.sight[1] += k; for (const p of g.m) { p.z += k; p.spot[1] += k; } } } const drift = g.lane + .3 * sin(g.z * .17 + g.m[0].style.seed); g.push = (g.push || 0) * exp(-dt * 1.2); if (go) Places.solidsNear(g.x, g.z, 7, (dx, dz, R) => { const ah = dz * g.dir, room = R + .3 + g.m.length * .24; if (ah > -.8 && ah < 7 && abs(dx) < room) g.push = clamp(g.push - sign(g.x + dx) * (room - abs(dx) + .2) * 2.6 * dt, -2.2, 2.2); }); if (go) for (const h of groups) if (h.mode === 'pause') { const ah = near_(h.cz - g.z) * g.dir, dx = h.cx - g.x, room = .75 + (h.m.length > 1 ? .55 : .1) + g.m.length * .18; if (ah > -.6 && ah < 5.5 && abs(dx) < room) g.push = clamp(g.push + ((dx > 0 && g.x > -4.6) || g.x > 4.6 ? -1 : 1) * (room - abs(dx) + .15) * dt * 3.2, -2.4, 2.4); } g.x = clamp(g.x + clamp((drift + g.push - g.x) * .5, -.6, .6) * dt * min(1, g.v / .6), -5.3, 5.3); }
  for (const p of actors) {
    if (p === hero) continue; const g = p.party; if (p.react) reacting(p, dt); else attend(p, g, dt); let ax_, az_, face, want;
    if (p.still) { const ex = p.spot[0] - p.x, ez = p.spot[1] - p.z, d = hypot(ex, ez), v = d > .06 ? min(.62, d * 1.6) : 0; want = v; p.v += clamp(want - p.v, -1.8 * dt, 1.2 * dt); const k = d > .001 ? p.v / d : 0; ax_ = d > .03 ? ex * k : 0; az_ = d > .03 ? ez * k : 0; const f = 1 - exp(-dt * 5); p.wx = (p.wx || 0) + (ax_ - (p.wx || 0)) * f; p.wz = (p.wz || 0) + (az_ - (p.wz || 0)) * f; if (d <= .06 && p.v < .03) { p.v = 0; p.wx *= .8; p.wz *= .8; } if (p.react && p.react.t0 < .9) { p.wx *= .85; p.wz *= .85; } p.x += p.wx * dt; p.z += p.wz * dt; face = d > .55 ? Math.atan2(ex, ez) : p.face; }
    else {
      const err = near_(g.z + p.slot[1] * g.dir - p.z) * p.dir; want = state.walk ? clamp(g.v + err * .9, 0, 1.95) : 0; if (p.react && p.react.stop > 0) want = 0; let side = 0; const at = rowOf(p.z);
      for (let k = max(0, at - 1); k <= min(rows.length - 1, at + 1); k++) for (const q of rows[k]) { if (q === p) continue; const dx = q.x - p.x, ahead = (q.z - p.z) * p.dir, ax = abs(dx); if (q === hero) { if (blind(p) || ahead < -.2 || ahead > 3.6 || ax > .8) continue; side += (dx > 0 ? -1 : 1) * (.8 - ax) * min(2.4, 3.6 - ahead) * .85; if (ahead < 1.1 && ax < .45) want = min(want, .7); continue; } if (q.party === g) { if (ax < .5 && abs(ahead) < .45) side += (dx > 0 || (dx === 0 && p.slot[0] < q.slot[0]) ? -1 : 1) * (.5 - ax) * 1.4; continue; } if (ax > .95 || ahead > 2.8 || ahead < -.5) continue; const away = dx > 0 || (dx === 0 && p.slot[0] <= q.slot[0]) ? -1 : 1, closing = p.v - q.v * q.dir * p.dir; if (ahead > 0 && (closing > .1 || ahead < .7)) { const f = away * (.95 - ax) * (2.8 - ahead) * .8; side += f; g.push = clamp((g.push || 0) + f * dt * 1.1, -1.6, 1.6); if ((q.dir === p.dir || q.still) && ahead < 1 && ax < .5) want = min(want, q.v * .9 + (q.still ? .35 : 0)); } else if (abs(ahead) < .5) side += away * (.8 - ax) * .8; }
      for (let k = max(0, at - 1); k <= min(rows.length - 1, at + 1); k++) for (const q of rows[k]) if (q !== p && q !== hero) { const ex = p.x - q.x, ez = p.z - q.z, d = hypot(ex, ez); if (d < .46) { const f = (.46 - d) * 2.6 * dt; p.x += (abs(ex) < .02 ? p.slot[0] || .5 : ex) / max(.12, abs(ex) < .02 ? 1 : d) * f; } }
      Places.solidsNear(p.x, p.z, 3.4, (dx, dz, R) => { const ah = dz * p.dir, room = R + .42; if (ah > -.35 && ah < 3.4 && abs(dx) < room) side += (abs(dx) < .12 || dx * (p.x + dx) > 0 ? -sign(p.x + dx) : -sign(dx)) * (room - abs(dx) + .25) * (3.6 - ah) * .8; }); const lane = clamp(g.x + p.slot[0], -5.3, 5.3), vx = clamp((lane - p.x) * .9 + side, -.62, .62) * min(1, p.v / .5); p.vx += (vx - p.vx) * (1 - exp(-dt * 2.6)); face = (p.dir > 0 ? 0 : PI) + Math.atan2(p.vx, max(.5, p.v)) * p.dir; const turned = max(0, cos(wrapPi(face - p.head))); p.v += clamp(want * (turned < .8 ? turned * .6 : 1) - p.v, -1.6 * dt, 1.15 * dt); p.x += p.vx * dt; p.z += p.dir * p.v * dt; p.wx = p.vx; p.wz = p.dir * p.v; p.z = wrapZ(p.z);
    }
    if (p.react && p.react.face && p.react.stop > 0) face = Math.atan2(hero ? hero.x - p.x : 0, hero ? hero.z - p.z : 1); knocked(p, dt);
    p.headTo = face; p.ahead ||= (t, o) => crowdAhead(p, t, o); const da = wrapPi(face - p.head), top_ = p.still ? 2.1 : 1.7; p.spin = (p.spin || 0) + (clamp(da * 5, -top_, top_) - (p.spin || 0)) * (1 - exp(-dt * 9)); p.head = wrapPi(p.head + p.spin * dt); p.x = clamp(p.x, -5.95, 5.95); out_(p, .25, 1.6 * dt); { const f = 1 - exp(-dt * 12), ax = p.x0 === undefined ? p.wx : (p.x - p.x0) / max(dt, 1e-4), az = p.z0 === undefined ? p.wz : near_(p.z - p.z0) / max(dt, 1e-4); p.rx = lerp(p.rx ?? p.wx ?? 0, clamp(ax, -3, 3), f); p.rz = lerp(p.rz ?? p.wz ?? 0, clamp(az, -3, 3), f); p.x0 = p.x; p.z0 = p.z; if (!p.kx && !p.kz) { const real = hypot(p.rx, p.rz); p.pv = real < p.v - .12 ? real : undefined; } } p.mesh.position.set(p.x, 0, p.z); p.mesh.rotation.y = p.m2 ? p.m2.h : p.head;
  }
  if (hero) stepHero(dt);
}
// phones, drawn together in one go
const phones = (() => { const g = new THREE.BoxGeometry(.074, .15, .0085), c = new Float32Array(g.attributes.position.count * 3).fill(.13); for (let i = 16; i < 20; i++) { c[i * 3] = .62; c[i * 3 + 1] = .86; c[i * 3 + 2] = .95; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }), 400); m.count = 0; m.frustumCulled = false; scene.add(m); return m; })();
const pA = new THREE.Matrix4(), pB = new THREE.Matrix4(), pv = [0, 1, 2].map(() => new THREE.Vector3());
function placePhones() {
  let n = 0; for (const p of actors) { if (!p.prop || !p.seen || p.lod > 2) continue; const s = sign(p.prop), N = s > 0 ? 'L' : 'R', B = p.body.B; const tw = B.twist(.53), nr = add(B.armIn(s).map((x) => x * cos(tw)), [0, 0, 1], -sin(tw)), d = B.armDir(s), w = cross(d, nr); p.mesh.updateMatrix();
    if (abs(p.prop) === 2) { const L = pv[0].setFromMatrixPosition(p.bones[BI.fingersL].matrixWorld), R = pv[1].setFromMatrixPosition(p.bones[BI.fingersR].matrixWorld), c = L.clone().add(R).multiplyScalar(.5), x = L.sub(R).normalize(), z = pv[2].set(0, 0, -1).addScaledVector(x, x.z).normalize(), y = new THREE.Vector3().crossVectors(x, z); pA.makeBasis(y, x, z).setPosition(c.x, c.y - .012, c.z + .004); }
    else { pB.makeBasis(pv[0].set(...w), pv[1].set(...d), pv[2].set(...nr)).setPosition(...add(add([0, 0, 0], d, .1), nr, .03)); pA.multiplyMatrices(p.bones[BI['hand' + N]].matrixWorld, pB); }
    phones.setMatrixAt(n++, pB.multiplyMatrices(p.mesh.matrix, pA)); }
  phones.count = n; phones.instanceMatrix.needsUpdate = true;
}

/* ---------- Spending effort where it shows ----------
   Detail depends on how tall a person is on screen. Far people also move on fewer frames,
   people out of view are skipped, and only nearby people cast real shadows. */
const TALL = [520, 210, 95], RATE = [0, 1 / 70, 1 / 32, 1 / 21], frus = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(), tally = [0, 0, 0, 0];
const blobs = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 8, 32, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(.7, '#fff'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: '#56506e', transparent: true, opacity: .42, depthWrite: false }), 400); m.frustumCulled = false; m.visible = false; m.renderOrder = 1; scene.add(m); return m; })();
const SUNWARD = Math.atan2(-4, -6), bm = new THREE.Matrix4(), bq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), SUNWARD), bp_ = new THREE.Vector3(), bs = new THREE.Vector3();
// a.lod is the demo's own level, and decides how often people are posed. The People detail option only changes a.drawn, the level they're drawn at, so it can't change what anyone does.
const SOONER = { low: .4, medium: .65, high: 1 }, levelAt = (px, was) => { const l = px > TALL[0] ? 0 : px > TALL[1] ? 1 : px > TALL[2] ? 2 : 3; return l !== was && was !== undefined && abs(px / TALL[min(l, was)] - 1) < .07 ? was : l; };
function choose() {
  const crowd = state.view === 'crowd', on = crowd && state.opt; tally.fill(0); blobs.visible = on && look.shadows !== 'off'; if (!on) { for (const a of actors) { a.seen = true; if (a.mesh.geometry !== a.body.geo) { a.lod = a.drawn = 0; a.mesh.geometry = a.ink.geometry = a.body.geo; } a.mesh.visible = a.mesh.castShadow = true; if (a.shade) a.shade.visible = false; a.ink.visible = state.ink; } if (crowd) setSun(0, hero ? hero.z - 8 : -4, 15); return; }
  camera.updateMatrixWorld(); frus.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const C = camera.position, k = 1.75 * stage.clientHeight / (2 * Math.tan(camera.fov * PI / 360)); let n = 0; const full = look.shadows === 'full', less = SOONER[look.people];
  camera.getWorldDirection(v3); const fl = hypot(v3.x, v3.z) || 1, sx = C.x + v3.x / fl * 11, sz = C.z + v3.z / fl * 11; setSun(Math.round(sx * 4) / 4, Math.round(sz * 4) / 4, 10.5);
  for (const a of actors) { const d = hypot(a.x - C.x, .9 - C.y, a.z - C.z), px = k / max(.5, d); let l = levelAt(px, a.lod);
    ball.center.set(a.x, .9, a.z); ball.radius = 1.15; const view = frus.intersectsSphere(ball), sd = hypot(a.x - sx, a.z - sz), near = sd < 9.5; ball.center.set(a.x - .6, .5, a.z - .9); ball.radius = 1.9; const shade = near && (view || frus.intersectsSphere(ball));
    if (a === hero) l = 0; if (!held) a.lod = l; if (less < 1 && a !== hero) l = max(l, levelAt(px * less, a.drawn)); a.drawn = l; if (a.mesh.geometry !== a.body.lods[l]) a.mesh.geometry = a.ink.geometry = a.body.lods[l]; a.seen = view || shade; a.mesh.visible = (view || (shade && full)) && !(hero && a !== hero && d < .8); a.mesh.castShadow = false; a.shade.visible = shade && full; if (shade) a.shade.geometry = a.body.shades[min(l, 2)]; a.ink.visible = state.ink && l < 2; if (view) tally[l]++;
    if (near ? shade && !full : view) { const s = a.size * TYPES[a.body.o.type].tall, len = 1.62 * s; bm.compose(bp_.set(a.x + sin(SUNWARD) * len * .47, .008, a.z + cos(SUNWARD) * len * .47), bq, bs.set(.5 * s, 1, len * 1.1)); blobs.setMatrixAt(n++, bm); } }
  blobs.count = n; blobs.instanceMatrix.needsUpdate = true;
}
function step(dt) {
  clock += dt; if (state.view === 'crowd') { stepCrowd(dt); Places.tickPark(clock, hero ? hero.z - 0 + cos(view_.yaw) * 20 : -15, camera); } if (exhibit.on) exhibit.on.tick(clock); choose();
  for (const p of actors) {
    if (exhibit.on && state.turn) exhibit.on.g.rotation.y += dt * .3; if (state.view !== 'crowd') { p.v += clamp((state.walk && state.view !== 'places' ? p.style.pace : 0) - p.v, -1.5 * dt, 1.1 * dt); if (state.turn && state.view !== 'places') p.mesh.rotation.y += dt * .55; }
    p.wait += dt; if (!p.seen) continue; 
    if (p.lod && p.wait < RATE[p.lod]) continue; const t = p.wait, gone = p.m2 && !p.tread ? hypot(p.mesh.position.x - p.m2.px, p.mesh.position.z - p.m2.pz) : 0; p.wait = 0; if (!p.m2 || t > .6 || gone > 1.1) runUp(p, clock); else if (t > .07) catchUp(p, t, clock); else posePerson(p, t, clock); p.bones[0].updateMatrixWorld(true); p.mesh.skeleton.dirty = true;
  }
  placePhones(); floatBubbles(dt);
}
/* ---------- Places: look at one thing at a time, with a person beside it for scale ---------- */
function clearShow() { const e = exhibit.on; if (!e) return; studio.remove(e.g); e.g.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); }); exhibit.on = null; }
function exhibit() { clearShow(); clearActors(); const e = exhibit.on = Places.showcase(state.place, state.tint); studio.add(e.g); e.tick(clock); const a = place(buildPerson({ ...me, doing: undefined }), rng(me.seed + 3)); a.v = 0; a.still = true; const b = e.box, near = b.max.x > 9; a.mesh.position.set(near ? min(b.max.x * .55, 9) : b.max.x + .75, 0, near ? b.max.z + 1.2 : clamp(b.max.z - .2, 0, 1.6)); a.tread = false; a.head = -.35; a.mesh.rotation.y = -.35; setSun(a.mesh.position.x, a.mesh.position.z, 1.8); busy(''); placeChips(); frame(); }
function aimShow(side) { const e = exhibit.on; if (!e) return; camera.fov = 26; camera.updateProjectionMatrix(); const b = e.box, w = b.max.x - b.min.x + 1.6, h = max(2, b.max.y - b.min.y), dp = b.max.z - b.min.z, half = Math.tan(13 * PI / 180), room = side ? (stage.clientWidth - 400) / stage.clientHeight : camera.aspect, d = max(h * .62 / half * (side ? 1 : 1.75), (w * .85 + dp * .4) * .56 / (half * room)) + dp * .45; const cx = (b.max.x + b.min.x) / 2 + .3, cy = b.min.y + h * .47; camera.position.set(cx + d * .42, cy + d * .16, d * .89); controls.target.set(cx, cy, 0); controls.update(); }
function placeChips() { const box = $('plist'), keep = box.scrollTop, foc = document.activeElement?.dataset?.p; box.replaceChildren(); for (const [label, src, keys] of Places.LISTS) { const d = document.createElement('div'); d.className = 'row'; const h = document.createElement('h3'); h.textContent = label; const c = document.createElement('div'); for (const k of keys) { const b = document.createElement('button'); b.textContent = src[k].name; b.dataset.p = k; b.setAttribute('aria-pressed', k === state.place); b.onclick = () => { state.place = k; exhibit(); }; c.append(b); } d.append(h, c); box.append(d); } box.scrollTop = keep; if (foc) box.querySelector(`[data-p="${foc}"]`)?.focus({ preventScroll: true }); }
$('tint').onclick = () => { state.tint++; exhibit(); };
const v3 = new THREE.Vector3(), tm = { t: performance.now(), getDelta() { const n = performance.now(), d = (n - this.t) / 1000; this.t = n; return d; } }; let ms = 0, st = 0;
function draw() { renderer.info.reset(); const steady = hero && !look.shake; if (steady) aim(0); renderer.render(scene, camera); if (steady) aim(); if (state.view === 'crowd') return; for (const a of actors) if (a.label) { v3.set(a.x, 0, a.z).project(camera); a.label.style.transform = `translate(-50%,0) translate(${((v3.x * .5 + .5) * stage.clientWidth).toFixed(1)}px,${((-v3.y * .5 + .5) * stage.clientHeight + 14).toFixed(1)}px)`; } }
let fpsT = 0, fpsN = 0, fps = 0, slowFor = 0, bench = false;
function loop() {
  requestAnimationFrame(loop); const raw = tm.getDelta(), dt = min(.05, raw), t = performance.now(); if (bench) return; meter?.(raw); if (held) { Places.tickPark(clock, hero.z + cos(view_.yaw) * 20, camera); aim(); choose(); return draw(); } step(state.slow ? dt * .25 : dt); if (hero) follow(dt); else controls.update(); draw(); ms = ms * .93 + (performance.now() - t) * .07; st += dt; if (raw < 2) { fpsT += raw; fpsN++; } if (st > .6) { st = 0; fps = fpsN / max(.001, fpsT); fpsT = fpsN = 0; adapt(); stats(); }
}
function adapt() { // if the graphics chip can't keep up in the crowd, draw slightly fewer pixels rather than drop frames
  if (state.view !== 'crowd' || !state.opt) { if (res !== DPR) { res = DPR; renderer.setPixelRatio(res); frameSize(); } return; } slowFor = fps < 50 ? slowFor + 1 : 0; if (look.sharpness === null && slowFor > 3 && res > 1) { slowFor = 0; res = max(1, res - .25); renderer.setPixelRatio(res); frameSize(); } }
const frameSize = () => renderer.setSize(stage.clientWidth, stage.clientHeight, false), short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)} million` : `${Math.round(n / 1000)}k`);
const stats = () => { if (!actors.length) return ($('stats').textContent = ''); $('stats').textContent = `${Math.round(fps)} frames a second, ${actors.length} ${actors.length > 1 ? 'people' : 'person'}, ${short(renderer.info.render.triangles)} triangles drawn${res < DPR ? `, sharpness ${Math.round(res / DPR * 100)}%` : ''}`; };

/* ---------- Benchmark ---------- */
async function runBench() {
  if (bench) return; const keep = { count: state.count, opt: state.opt, walk: state.walk, slow: state.slow }, out = [], gl = renderer.getContext(), px = new Uint8Array(4), raf = () => new Promise((r) => requestAnimationFrame(r)); if (state.view !== 'crowd') await show('crowd'); if (state.view !== 'crowd' || !pool.length) return;
  if (hero) quit(); bench = true; $('bench').disabled = true; $('result').hidden = true; state.walk = true; state.slow = false; res = DPR; renderer.setPixelRatio(DPR); frame();
  try {
    for (const [n, opt] of [[50, true], [100, true], [200, true], [300, true], [100, false]]) {
      state.count = n; state.opt = opt; fill(); busy(`Testing ${n} people${opt ? '' : ', without the savings'}`); for (let i = 0; i < 40; i++) { step(1 / 60); if (i % 8 === 0) { draw(); await raf(); } }
      const gaps = []; let last = await raf(); const end = last + 2500; while (last < end) { step(1 / 60); draw(); const t = await raf(); gaps.push(t - last); last = t; }
      // then draw flat out, waiting for the graphics chip each time, to see how much room is left
      const work = [], w0 = performance.now(); for (let i = 0; i < 30 && (i < 4 || performance.now() - w0 < 2000); i++) { const t = performance.now(); step(1 / 60); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); work.push(performance.now() - t); } await raf(); const sort = (a) => a.sort((x, y) => x - y), g = sort(gaps), w = sort(work);
      out.push({ n, opt, fps: 1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length), low: 1000 / g[floor(g.length * .97)], work: w[floor(w.length * .5)], tris: renderer.info.render.triangles, calls: renderer.info.render.calls });
    }
  } finally { Object.assign(state, keep); bench = false; $('bench').disabled = false; busy(''); if (state.view === 'crowd') fill(); }
  const b = $('bt'); b.replaceChildren(); for (const r of out) { const tr = document.createElement('tr'); for (const c of [`${r.n}${r.opt ? '' : ' (savings off)'}`, r.fps.toFixed(0), r.low.toFixed(0), `${r.work.toFixed(1)} ms`, short(r.tris)]) { const td = document.createElement('td'); td.textContent = c; tr.append(td); } b.append(tr); }
  const best = out.filter((r) => r.opt && r.work < 11 && r.low > 50).pop(); $('verdict').textContent = best ? `Smooth with ${best.n} people, with room left for the rest of the game.` : 'This device has little room to spare, even at 50 people.'; $('result').hidden = false;
  $('copy').onclick = async () => { const dbg = gl.getExtension('WEBGL_debug_renderer_info'), txt = [`Crowd Cast benchmark, ${stage.clientWidth}x${stage.clientHeight} at ${DPR}x`, dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '', 'People | fps | slowest fps | work per frame | triangles | draw calls', ...out.map((r) => `${r.n}${r.opt ? '' : ' (savings off)'} | ${r.fps.toFixed(1)} | ${r.low.toFixed(1)} | ${r.work.toFixed(1)} ms | ${r.tris} | ${r.calls}`)].join('\n'); try { await navigator.clipboard.writeText(txt); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Copy failed'; } setTimeout(() => ($('copy').textContent = 'Copy results'), 1600); };
  return out;
}
$('bench').onclick = runBench; $('shut').onclick = () => ($('result').hidden = true);

/* ---------- 23. Wardrobe ---------- */
let wearT = 0; function wear() { clearTimeout(wearT); wearT = setTimeout(() => { if (state.view !== 'wardrobe') return; const old = actors[0], a0 = old && { r: old.mesh.rotation.y, p: old.m2?.ph ?? old.phase, v: old.v, m: old.m2, hold: old.hold, prop: old.prop, type: old.body.o.type }; const b = buildPerson(me); clearActors(); const a = place(b, rng(me.seed + 3)); a.mesh.rotation.y = a0 ? a0.r : 0; if (a0) { a.phase = a0.p; a.v = a0.v; if (a0.m && a0.type === a.body.o.type) { a.m2 = a0.m; a.hold = a0.hold; a.prop = a0.prop; } } // same stride, new clothes
 a.act = me.doing ? doing(a, me.doing) : null; a.gaze = a.act?.pitch != null ? { pitch: a.act.pitch } : null; chips(); }, old_() ? 10 : 0); } const old_ = () => actors.length;
const named = (o) => Object.keys(o).map((k) => [k, o[k] ? o[k].name : 'None']), cap = (s) => s[0].toUpperCase() + s.slice(1);
const ROWS = [['Body', 'type', () => named(TYPES)], ['Hair', 'hair', () => (TYPES[me.type].sex === 'f' ? HAIR_F : HAIR_M.concat('afro')).map((k) => [k, { sidepart: 'Side part', quiff: 'Quiff' }[k] || cap(k)])], ['Beard', 'beard', () => (TYPES[me.type].sex === 'f' ? [] : [[null, 'None'], ['full', 'Short'], ['big', 'Big'], ['goatee', 'Goatee'], ['tash', 'Moustache']])], ['Top', 'top', () => named(TOPS).filter(([k]) => k !== 'dress' || TYPES[me.type].sex === 'f')], ['Layer', 'outer', () => named(OUTERS)], ['Bottom', 'bottom', () => (TOPS[me.top].dress ? [] : named(BOTTOMS).filter(([k]) => !BOTTOMS[k].skirt || TYPES[me.type].sex === 'f'))], ['Shoes', 'shoes', () => named(SHOES)], ['Hat', 'hat', () => named(HATS)], ['Glasses', 'glasses', () => named(GLASSES)], ['Bag', 'bag', () => named(BAGS)], ['Doing', 'doing', () => [[undefined, 'Nothing'], ...['phone', 'photo', 'hips', 'pocket', 'strap', 'shade', 'point', 'talk'].filter((k) => (k !== 'strap' || me.bag === 'backpack') && (k !== 'pocket' || !(TOPS[me.top].dress || BOTTOMS[me.bottom].skirt)) && (k !== 'shade' || me.hat === 'none')).map((k) => [k, GEST[k].name])]]];
const TINTS = ['#f7f3ea', '#2f3440', '#e14b3c', '#ee8b3c', '#ffb63d', '#5a9e5c', '#3f9c95', '#3f6fa8', '#7a5aa8', '#d9477a', '#a98d63', '#6b4a32'], SW_ROWS = [['Skin', () => SKINS, () => me.skin, (c) => (me.skin = c)], ['Hair color', () => HAIRS, () => me.hairColor, (c) => (me.hairColor = c)], ['Top color', () => TINTS, () => me.colors.top.col, (c) => (me.colors.top.col = c)], ['Layer color', () => (OUTERS[me.outer] ? TINTS : []), () => me.colors.outer.col, (c) => (me.colors.outer.col = c)], ['Bottom color', () => (TOPS[me.top].dress ? [] : DENIMS.slice(0, 3).concat(TINTS.filter((_, i) => [0, 1, 2, 5, 10, 11].includes(i)))), () => me.colors.bottom.col, (c) => (me.colors.bottom.col = c)]], PATS = [['', 'Plain'], ['stripes', 'Stripes'], ['wide', 'Wide stripes'], ['block', 'Two-tone'], ['graphic', 'Print'], ['raglan', 'Raglan'], ['plaid', 'Plaid'], ['dots', 'Dots'], ['floral', 'Floral']];
function chips() {
  const box = $('rows'), keep = box.scrollTop, foc = document.activeElement?.dataset?.k; box.replaceChildren(); const row = (label, kids) => { if (!kids.length) return; const d = document.createElement('div'); d.className = 'row'; const h = document.createElement('h3'); h.textContent = label; const c = document.createElement('div'); c.append(...kids); d.append(h, c); box.append(d); };
  const chip = (t, on, fn, k) => { const b = document.createElement('button'); b.textContent = t; b.dataset.k = k; b.setAttribute('aria-pressed', on); b.onclick = fn; return b; };
  const dots = (i) => { const [l, list, get, set] = SW_ROWS[i]; row(l, list().map((c, j) => { const b = chip('', get() === c, () => { set(c); wear(); }, l + j); b.className = 'dot'; b.style.background = c; b.setAttribute('aria-label', `${l} ${j + 1}`); return b; })); };
  for (const [l, k, f] of ROWS) { row(l, f().map(([v, t]) => chip(t, me[k] === v, () => { me[k] = v; if (k === 'type') { const f2 = TYPES[v].sex === 'f'; me.face = rollFace(rng(me.seed * 31 + 7), TYPES[v]); if (!(f2 ? HAIR_F : HAIR_M.concat('afro')).includes(me.hair)) me.hair = f2 ? 'long' : 'crop'; if (f2) { me.beard = null; me.stubble = false; } else { if (me.top === 'dress') me.top = 'tee'; if (BOTTOMS[me.bottom].skirt) me.bottom = 'chinos'; } } wear(); }, k + v))); if (k === 'type') dots(0); if (k === 'hair') dots(1); if (k === 'top') { row('Pattern', PATS.map(([v, t]) => chip(t, (me.colors.top.pat || '') === v, () => { me.colors.top.pat = v; wear(); }, 'pat' + v))); dots(2); } if (k === 'outer') dots(3); if (k === 'bottom') dots(4); }
  box.scrollTop = keep; if (foc) box.querySelector(`[data-k="${CSS.escape(foc)}"]`)?.focus({ preventScroll: true });
}
$('person').onclick = () => { me = rollPerson(floor(Math.random() * 1e6)); wear(); }; $('outfit').onclick = () => { rollOutfit(me, rng(floor(Math.random() * 1e6))); if (TYPES[me.type].sex !== 'f' && BOTTOMS[me.bottom].skirt) me.bottom = 'chinos'; wear(); };
document.querySelectorAll('nav [data-view]').forEach((b) => (b.onclick = () => { if (!bench) show(b.dataset.view); }));
const toggle = (id, k, fn) => { const b = $(id); b.setAttribute('aria-pressed', state[k]); b.onclick = () => { state[k] = !state[k]; b.setAttribute('aria-pressed', state[k]); fn?.(); }; };
toggle('walk', 'walk'); toggle('slow', 'slow'); toggle('turn', 'turn', () => { if (!state.turn && state.view !== 'crowd') actors.forEach((a) => (a.mesh.rotation.y = 0)); }); toggle('opt', 'opt'); const counts = () => document.querySelectorAll('[data-n]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.n === state.count)); document.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { if (bench) return; state.count = +b.dataset.n; counts(); if (pool.length >= 36) { const on = !!hero; fill(); if (on) join(); } })); counts(); toggle('ink', 'ink', () => actors.forEach((a) => (a.ink.visible = state.ink)));
$('again').onclick = () => { state.seed++; if (state.view === 'crowd') { clearActors(); pool.forEach(drop); pool = []; } if (state.view === 'wardrobe') $('person').onclick(); else show(state.view); };
/* ---------- Walking through the crowd yourself ----------
   Bumps are physical: how hard depends on how fast the two people close and how heavy they are.
   The shove goes into the same balance and stepping system that everyone walks with. */
const input = { x: 0, y: 0, hurry: false, keys: new Set(), stick: null, yaw: 0, pitch: 0 }, tallyUp = { bumps: 0, dist: 0 }, view_ = { yaw: PI, x: 0, z: 0, kick: 0 };
const mass = (p) => (TYPES[p.body.o.type].sex === 'f' ? 64 : 78) * (1 + TYPES[p.body.o.type].heavy * 1.7) * p.size, girth = (p) => .2 + .052 * p.body.B.wide * (1 + max(0, TYPES[p.body.o.type].heavy) * 1.6);
const blind = (p) => p.act?.kind === 'phone' || p.act === p.habit && p.habit?.R === 'phone' || (p.react && p.react.t0 < .5); // busy with a phone: won't see you coming
function join() {
  if (state.view !== 'crowd' || pool.length < 36 || bench) return; if (hero) quit(); const b = buildPerson({ ...me, doing: undefined }, false); b.lods = [b.geo, b.geo, b.geo, b.geo]; b.shades = [0, 0, 0].map(() => { const g = new THREE.BufferGeometry(); for (const k in b.geo.attributes) g.setAttribute(k, b.geo.attributes[k]); g.setIndex(b.geo.index); return g; });
  b.mat.userData.solid = { value: 1 }; const h = place(b, rng(me.seed + 1)); hero = h; Object.assign(h, { v: 0, x: 0, z: 11, vx: 0, vz: 0, head: PI, dir: -1, slot: [0, 0], party: null, habit: null, act: null, tread: false, kx: 0, kz: 0, stun: 0, sp: 0, spin: 0, headTo: PI, brisk: true, slip: 0, ahead: (t, o) => lookAhead(h, t, o), want: { G: PI, y: PI, going: false, top: 0 }, held: 0, lastPhi: undefined }); h.mesh.scale.setScalar(h.size); h.mesh.position.set(0, 0, 11); h.mesh.rotation.y = PI; h.look = 0; Object.assign(view_, { yaw: PI, x: 0, z: 11, kick: 0 }); input.yaw = input.pitch = 0; tallyUp.bumps = tallyUp.dist = 0;
  for (const p of actors) if (p !== h && hypot(p.x, near_(p.z - 11)) < 2.2) { p.x += p.x >= 0 ? 2 : -2; p.x = clamp(p.x, -5.6, 5.6); if (p.party) p.party.x = p.x; if (p.spot) p.spot[0] = p.x; }
  controls.enabled = false; document.body.dataset.play = '1'; $('play').textContent = 'Stop playing'; $('play').setAttribute('aria-pressed', 'true'); $('hud').hidden = false; $('hint').hidden = false; clearTimeout(join.t); join.t = setTimeout(() => ($('hint').hidden = true), 9000); hud(); state.walk = true; $('walk').setAttribute('aria-pressed', 'true');
}
function quit() {
  if (!hero) return; const h = hero; hero = null; uSee.value.w = 0; actors.splice(actors.indexOf(h), 1); scene.remove(h.mesh); h.mesh.skeleton.dispose(); drop(h.body); controls.enabled = true; centre = -15; input.keys.clear(); input.stick = null; input.x = input.y = 0; $('stick').hidden = true; delete document.body.dataset.play; $('play').textContent = 'Walk through it'; $('play').setAttribute('aria-pressed', 'false'); $('hud').hidden = $('hint').hidden = true; for (const b of bubbles) b.t = 9;
  for (const g of groups) { const z = wrapZ(g.z), k = z - g.z; g.z = z; if (g.mode === 'pause') { g.cz += k; g.sight[1] += k; for (const p of g.m) { p.z += k; p.spot[1] += k; } } } for (const p of actors) { if (!p.still) p.z = wrapZ(p.z); p.react = null; } frame();
}
const hud = () => { $('hud').textContent = `${Math.round(tallyUp.dist)} m, ${tallyUp.bumps} ${tallyUp.bumps === 1 ? 'bump' : 'bumps'}`; };

function knocked(p, dt) { // being pushed along, and losing that speed as the feet catch up
  const k = hypot(p.kx || 0, p.kz || 0); if (k < .04) { p.kx = p.kz = 0; p.pv = undefined; return; } p.x = clamp(p.x + p.kx * dt, -5.9, 5.9); p.z += p.kz * dt; const f = exp(-dt * 3.4); p.kx *= f; p.kz *= f; p.pv = max(p.v, k);
}
function reacting(p, dt) {
  const a = p.react; a.t0 += dt; a.stop -= dt; if (hero) { const y = wrapPi(Math.atan2(hero.x - p.x, hero.z - p.z) - p.mesh.rotation.y); p.gaze = a.t0 < a.look && abs(y) < 2.6 ? { yaw: y, pitch: -.02 } : null; } if (a.act && a.t0 > a.from && !a.on) { a.on = true; p.act = a.act; } if (a.t0 > a.to && a.on && !a.off) { a.off = true; p.act = null; }
  if (a.t0 > a.end) { p.react = null; p.actT = .5; p.gaze = null; p.act = p.still ? null : p.habit; }
}
const LINES = { soft: ['Oh!', 'Excuse me', 'Whoops'], bump: ['Hey!', 'Watch it!', 'Oof!', 'Careful!'], hard: ['Hey!!', 'Slow down!', 'Seriously?!', 'What the…'], phone: ['Huh?', 'Oh, sorry!', 'My bad'], cut: ['Um…', 'Excuse you'], me: ['Sorry!', 'Oops, sorry!', 'Pardon me'] };
function collide(p, nx, nz, hard) { // n points from the player to the other person
  const now = clock; if (now - (p.lastBump ?? -9) < 1.3) return; p.lastBump = now; const mh = mass(hero), mp = mass(p), share = mh / (mh + mp), side = sign(cross([sin(p.head), 0, cos(p.head)], [-nx, 0, -nz])[1]) || 1, wasBlind = blind(p), soft = hard < .95, big = hard > 2.6, r = Math.random;
  const kick = clamp(hard, .3, 3.2); p.kx = nx * kick * share * (soft ? .45 : 1.0); p.kz = nz * kick * share * (soft ? .45 : 1.0); p.hit = { x: nx, z: nz, k: clamp(kick * share * 1.15, .15, 1.7), twist: side * .9 }; if (!p.still) p.v *= soft ? .7 : .25;
  const hs = sign(cross([sin(hero.mesh.rotation.y), 0, cos(hero.mesh.rotation.y)], [nx, 0, nz])[1]) || 1; hero.hit = { x: -nx, z: -nz, k: clamp(kick * (1 - share) * 1.1, .12, 1.6), twist: hs * .9 }; const away = kick * (1 - share); hero.kx -= nx * away * .8; hero.kz -= nz * away * .8; const keep = soft ? .85 : big ? .3 : .55; hero.sp *= keep;  hero.stun = soft ? .06 : big ? .55 : .28; view_.kick = clamp(hard * .035, 0, .1);
  const face = !soft && (big || r() < .5), arm = side > 0 ? 'R' : 'L', act = soft ? null : wasBlind ? { [arm]: 'palm' } : pick(r, [{ L: 'whatup', R: 'whatup' }, { L: 'whatup', R: 'whatup' }, { [arm]: 'rub' }, { L: 'hips', R: 'hips' }]);
  p.act = null; p.react = { t0: 0, look: soft ? .9 : big ? 3.4 : 2.4, stop: soft ? .15 : big ? 2.5 : 1.5, face, act, from: .55, to: big ? 2.9 : 2.0, end: soft ? 1.0 : big ? 3.6 : 2.6 }; if (p.still) p.react.face = !soft;
  if (!soft || r() < .5) say(p, pick(r, LINES[wasBlind ? 'phone' : soft ? 'soft' : big ? 'hard' : 'bump']), .12); if (!soft) { tallyUp.bumps++; hud(); if (r() < .7) say(hero, pick(r, LINES.me), .55); hero.act = { [hs > 0 ? 'L' : 'R']: 'palm' }; hero.actEnd = now + 1.5; hero.gaze = { yaw: 0 }; hero.eyes = p; hero.eyesEnd = now + 1.1; }
  if (p.party) for (const q of p.party.m) if (q !== p && !q.react && !soft) q.react = { t0: 0, look: 1.4 + r(), stop: .8, face: false, act: null, from: 9, to: 9, end: 1.9 + r() };
}
// What is in the way. Given where someone wants to go, returns the direction they really can: along a wall, or around a bench. Close to zero means straight into it.
const BODY = .25;
function wayFrom(x, z, gx, gz) {
  const R = .3; if (gx && !Places.open(x + gx * R + sign(gx) * .02, z)) gx = 0; if (gz && !Places.open(x, z + gz * R)) gz = 0; if (gx && gz && !Places.open(x + gx * R, z + gz * R)) { if (abs(gx) > abs(gz)) gz = 0; else gx = 0; }
  for (let i = 0; i < 2; i++) Places.solidsNear(x, z, 1, (dx, dz, r) => { const d = hypot(dx, dz) || 1, gap = d - r - BODY; if (gap > .16) return; const nx = dx / d, nz = dz / d, into = gx * nx + gz * nz; if (into <= 0) return; gx -= nx * into; gz -= nz * into; });
  return [gx, gz, hypot(gx, gz)];
}
// One small step of steering. The same rule moves the player and looks ahead for the feet, so they always know where the body is going.
function steer(q, w, dt) {
  let G = w.G, ease = 1; if (w.going) { const [gx, gz, l] = wayFrom(q.x, q.z, sin(G), cos(G)); if (l < .34) ease = 0; else if (l < .995) { G = Math.atan2(gx, gz); ease = lerp(.65, 1, l); } }
  let e = w.going ? wrapPi(G - q.head) : 0; const front = wrapPi(w.y - q.head);
  if (w.going) { if (abs(e) > 1.9 && abs(front) > .1 && abs(front) < 2 && abs(wrapPi(G - w.y)) < 2) { const k = sign(front); e = k * (((k * e) % TAU + TAU) % TAU); } else if (abs(e) > 2.7 && abs(q.spin) > .3) e = abs(e) * sign(q.spin); } // swapping sides turns through straight ahead
  const c = abs(e), most = lerp(3.4, lerp(FEEL.small, FEEL.big, smoothstep(.7, 1.4, c)), clamp(q.sp / 1.5)); q.spin += clamp(clamp(e * FEEL.gain, -most, most) - q.spin, -FEEL.snap * dt, FEEL.snap * dt); if (w.stun) q.spin *= exp(-dt * 8); q.head = wrapPi(q.head + q.spin * dt);
  q.slip += (clamp(e * .5, -FEEL.slip, FEEL.slip) - q.slip) * (1 - exp(-dt * 10)); // the path leads the body a little into a turn
  const want = w.going ? min(w.cap ?? 9, w.top * ease) * (1 - .35 * smoothstep(.7, 1.5, c) - .45 * smoothstep(1.7, 2.6, c)) * (1 - FEEL.slow * smoothstep(.6, 2, abs(q.spin))) : 0; q.sp += clamp(want - q.sp, -(ease && !(w.cap < 1) ? 8 : 16) * dt, 7 * dt); advance(q, sin(q.head + q.slip) * q.sp * dt, cos(q.head + q.slip) * q.sp * dt);
}
// move, but never through anything
// how far someone standing here would overlap the nearest thing
function overlap(x, z) { let m = 0; Places.solidsNear(x, z, .6, (ax, az, r) => { m = max(m, r + BODY - hypot(ax, az)); }); return m; }
function advance(q, dx, dz) {
  const x0 = q.x, z0 = q.z, was = overlap(x0, z0);
  const x = q.x + dx, z = q.z + dz; if (Places.open(x, z)) { q.x = x; q.z = z; } else if (Places.open(x, q.z)) q.x = x; else if (Places.open(q.x, z)) q.z = z;
  Places.solidsNear(q.x, q.z, .6, (ax, az, r) => { const d = hypot(ax, az), o = r + BODY - d; if (o > 0 && d > 1e-4) { const nx = q.x - ax / d * o, nz = q.z - az / d * o; if (Places.open(nx, nz)) { q.x = nx; q.z = nz; } } });
  const now = overlap(q.x, q.z); if (now > .02 && now >= was - 1e-4) { q.x = x0; q.z = z0; if (was > .02) q.x -= sign(q.x) * .012; } // no room to squeeze past
}
// where the body will be, and which way it will face, t seconds from now
function lookAhead(h, t, out) { const q = { head: h.head, spin: h.spin, sp: h.sp, slip: h.slip, x: h.x, z: h.z }, n = max(1, Math.ceil(t / .03)), d = t / n; for (let i = 0; i < n; i++) steer(q, h.want, d); out.x = q.x - h.x + (h.kx || 0) * min(t, .25); out.z = q.z - h.z + (h.kz || 0) * min(t, .25); out.h = q.head; return out; }
function stepHero(dt) {
  const h = hero, K = input.keys, has = (...k) => k.some((c) => K.has(c)); let ix = 0, iy = 0, hurry = has('ShiftLeft', 'ShiftRight'); if (has('KeyA', 'ArrowLeft')) ix--; if (has('KeyD', 'ArrowRight')) ix++; if (has('KeyW', 'ArrowUp')) iy++; if (has('KeyS', 'ArrowDown')) iy--; if (input.stick) { ix = input.x; iy = input.y; hurry = input.hurry; } let l = hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; l = 1; }
  h.stun = max(0, h.stun - dt); const top = (hurry ? 2.45 : FEEL.top) * (h.stun > 0 ? .4 : 1), y = view_.yaw, fx = sin(y), fz = cos(y), gx = fx * iy - fz * ix, gz = fz * iy + fx * ix, going = l > .05, body = h.m2 ? h.m2.h : h.head;
  // He always walks the way people do: an ordinary stride along a path that bends. Steering changes how the path curves, never how the legs work.
  const phi = Math.atan2(-ix, iy); if (!going) h.held = 0; else { if (!(abs(wrapPi(phi - h.lastPhi)) < .35)) h.held = h.sp < .5 ? 1 : 0; h.held += dt; h.lastPhi = lerp(h.lastPhi === undefined || abs(phi - h.lastPhi) > .35 ? phi : h.lastPhi, phi, .1); }
  const soft = phi * (abs(phi) > 2 ? 1 : lerp(.85, 1, smoothstep(.2, .6, h.held))), G = y + soft;
  h.headTo = going ? G : h.head; h.want = { G, y, going, top: l * top, stun: h.stun > .3, cap: h.cap }; const from_ = [h.x, h.z]; steer(h, h.want, dt); h.vx = sin(h.head + h.slip) * h.sp; h.vz = cos(h.head + h.slip) * h.sp;
  const kf = exp(-dt * 3.4); h.kx *= kf; h.kz *= kf; if (hypot(h.kx, h.kz) < .03) h.kx = h.kz = 0; if (h.kx || h.kz) advance(h, h.kx * dt, h.kz * dt); h.v = h.sp < .03 && !going ? 0 : h.sp; h.pv = max(h.v, hypot(h.kx, h.kz)); tallyUp.dist += h.sp * dt; h.dir = cos(h.head) >= 0 ? 1 : -1;
  // contact
  const at = rowOf(wrapZ(h.z)), me_ = girth(h); for (let k = max(0, at - 1); k <= min(rows.length - 1, at + 1); k++) for (const p of rows[k]) { if (p === h) continue; const dx = p.x - h.x, dz = p.z - h.z, d = hypot(dx, dz), R = me_ + girth(p); if (d >= R || d < 1e-4) continue; const nx = dx / d, nz = dz / d, pvx = p.wx || 0, pvz = p.wz || 0, close = (h.vx - pvx) * nx + (h.vz - pvz) * nz, share = mass(h) / (mass(h) + mass(p)), o = R - d; h.x -= nx * o * (1 - share); h.z -= nz * o * (1 - share); p.x = clamp(p.x + nx * o * share, -5.9, 5.9); p.z += nz * o * share; if (close > .22) collide(p, nx, nz, close); else if (close > 0) h.sp = max(0, h.sp - close * .5 * max(0, nx * sin(h.head) + nz * cos(h.head))); }
  if (!Places.open(h.x, h.z)) [h.x, h.z] = from_; // people can't push you through a wall either
  // held up by someone standing there: slow to the pace you're really making, so the feet don't walk on without you
  { const made = ((h.x - from_[0]) * sin(h.head + h.slip) + (h.z - from_[1]) * cos(h.head + h.slip)) / max(dt, 1e-4); h.made = lerp(h.made ?? h.sp, made, 1 - exp(-dt * 14)); h.cap = h.stun <= 0 && h.made < h.sp - .25 ? max(.0, h.made + .1) : min(9, (h.cap ?? 9) + dt * 5); if (h.cap > 2.6) h.cap = 9; }
  // cutting through people who are talking
  for (const g of groups) if (g.mode === 'pause' && g.kind === 'chat' && hypot(g.cx - h.x, g.cz - h.z) < .55 && clock - (g.cut ?? -99) > 12) { g.cut = clock; say(pick(Math.random, g.m), pick(Math.random, LINES.cut), .2); for (const p of g.m) if (!p.react) p.react = { t0: 0, look: 2, stop: 0, face: false, act: null, from: 9, to: 9, end: 2.2 }; }
  if (h.act && clock > h.actEnd) h.act = null; h.gaze = h.eyes && clock < h.eyesEnd ? { yaw: wrapPi(Math.atan2(h.eyes.x - h.x, h.eyes.z - h.z) - h.mesh.rotation.y), pitch: 0 } : null; h.mesh.position.set(h.x, 0, h.z); h.mesh.rotation.y = h.m2 ? h.m2.h : h.head; hud();
}
// puts the camera behind the player. The crowd always goes by the shaken camera, and draw() steadies it when Camera shake is off, so that can't change what anyone does.
function aim(kick = view_.kick) {
  const y = view_.yaw + input.yaw, tall = camera.aspect < .8, D = tall ? 5.6 : 4.5, up = 2.45 + input.pitch * 2.2, sx = kick * sin(clock * 61), sy = kick * sin(clock * 47); camera.clearViewOffset(); if (camera.fov !== (tall ? 46 : 40)) { camera.fov = tall ? 46 : 40; camera.updateProjectionMatrix(); }
  camera.position.set(view_.x - sin(y) * D + sx, max(.9, up) + sy, view_.z - cos(y) * D); camera.lookAt(view_.x + sin(y) * 2.2, 1.12, view_.z + cos(y) * 2.2); camera.updateMatrixWorld(); const e = eye_.set(hero.x, .98 * hero.size, hero.z).applyMatrix4(camera.matrixWorldInverse); uSee.value.set(-e.x, -e.y, -e.z, 1);
}
function follow(dt) { // the camera sits behind, and only swings round when you really change direction
  const h = hero, v = hypot(h.vx, h.vz), off = v > .4 ? wrapPi(Math.atan2(h.vx, h.vz) - view_.yaw) : 0; if (!input.drag) view_.yaw = wrapPi(view_.yaw + sign(off) * .6 * smoothstep(.6, 1.4, abs(off)) * (1 - smoothstep(2, 2.7, abs(off))) * dt);
  const f = 1 - exp(-dt * 9); view_.x += (h.x - view_.x) * f; view_.z += (h.z - view_.z) * f; view_.kick *= exp(-dt * 7); aim(); const want = h.z + cos(view_.yaw) * 20; centre += clamp(want - centre, -dt * 26, dt * 26);
}

/* ---------- Speech bubbles ---------- */
const eye_ = new THREE.Vector3(), bubbles = [], words = new Map();
function say(p, text, wait) {
  let t = words.get(text); if (!t) { const c = document.createElement('canvas'); c.width = 384; c.height = 160; const x = c.getContext('2d'); x.font = '800 54px Figtree, system-ui, sans-serif'; const w = min(360, x.measureText(text).width + 56), l = (384 - w) / 2; x.fillStyle = '#fffdf7'; x.beginPath(); x.roundRect(l, 14, w, 98, 34); x.fill(); x.beginPath(); x.moveTo(172, 106); x.lineTo(192, 148); x.lineTo(216, 106); x.fill(); x.fillStyle = '#1d2f3d'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 192, 66, 330); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; words.set(text, t); }
  let b = bubbles.find((q) => q.t > q.life); if (!b) { if (bubbles.length > 9) return; const m = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false })); m.renderOrder = 5; m.center.set(.5, 0); scene.add(m); bubbles.push(b = { m }); } for (const q of bubbles) if (q !== b && q.p === p) q.t = 99; Object.assign(b, { p, t: -(wait || 0), life: 1.7 }); b.m.material.map = t; b.m.material.needsUpdate = true;
}
function floatBubbles(dt) { for (const b of bubbles) { b.t += dt; const on = b.t > 0 && b.t < b.life && actors.includes(b.p) && state.view === 'crowd'; b.m.visible = on; if (!on) continue; const s = min(1, b.t * 9) * (1 + .18 * max(0, 1 - b.t * 6)) * min(1, (b.life - b.t) * 7), d = camera.position.distanceTo(b.p.mesh.position), k = clamp(d / 5, .75, 2) * .78; b.m.scale.set(k * s, k * s * 160 / 384, 1); b.m.position.set(b.p.x, b.p.body.B.headAt[1] * b.p.size + .34 + b.t * .04, b.p.z); b.k = k; b.d = d; }
  // two bubbles never cover each other: the one farther away moves up
  const on = bubbles.filter((b) => b.m.visible).sort((a, b) => a.d - b.d); for (const b of on) { const e = eye_.copy(b.m.position).applyMatrix4(camera.matrixWorldInverse); b.sx = e.x / -e.z; b.sy = e.y / -e.z; b.w = b.k * .47 / -e.z; b.hh = b.k * .40 / -e.z; b.depth = -e.z; }
  for (let i = 1; i < on.length; i++) for (let j = 0; j < i; j++) { const a = on[i], b = on[j]; if (abs(a.sx - b.sx) < a.w + b.w && abs(a.sy - b.sy) < max(a.hh, b.hh)) { const up = b.sy + max(a.hh, b.hh) - a.sy; a.sy += up; a.m.position.y += up * a.depth; } } }

/* ---------- Controls ---------- */
const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
addEventListener('keydown', (e) => { if (!hero || held) return; if (e.code === 'Escape' && !game) return quit(); if (KEYS.includes(e.code)) { input.keys.add(e.code); if (!e.metaKey && !e.ctrlKey) e.preventDefault(); $('hint').hidden = true; } }); addEventListener('keyup', (e) => input.keys.delete(e.code)); addEventListener('blur', () => input.keys.clear());
stage.addEventListener('pointerdown', (e) => { if (!hero) return; if (e.pointerType === 'mouse') { input.drag = { x: e.clientX, y: e.clientY, a: view_.yaw, b: input.pitch, id: e.pointerId }; } else if (!input.stick) { input.stick = { x: e.clientX, y: e.clientY, id: e.pointerId }; input.x = input.y = 0; const s = $('stick'); s.hidden = false; s.style.left = `${e.clientX}px`; s.style.top = `${e.clientY}px`; s.firstElementChild.style.transform = ''; $('hint').hidden = true; } else if (!input.drag) input.drag = { x: e.clientX, y: e.clientY, a: view_.yaw, b: input.pitch, id: e.pointerId }; stage.setPointerCapture?.(e.pointerId); });
stage.addEventListener('pointermove', (e) => { if (input.drag && e.pointerId === input.drag.id) { view_.yaw = wrapPi(input.drag.a - (e.clientX - input.drag.x) * .006); input.pitch = clamp(input.drag.b + (e.clientY - input.drag.y) * .004, -.6, 1); } const s = input.stick; if (s && e.pointerId === s.id) { let x = (e.clientX - s.x) / 46, y = (s.y - e.clientY) / 46; const l = hypot(x, y); input.hurry = l > 1.35; if (l > 1) { x /= l; y /= l; } input.x = x; input.y = y; const k = min(l, 1.5) * 46 / max(l, .01); $('stick').firstElementChild.style.transform = `translate(${(e.clientX - s.x) * (l > 0 ? k / 46 : 0)}px,${(e.clientY - s.y) * (l > 0 ? k / 46 : 0)}px)`; $('stick').dataset.fast = input.hurry ? '1' : ''; } });
const lift = (e) => { if (input.drag && e.pointerId === input.drag.id) input.drag = null; if (input.stick && e.pointerId === input.stick.id) { input.stick = null; input.x = input.y = 0; input.hurry = false; $('stick').hidden = true; } }; stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);

$('play').onclick = () => (hero ? quit() : join());
addEventListener('resize', () => { frame(); if (state.view === 'types') layout(); });
/* ---------- Graphics options: options.ts keeps them and options-menu.ts is their menu. They change what is drawn, never what happens. ---------- */
function applyLook() {
  const was = look; look = options.look; state.ink = game ? look.outlines : state.ink; Places.setScenery(look.scenery === 'reduced'); Places.setShade(look.shadows !== 'off');
  if (look.sharpness !== was.sharpness) { res = look.sharpness ?? DPR; slowFor = 0; renderer.setPixelRatio(res); frameSize(); }
  sun.castShadow = look.shadows === 'full'; if (!sun.castShadow && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  // painting the tiles takes a moment, so the menu gets to show the choice first
  clearTimeout(painting); painting = test ? 0 : setTimeout(paintLook, 60); if (test) paintLook();
}
const paintLook = () => { clearTimeout(painting); Places.setTiles(look.surface === 'fine' ? 512 : 256); };
function hold(on) { // the menu is open: nothing moves, and nothing stays pressed
  held = on; if (!on) return paintLook(); input.keys.clear(); input.stick = input.drag = null; input.x = input.y = 0; input.hurry = false; $('stick').hidden = true;
}
options.onChange(applyLook); if (options.preset !== 'automatic' || test) { applyLook(); paintLook(); }
if (test) window.D = { rng, rollOutfit, buildPerson, makeActor, addLevels: (body) => addLevels(renderer, body), FEEL, Places, exhibit, state, show, step, draw, get actors() { return actors; }, camera, controls, wear, set me(v) { me = v; }, get me() { return me; }, rollPerson, THREE, BI, posePerson, scene, get pool() { return pool; }, runBench, GEST, doing, get groups() { return groups; }, get hero() { return hero; }, get centre() { return centre; }, view_, bubbles, join, quit, input, follow, options, hold, tallyUp, beginPause, fill, tally, renderer, choose, stepCrowd };
// The game opens in the crowd, already walking. Nothing on its page uses the bubbles' font weight, so it is asked for here.
if (game) document.fonts.load('800 54px Figtree').catch(() => {});
const ready = game ? show('crowd').then(join) : show('types'); if (game) ready.then(() => { addOptionsMenu(options, hold); meter = addFrameRate(options); }); if (test) ready.then(() => (window.done = 1)); else loop();
