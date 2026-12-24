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
