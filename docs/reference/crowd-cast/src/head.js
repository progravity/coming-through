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
