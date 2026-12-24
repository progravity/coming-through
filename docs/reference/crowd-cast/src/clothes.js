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
