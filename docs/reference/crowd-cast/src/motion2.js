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
