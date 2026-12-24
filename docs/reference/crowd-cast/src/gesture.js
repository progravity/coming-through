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
