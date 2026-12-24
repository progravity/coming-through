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
