/* ---------- Walking through the crowd yourself ----------
   Bumps are physical: how hard depends on how fast the two people close and how heavy they are.
   The shove goes into the same balance and stepping system that everyone walks with. */
const input = { x: 0, y: 0, hurry: false, keys: new Set(), stick: null, yaw: 0, pitch: 0 }, tallyUp = { bumps: 0, dist: 0 }, view_ = { yaw: PI, x: 0, z: 0, kick: 0 }, calm_ = matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  const hs = sign(cross([sin(hero.mesh.rotation.y), 0, cos(hero.mesh.rotation.y)], [nx, 0, nz])[1]) || 1; hero.hit = { x: -nx, z: -nz, k: clamp(kick * (1 - share) * 1.1, .12, 1.6), twist: hs * .9 }; const away = kick * (1 - share); hero.kx -= nx * away * .8; hero.kz -= nz * away * .8; const keep = soft ? .85 : big ? .3 : .55; hero.sp *= keep;  hero.stun = soft ? .06 : big ? .55 : .28; view_.kick = calm_ ? 0 : clamp(hard * .035, 0, .1);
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
function follow(dt) { // the camera sits behind, and only swings round when you really change direction
  const h = hero, v = hypot(h.vx, h.vz), off = v > .4 ? wrapPi(Math.atan2(h.vx, h.vz) - view_.yaw) : 0; if (!input.drag) view_.yaw = wrapPi(view_.yaw + sign(off) * .6 * smoothstep(.6, 1.4, abs(off)) * (1 - smoothstep(2, 2.7, abs(off))) * dt);
  const f = 1 - exp(-dt * 9); view_.x += (h.x - view_.x) * f; view_.z += (h.z - view_.z) * f; view_.kick *= exp(-dt * 7); const y = view_.yaw + input.yaw, tall = camera.aspect < .8, D = tall ? 5.6 : 4.5, up = 2.45 + input.pitch * 2.2, sx = view_.kick * sin(clock * 61), sy = view_.kick * sin(clock * 47); camera.clearViewOffset(); if (camera.fov !== (tall ? 46 : 40)) { camera.fov = tall ? 46 : 40; camera.updateProjectionMatrix(); }
  camera.position.set(view_.x - sin(y) * D + sx, max(.9, up) + sy, view_.z - cos(y) * D); camera.lookAt(view_.x + sin(y) * 2.2, 1.12, view_.z + cos(y) * 2.2); camera.updateMatrixWorld(); const e = eye_.set(h.x, .98 * h.size, h.z).applyMatrix4(camera.matrixWorldInverse); uSee.value.set(-e.x, -e.y, -e.z, 1); const want = h.z + cos(view_.yaw) * 20; centre += clamp(want - centre, -dt * 26, dt * 26);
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
addEventListener('keydown', (e) => { if (!hero) return; if (e.code === 'Escape') return quit(); if (KEYS.includes(e.code)) { input.keys.add(e.code); if (!e.metaKey && !e.ctrlKey) e.preventDefault(); $('hint').hidden = true; } }); addEventListener('keyup', (e) => input.keys.delete(e.code)); addEventListener('blur', () => input.keys.clear());
stage.addEventListener('pointerdown', (e) => { if (!hero) return; if (e.pointerType === 'mouse') { input.drag = { x: e.clientX, y: e.clientY, a: view_.yaw, b: input.pitch, id: e.pointerId }; } else if (!input.stick) { input.stick = { x: e.clientX, y: e.clientY, id: e.pointerId }; input.x = input.y = 0; const s = $('stick'); s.hidden = false; s.style.left = `${e.clientX}px`; s.style.top = `${e.clientY}px`; s.firstElementChild.style.transform = ''; $('hint').hidden = true; } else if (!input.drag) input.drag = { x: e.clientX, y: e.clientY, a: view_.yaw, b: input.pitch, id: e.pointerId }; stage.setPointerCapture?.(e.pointerId); });
stage.addEventListener('pointermove', (e) => { if (input.drag && e.pointerId === input.drag.id) { view_.yaw = wrapPi(input.drag.a - (e.clientX - input.drag.x) * .006); input.pitch = clamp(input.drag.b + (e.clientY - input.drag.y) * .004, -.6, 1); } const s = input.stick; if (s && e.pointerId === s.id) { let x = (e.clientX - s.x) / 46, y = (s.y - e.clientY) / 46; const l = hypot(x, y); input.hurry = l > 1.35; if (l > 1) { x /= l; y /= l; } input.x = x; input.y = y; const k = min(l, 1.5) * 46 / max(l, .01); $('stick').firstElementChild.style.transform = `translate(${(e.clientX - s.x) * (l > 0 ? k / 46 : 0)}px,${(e.clientY - s.y) * (l > 0 ? k / 46 : 0)}px)`; $('stick').dataset.fast = input.hurry ? '1' : ''; } });
const lift = (e) => { if (input.drag && e.pointerId === input.drag.id) input.drag = null; if (input.stick && e.pointerId === input.stick.id) { input.stick = null; input.x = input.y = 0; input.hurry = false; $('stick').hidden = true; } }; stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
