// The Crowd Cast demo, running as the game at /play. It began as docs/reference/crowd-cast/src joined the way its build.py
// joins it. Building and moving people has moved to people/, the park to places/, and what they share with this file to shared/. The
// rest is the demo's own, unchanged except for the imports, `game`, the two places that read it (Escape, and the last lines), and the
// small hooks for the graphics options, which all read `look` or `held`.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GameOptions, browserStorage } from './options.ts';
import { addFrameRate, addOptionsMenu } from './options-menu.ts';
import { SHEET } from './people/atlas.ts';
import { BODY_TYPES as TYPES } from './people/body-types.ts';
import { DetailLevels } from './people/detail-levels.ts';
import { makeInkMaterial } from './people/material.ts';
import { doing, pickPause, rollHabit } from './people/movement/activities.ts';
import { GESTURES } from './people/movement/gestures.ts';
import { posePerson } from './people/movement/pose.ts';
import { catchUp, runUp } from './people/movement/run-up.ts';
import { makeWalker } from './people/movement/walker.ts';
import { WALKS } from './people/movement/walks.ts';
import { buildPerson as buildPersonIn } from './people/person.ts';
import { DENIMS, HAIR_COLORS as HAIRS, HAIR_F, HAIR_M, rollFace, rollOutfit, rollPerson, SKINS } from './people/recipe.ts';
import { BONE_INDEX as BI } from './people/skeleton.ts';
import { BAGS, BOTTOMS, GLASSES, HATS, OUTERS, SHOES, TOPS } from './people/wardrobe.ts';
import { COLLECTIONS } from './places/catalog.ts';
import { makeMovingCopies } from './places/moving-copies.ts';
import { Park } from './places/park/park.ts';
import { ShapeKit } from './places/shape-kit.ts';
import { TILES } from './places/tiles/tiles.ts';
import { makeCelRamp } from './shared/cel-ramp.ts';
import { clamp, lerp, smoothstep, TAU, wrapAngle as wrapPi } from './shared/math.ts';
import { pick, rng } from './shared/seeded-random.ts';
import { add, cross } from './shared/vectors.ts';

// Set on <body> by game.blade.php: the game itself, rather than the full demo at /play?demo.
const game = 'game' in document.body.dataset;
// ?demo and ?test=1 neither read nor save the player's options, so comparisons always start on Automatic.
const options = new GameOptions({ sharpness: Math.min(2, devicePixelRatio), phone: innerWidth < 700, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }, game && !new URLSearchParams(location.search).has('test') ? browserStorage() : null); let look = options.look, held = false, painting = 0, meter = null;

const { sin, cos, abs, max, min, PI, hypot, sign, floor, exp } = Math;
// what people and the park are both drawn with: the steps light falls in, and where the player is, seen from the camera, so that whatever is in between turns see-through
const rampTex = makeCelRamp(), uSee = { value: new THREE.Vector4(0, 0, 0, 0) }, inkMat = makeInkMaterial();
const newCanvas = (size) => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
const studioKit = { newCanvas, scratch: newCanvas(SHEET).getContext('2d', { willReadFrequently: true }), ramp: rampTex, seeThrough: uSee };
const buildPerson = (recipe, close = true) => buildPersonIn(recipe, studioKit, close);

// the random numbers for whatever happens in the scene. ?test=1 can give it others, and count them
let dice = Math.random; const R_ = () => dice();

// how the player handles: turn rates, how sharply they build up, how far the path leads the body into a turn, and the walking speed
const FEEL = { small: 1.4, big: 1.6, snap: 12, gain: 5, slip: .17, top: 1.9, slow: 0 };

// someone in the scene: a walker, and what the crowd keeps about them
const makeActor = (body, r) => ({ ...makeWalker(body, inkMat, r), x: 0, z: 0, vx: 0, dir: 1, lane: 0 });

const park = new Park(studioKit, innerWidth < 700 ? 256 : 512), { walkable } = park;

/* ---------- 20. Stage ---------- */
const stage = document.getElementById('stage'), $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true }); const DPR = min(2, devicePixelRatio); let res = DPR; renderer.setPixelRatio(DPR); renderer.info.autoReset = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; stage.append(renderer.domElement);
const detailLevels = new DetailLevels(renderer), addLevels = (body) => detailLevels.addTo(body);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .1, 420), controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.maxPolarAngle = 1.62; controls.minDistance = .8; controls.maxDistance = 40;
scene.add(new THREE.AmbientLight('#aeb4e6', 2.25)); const sun = new THREE.DirectionalLight('#fff0d8', 1.78); scene.add(sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .02; sun.shadow.bias = -.0006; sun.shadow.radius = 1.2;
const setSun = (x, z, s) => { sun.position.set(x + 4, 8, z + 6); sun.target.position.set(x, .8, z); const c = sun.shadow.camera; c.left = -s; c.right = s; c.top = s * .7; c.bottom = -s * .7; c.near = 1; c.far = 40; c.updateProjectionMatrix(); };
const studio = new THREE.Group(), plaza = new THREE.Group(); scene.add(studio, plaza);
const STUDIO = '#79c7c1'; { const f = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshBasicMaterial({ color: STUDIO })); f.rotation.x = -PI / 2; const s = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.ShadowMaterial({ color: '#1c4a5c', opacity: .3 })); s.rotation.x = -PI / 2; s.position.y = .002; s.receiveShadow = true; studio.add(f, s); }
plaza.add(park.group);

/* ---------- 21. State ---------- */
const test = new URLSearchParams(location.search).has('test'), state = { view: 'types', walk: true, slow: false, turn: false, ink: false, opt: true, place: 'cart-ice-cream', tint: 3, count: innerWidth < 700 ? 60 : 100, seed: 1 };
let actors = [], pool = [], me = rollPerson(23, { type: 'average' }), clock = 0, busyRun = 0; const wait = () => new Promise((r) => setTimeout(r, 0));
const drop = (b) => { (b.lods || [b.geo]).concat(b.shades || []).forEach((g) => g.dispose()); b.tex.dispose(); b.mat.dispose(); };
function clearActors() { groups = []; hero = null; const bs = new Set(actors.map((a) => a.body)); actors.forEach((a) => { scene.remove(a.mesh); a.mesh.geometry = a.body.geo; a.mesh.skeleton.dispose(); a.label?.remove(); }); actors = []; for (const b of bs) if (!pool.includes(b)) drop(b); }
// shadows are cast by a stand-in one detail level simpler. It is drawn only while shadows are being made.
const shadeMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), hideNow = (r, sc, c, g) => { g.drawRange.count = 0; }, showNow = (r, o, c, sc, g) => { g.drawRange.count = Infinity; };
function place(body, r) { const a = makeActor(body, r); a.v = state.walk ? a.style.pace : 0; a.ink.visible = state.ink; a.tread = state.view !== 'crowd'; a.lod = 0; a.wait = R_() * .05; if (body.shades) { const m = a.shade = new THREE.SkinnedMesh(body.shades[0], shadeMat); m.bindMode = 'detached'; m.bind(a.mesh.skeleton, a.mesh.bindMatrix); m.frustumCulled = false; m.boundingSphere = a.mesh.boundingSphere; m.castShadow = true; m.visible = false; m.onBeforeRender = hideNow; m.onBeforeShadow = showNow; a.mesh.add(m); } scene.add(a.mesh); actors.push(a); return a; }
const busy = (t) => { $('busy').hidden = !t; $('busy').textContent = t || ''; };
async function show(view) {
  state.view = view; const run = ++busyRun; document.querySelectorAll('nav [data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view)); $('wardrobe').hidden = view !== 'wardrobe'; $('places').hidden = view !== 'places'; clearShow(); document.body.dataset.view = view; if (hero) quit(); clearActors(); studio.visible = view !== 'crowd'; plaza.visible = view === 'crowd'; scene.background = new THREE.Color(view === 'crowd' ? '#a9dcf0' : STUDIO); scene.fog = view === 'crowd' ? new THREE.Fog('#a9dcf0', 28, 68) : null; frame();
  if (view === 'types') { const ks = Object.keys(TYPES); setSun(0, 0, 6.5); for (let i = 0; i < ks.length; i++) { busy(`Building ${i + 1} of ${ks.length}`); await wait(); if (run !== busyRun) return; const a = place(buildPerson(rollPerson(state.seed * 100 + i, { type: ks[i], walk: ['light', 'easy', 'march', 'amble', 'stroll', 'bouncy', 'sway', 'brisk', 'loose', 'bustle'][i] }), innerWidth >= 760), rng(i + state.seed)); a.i = i; const l = document.createElement('div'); l.className = 'tag'; const b = document.createElement('b'); b.textContent = TYPES[ks[i]].name; l.append(b, `${WALKS[a.body.o.walk].name.toLowerCase()} walk`); $('tags').append(l); a.label = l; layout(); if (test) continue; } }
  if (view === 'wardrobe') { setSun(0, 0, 1.8); wear(); }
  if (view === 'places') { busy('Building'); await wait(); if (run !== busyRun) return; exhibit(); }
  if (view === 'crowd') { setSun(0, -4, 15); await park.build((t) => run === busyRun && busy(t)); if (run !== busyRun) return; const N = 36; for (let i = pool.length; i < N; i++) { busy(`Dressing ${i + 1} of ${N} people`); if (i % 2 === 0) await wait(); if (run !== busyRun) return; pool.push(addLevels(buildPerson(rollPerson(state.seed * 1000 + i), false))); }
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
let centre = -15, hero = null; const SPAN = 60, wrapZ = (z) => centre + near_(z - centre), near_ = (d) => d - SPAN * Math.round(d / SPAN), rows = Array.from({ length: 22 }, () => []), rowOf = (z) => clamp(floor((z - centre + 33) / 3), 0, 21); let groups = [];
const between = (a, b) => a + (b - a) * R_();
function gather(r) { // sort the crowd into parties
  const all = actors.filter((a) => a !== hero); groups = []; let i = 0; while (i < all.length) { const x = r(), n = min(all.length - i, x < .42 ? 1 : x < .8 ? 2 : x < .93 ? 3 : 4), m = all.slice(i, i + n); i += n; const lead = m[0], g = { m, dir: lead.dir, x: lead.x, z: lead.z, vx: 0, v: 0, lane: clamp(lead.x, -5.2 + n * .3, 5.2 - n * .3), pace: m.reduce((s, a) => s + a.style.pace, 0) / n * (n > 1 ? .93 : 1), next: 3 + r() * 26, mode: 'go', t: 0, talk: 0, talkT: 0 }; g.v = state.walk ? g.pace : 0; groups.push(g);
    m.forEach((a, k) => { a.party = g; a.dir = g.dir; a.slot = n === 1 ? [0, 0] : n === 4 ? [(k % 2 ? 1 : -1) * .4, k < 2 ? .5 : -.5] : [(k - (n - 1) / 2) * .76, (k % 2 ? -1 : 1) * .1 * (n - 1)]; a.x = clamp(g.x + a.slot[0], -5.6, 5.6); a.z = g.z + a.slot[1] * g.dir; a.v = g.v; a.vx = 0; a.head = a.dir > 0 ? 0 : PI; a.habit = rollHabit(a, r); a.act = a.habit; a.gaze = a.habit?.pitch ? { pitch: a.habit.pitch } : null; a.mesh.position.set(a.x, 0, a.z); a.mesh.rotation.y = a.head; }); }
}
function beginPause(g) { // the party has come to its spot: decide what everyone does
  const n = g.m.length; g.mode = 'pause'; g.t = n > 1 ? between(9, 26) : between(5, 15); g.cx = g.m.reduce((s, a) => s + a.x, 0) / n; g.m.forEach((a) => (a.z = g.m[0].z + near_(a.z - g.m[0].z))); g.cz = g.m.reduce((s, a) => s + a.z, 0) / n; { const [x, z] = clearSpot(g.cx, g.cz, n > 1 ? .95 : .4); g.m.forEach((a) => {}); g.cx = x; g.cz = z; } const kind = n === 1 ? pickPause(g.m[0], R_) : R_() < .68 ? 'chat' : R_() < .55 ? 'sight' : 'apart'; g.kind = kind; g.talkT = 0; const away = R_() < .65 ? (g.x > 0 ? -1 : 1) * between(.5, 1.5) : between(-.8, .8); g.sight = [g.cx + sin(away) * 14, g.cz + cos(away) * 14 * g.dir];
  g.m.forEach((a, k) => { a.still = true; a.actT = 0; if (n === 1) { a.spot = clearSpot(a.x, a.z, .4); a.face = a.head + (R_() < .5 ? between(-1.2, 1.2) : 0); a.act = doing(a, kind); if (kind === 'photo' || kind === 'shade') { a.face = Math.atan2(g.sight[0] - a.x, g.sight[1] - a.z); } } else if (kind === 'chat') { const open = n === 2 ? 2.35 : TAU / n, th = (k - (n - 1) / 2) * open + (g.x > 0 ? PI / 2 : -PI / 2), R = n === 2 ? .52 : .6 + n * .05; a.spot = clearSpot(g.cx + sin(th) * R, g.cz + cos(th) * R, .36); a.face = Math.atan2(g.cx - a.spot[0], g.cz - a.spot[1]) * 1; if (n === 2) a.face += 0; } else { a.spot = clearSpot(a.x, a.z, .4); a.face = kind === 'sight' ? Math.atan2(g.sight[0] - a.x, g.sight[1] - a.z) + between(-.12, .12) : a.head + between(-.5, .5); a.act = doing(a, kind === 'sight' ? (k === 0 ? 'point' : pick(R_, ['look', 'hips', 'photo', 'shade'])) : pickPause(a, R_)); if (a.act?.kind === 'shade' && a.body.o.hat !== 'none') a.act = doing(a, 'look'); } });
}
const out_ = (p, R, step = 9) => { let hit = 0; walkable.solidsNear(p.x, p.z, 1.2, (dx, dz, r) => { const d = hypot(dx, dz), o = min(step, r + R - d); if (o > 0 && d > 1e-4) { if (abs(p.x) > 4.9 && abs(p.x) > abs(p.x + dx) + .02) p.x -= sign(p.x) * min(o, .03); else { p.x -= dx / d * o; p.z -= dz / d * o; } hit = max(hit, o); } }); p.x = clamp(p.x, -5.95, 5.95); return hit; };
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
  for (const g of groups) { direct(g, dt); const go = state.walk && g.mode !== 'pause'; let lag = 0; for (const p of g.m) lag = max(lag, near_(g.z + p.slot[1] * g.dir - p.z) * g.dir); g.v += clamp((go ? g.pace * clamp(1.5 - lag, .35, 1) : 0) - g.v, -1.4 * dt, 1.1 * dt); if (go) { g.z = wrapZ(g.z + g.dir * g.v * dt); } if (g.mode === 'pause') { const k = wrapZ(g.cz) - g.cz; if (k) { g.cz += k; g.z += k; g.sight[1] += k; for (const p of g.m) { p.z += k; p.spot[1] += k; } } } const drift = g.lane + .3 * sin(g.z * .17 + g.m[0].style.seed); g.push = (g.push || 0) * exp(-dt * 1.2); if (go) walkable.solidsNear(g.x, g.z, 7, (dx, dz, R) => { const ah = dz * g.dir, room = R + .3 + g.m.length * .24; if (ah > -.8 && ah < 7 && abs(dx) < room) g.push = clamp(g.push - sign(g.x + dx) * (room - abs(dx) + .2) * 2.6 * dt, -2.2, 2.2); }); if (go) for (const h of groups) if (h.mode === 'pause') { const ah = near_(h.cz - g.z) * g.dir, dx = h.cx - g.x, room = .75 + (h.m.length > 1 ? .55 : .1) + g.m.length * .18; if (ah > -.6 && ah < 5.5 && abs(dx) < room) g.push = clamp(g.push + ((dx > 0 && g.x > -4.6) || g.x > 4.6 ? -1 : 1) * (room - abs(dx) + .15) * dt * 3.2, -2.4, 2.4); } g.x = clamp(g.x + clamp((drift + g.push - g.x) * .5, -.6, .6) * dt * min(1, g.v / .6), -5.3, 5.3); }
  for (const p of actors) {
    if (p === hero) continue; const g = p.party; if (p.react) reacting(p, dt); else attend(p, g, dt); let ax_, az_, face, want;
    if (p.still) { const ex = p.spot[0] - p.x, ez = p.spot[1] - p.z, d = hypot(ex, ez), v = d > .06 ? min(.62, d * 1.6) : 0; want = v; p.v += clamp(want - p.v, -1.8 * dt, 1.2 * dt); const k = d > .001 ? p.v / d : 0; ax_ = d > .03 ? ex * k : 0; az_ = d > .03 ? ez * k : 0; const f = 1 - exp(-dt * 5); p.wx = (p.wx || 0) + (ax_ - (p.wx || 0)) * f; p.wz = (p.wz || 0) + (az_ - (p.wz || 0)) * f; if (d <= .06 && p.v < .03) { p.v = 0; p.wx *= .8; p.wz *= .8; } if (p.react && p.react.t0 < .9) { p.wx *= .85; p.wz *= .85; } p.x += p.wx * dt; p.z += p.wz * dt; face = d > .55 ? Math.atan2(ex, ez) : p.face; }
    else {
      const err = near_(g.z + p.slot[1] * g.dir - p.z) * p.dir; want = state.walk ? clamp(g.v + err * .9, 0, 1.95) : 0; if (p.react && p.react.stop > 0) want = 0; let side = 0; const at = rowOf(p.z);
      for (let k = max(0, at - 1); k <= min(rows.length - 1, at + 1); k++) for (const q of rows[k]) { if (q === p) continue; const dx = q.x - p.x, ahead = (q.z - p.z) * p.dir, ax = abs(dx); if (q === hero) { if (blind(p) || ahead < -.2 || ahead > 3.6 || ax > .8) continue; side += (dx > 0 ? -1 : 1) * (.8 - ax) * min(2.4, 3.6 - ahead) * .85; if (ahead < 1.1 && ax < .45) want = min(want, .7); continue; } if (q.party === g) { if (ax < .5 && abs(ahead) < .45) side += (dx > 0 || (dx === 0 && p.slot[0] < q.slot[0]) ? -1 : 1) * (.5 - ax) * 1.4; continue; } if (ax > .95 || ahead > 2.8 || ahead < -.5) continue; const away = dx > 0 || (dx === 0 && p.slot[0] <= q.slot[0]) ? -1 : 1, closing = p.v - q.v * q.dir * p.dir; if (ahead > 0 && (closing > .1 || ahead < .7)) { const f = away * (.95 - ax) * (2.8 - ahead) * .8; side += f; g.push = clamp((g.push || 0) + f * dt * 1.1, -1.6, 1.6); if ((q.dir === p.dir || q.still) && ahead < 1 && ax < .5) want = min(want, q.v * .9 + (q.still ? .35 : 0)); } else if (abs(ahead) < .5) side += away * (.8 - ax) * .8; }
      for (let k = max(0, at - 1); k <= min(rows.length - 1, at + 1); k++) for (const q of rows[k]) if (q !== p && q !== hero) { const ex = p.x - q.x, ez = p.z - q.z, d = hypot(ex, ez); if (d < .46) { const f = (.46 - d) * 2.6 * dt; p.x += (abs(ex) < .02 ? p.slot[0] || .5 : ex) / max(.12, abs(ex) < .02 ? 1 : d) * f; } }
      walkable.solidsNear(p.x, p.z, 3.4, (dx, dz, R) => { const ah = dz * p.dir, room = R + .42; if (ah > -.35 && ah < 3.4 && abs(dx) < room) side += (abs(dx) < .12 || dx * (p.x + dx) > 0 ? -sign(p.x + dx) : -sign(dx)) * (room - abs(dx) + .25) * (3.6 - ah) * .8; }); const lane = clamp(g.x + p.slot[0], -5.3, 5.3), vx = clamp((lane - p.x) * .9 + side, -.62, .62) * min(1, p.v / .5); p.vx += (vx - p.vx) * (1 - exp(-dt * 2.6)); face = (p.dir > 0 ? 0 : PI) + Math.atan2(p.vx, max(.5, p.v)) * p.dir; const turned = max(0, cos(wrapPi(face - p.head))); p.v += clamp(want * (turned < .8 ? turned * .6 : 1) - p.v, -1.6 * dt, 1.15 * dt); p.x += p.vx * dt; p.z += p.dir * p.v * dt; p.wx = p.vx; p.wz = p.dir * p.v; p.z = wrapZ(p.z);
    }
    if (p.react && p.react.face && p.react.stop > 0) face = Math.atan2(hero ? hero.x - p.x : 0, hero ? hero.z - p.z : 1); knocked(p, dt);
    p.headTo = face; p.ahead ||= (t, o) => crowdAhead(p, t, o); const da = wrapPi(face - p.head), top_ = p.still ? 2.1 : 1.7; p.spin = (p.spin || 0) + (clamp(da * 5, -top_, top_) - (p.spin || 0)) * (1 - exp(-dt * 9)); p.head = wrapPi(p.head + p.spin * dt); p.x = clamp(p.x, -5.95, 5.95); out_(p, .25, 1.6 * dt); { const f = 1 - exp(-dt * 12), ax = p.x0 === undefined ? p.wx : (p.x - p.x0) / max(dt, 1e-4), az = p.z0 === undefined ? p.wz : near_(p.z - p.z0) / max(dt, 1e-4); p.rx = lerp(p.rx ?? p.wx ?? 0, clamp(ax, -3, 3), f); p.rz = lerp(p.rz ?? p.wz ?? 0, clamp(az, -3, 3), f); p.x0 = p.x; p.z0 = p.z; if (!p.kx && !p.kz) { const real = hypot(p.rx, p.rz); p.pv = real < p.v - .12 ? real : undefined; } } p.mesh.position.set(p.x, 0, p.z); p.mesh.rotation.y = p.motion ? p.motion.facing : p.head;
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
  clock += dt; if (state.view === 'crowd') { stepCrowd(dt); park.move(clock, hero ? hero.z - 0 + cos(view_.yaw) * 20 : -15, camera); } if (exhibit.on) exhibit.on.move(clock); choose();
  for (const p of actors) {
    if (exhibit.on && state.turn) exhibit.on.group.rotation.y += dt * .3; if (state.view !== 'crowd') { p.v += clamp((state.walk && state.view !== 'places' ? p.style.pace : 0) - p.v, -1.5 * dt, 1.1 * dt); if (state.turn && state.view !== 'places') p.mesh.rotation.y += dt * .55; }
    p.wait += dt; if (!p.seen) continue; 
    if (p.lod && p.wait < RATE[p.lod]) continue; const t = p.wait, gone = p.motion && !p.tread ? hypot(p.mesh.position.x - p.motion.seenX, p.mesh.position.z - p.motion.seenZ) : 0; p.wait = 0; if (!p.motion || t > .6 || gone > 1.1) runUp(p, clock, R_); else if (t > .07) catchUp(p, t, clock, R_); else posePerson(p, t, clock, R_); p.bones[0].updateMatrixWorld(true); p.mesh.skeleton.dirty = true;
  }
  placePhones(); floatBubbles(dt);
}
/* ---------- Places: look at one thing at a time, with a person beside it for scale ---------- */
function clearShow() { const e = exhibit.on; if (!e) return; studio.remove(e.group); e.group.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); }); exhibit.on = null; }
function exhibit() { clearShow(); clearActors(); const e = exhibit.on = park.showcase(state.place, state.tint); studio.add(e.group); e.move(clock); const a = place(buildPerson({ ...me, doing: undefined }), rng(me.seed + 3)); a.v = 0; a.still = true; const b = e.box, near = b.max.x > 9; a.mesh.position.set(near ? min(b.max.x * .55, 9) : b.max.x + .75, 0, near ? b.max.z + 1.2 : clamp(b.max.z - .2, 0, 1.6)); a.tread = false; a.head = -.35; a.mesh.rotation.y = -.35; setSun(a.mesh.position.x, a.mesh.position.z, 1.8); busy(''); placeChips(); frame(); }
function aimShow(side) { const e = exhibit.on; if (!e) return; camera.fov = 26; camera.updateProjectionMatrix(); const b = e.box, w = b.max.x - b.min.x + 1.6, h = max(2, b.max.y - b.min.y), dp = b.max.z - b.min.z, half = Math.tan(13 * PI / 180), room = side ? (stage.clientWidth - 400) / stage.clientHeight : camera.aspect, d = max(h * .62 / half * (side ? 1 : 1.75), (w * .85 + dp * .4) * .56 / (half * room)) + dp * .45; const cx = (b.max.x + b.min.x) / 2 + .3, cy = b.min.y + h * .47; camera.position.set(cx + d * .42, cy + d * .16, d * .89); controls.target.set(cx, cy, 0); controls.update(); }
function placeChips() { const box = $('plist'), keep = box.scrollTop, foc = document.activeElement?.dataset?.p; box.replaceChildren(); for (const { title, objects } of COLLECTIONS) { const d = document.createElement('div'); d.className = 'row'; const h = document.createElement('h3'); h.textContent = title; const c = document.createElement('div'); for (const k in objects) { const b = document.createElement('button'); b.textContent = objects[k].name; b.dataset.p = k; b.setAttribute('aria-pressed', k === state.place); b.onclick = () => { state.place = k; exhibit(); }; c.append(b); } d.append(h, c); box.append(d); } box.scrollTop = keep; if (foc) box.querySelector(`[data-p="${foc}"]`)?.focus({ preventScroll: true }); }
$('tint').onclick = () => { state.tint++; exhibit(); };
const v3 = new THREE.Vector3(), tm = { t: performance.now(), getDelta() { const n = performance.now(), d = (n - this.t) / 1000; this.t = n; return d; } }; let ms = 0, st = 0;
function draw() { renderer.info.reset(); const steady = hero && !look.shake; if (steady) aim(0); renderer.render(scene, camera); if (steady) aim(); if (state.view === 'crowd') return; for (const a of actors) if (a.label) { v3.set(a.x, 0, a.z).project(camera); a.label.style.transform = `translate(-50%,0) translate(${((v3.x * .5 + .5) * stage.clientWidth).toFixed(1)}px,${((-v3.y * .5 + .5) * stage.clientHeight + 14).toFixed(1)}px)`; } }
let fpsT = 0, fpsN = 0, fps = 0, slowFor = 0, bench = false;
function loop() {
  requestAnimationFrame(loop); const raw = tm.getDelta(), dt = min(.05, raw), t = performance.now(); if (bench) return; meter?.(raw); if (held) { park.move(clock, hero.z + cos(view_.yaw) * 20, camera); aim(); choose(); return draw(); } step(state.slow ? dt * .25 : dt); if (hero) follow(dt); else controls.update(); draw(); ms = ms * .93 + (performance.now() - t) * .07; st += dt; if (raw < 2) { fpsT += raw; fpsN++; } if (st > .6) { st = 0; fps = fpsN / max(.001, fpsT); fpsT = fpsN = 0; adapt(); stats(); }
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
let wearT = 0; function wear() { clearTimeout(wearT); wearT = setTimeout(() => { if (state.view !== 'wardrobe') return; const old = actors[0], a0 = old && { r: old.mesh.rotation.y, p: old.motion?.phase ?? old.phase, v: old.v, m: old.motion, hold: old.hold, prop: old.prop, type: old.body.o.type }; const b = buildPerson(me); clearActors(); const a = place(b, rng(me.seed + 3)); a.mesh.rotation.y = a0 ? a0.r : 0; if (a0) { a.phase = a0.p; a.v = a0.v; if (a0.m && a0.type === a.body.o.type) { a.motion = a0.m; a.hold = a0.hold; a.prop = a0.prop; } } // same stride, new clothes
 a.act = me.doing ? doing(a, me.doing) : null; a.gaze = a.act?.pitch != null ? { pitch: a.act.pitch } : null; chips(); }, old_() ? 10 : 0); } const old_ = () => actors.length;
const named = (o) => Object.keys(o).map((k) => [k, o[k] ? o[k].name : 'None']), cap = (s) => s[0].toUpperCase() + s.slice(1);
const ROWS = [['Body', 'type', () => named(TYPES)], ['Hair', 'hair', () => (TYPES[me.type].sex === 'f' ? HAIR_F : HAIR_M.concat('afro')).map((k) => [k, { sidepart: 'Side part', quiff: 'Quiff' }[k] || cap(k)])], ['Beard', 'beard', () => (TYPES[me.type].sex === 'f' ? [] : [[null, 'None'], ['full', 'Short'], ['big', 'Big'], ['goatee', 'Goatee'], ['tash', 'Moustache']])], ['Top', 'top', () => named(TOPS).filter(([k]) => k !== 'dress' || TYPES[me.type].sex === 'f')], ['Layer', 'outer', () => named(OUTERS)], ['Bottom', 'bottom', () => (TOPS[me.top].dress ? [] : named(BOTTOMS).filter(([k]) => !BOTTOMS[k].skirt || TYPES[me.type].sex === 'f'))], ['Shoes', 'shoes', () => named(SHOES)], ['Hat', 'hat', () => named(HATS)], ['Glasses', 'glasses', () => named(GLASSES)], ['Bag', 'bag', () => named(BAGS)], ['Doing', 'doing', () => [[undefined, 'Nothing'], ...['phone', 'photo', 'hips', 'pocket', 'strap', 'shade', 'point', 'talk'].filter((k) => (k !== 'strap' || me.bag === 'backpack') && (k !== 'pocket' || !(TOPS[me.top].dress || BOTTOMS[me.bottom].skirt)) && (k !== 'shade' || me.hat === 'none')).map((k) => [k, GESTURES[k].name])]]];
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
  const now = clock; if (now - (p.lastBump ?? -9) < 1.3) return; p.lastBump = now; const mh = mass(hero), mp = mass(p), share = mh / (mh + mp), side = sign(cross([sin(p.head), 0, cos(p.head)], [-nx, 0, -nz])[1]) || 1, wasBlind = blind(p), soft = hard < .95, big = hard > 2.6, r = R_;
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
  const R = .3; if (gx && !walkable.open(x + gx * R + sign(gx) * .02, z)) gx = 0; if (gz && !walkable.open(x, z + gz * R)) gz = 0; if (gx && gz && !walkable.open(x + gx * R, z + gz * R)) { if (abs(gx) > abs(gz)) gz = 0; else gx = 0; }
  for (let i = 0; i < 2; i++) walkable.solidsNear(x, z, 1, (dx, dz, r) => { const d = hypot(dx, dz) || 1, gap = d - r - BODY; if (gap > .16) return; const nx = dx / d, nz = dz / d, into = gx * nx + gz * nz; if (into <= 0) return; gx -= nx * into; gz -= nz * into; });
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
function overlap(x, z) { let m = 0; walkable.solidsNear(x, z, .6, (ax, az, r) => { m = max(m, r + BODY - hypot(ax, az)); }); return m; }
function advance(q, dx, dz) {
  const x0 = q.x, z0 = q.z, was = overlap(x0, z0);
  const x = q.x + dx, z = q.z + dz; if (walkable.open(x, z)) { q.x = x; q.z = z; } else if (walkable.open(x, q.z)) q.x = x; else if (walkable.open(q.x, z)) q.z = z;
  walkable.solidsNear(q.x, q.z, .6, (ax, az, r) => { const d = hypot(ax, az), o = r + BODY - d; if (o > 0 && d > 1e-4) { const nx = q.x - ax / d * o, nz = q.z - az / d * o; if (walkable.open(nx, nz)) { q.x = nx; q.z = nz; } } });
  const now = overlap(q.x, q.z); if (now > .02 && now >= was - 1e-4) { q.x = x0; q.z = z0; if (was > .02) q.x -= sign(q.x) * .012; } // no room to squeeze past
}
// where the body will be, and which way it will face, t seconds from now
function lookAhead(h, t, out) { const q = { head: h.head, spin: h.spin, sp: h.sp, slip: h.slip, x: h.x, z: h.z }, n = max(1, Math.ceil(t / .03)), d = t / n; for (let i = 0; i < n; i++) steer(q, h.want, d); out.x = q.x - h.x + (h.kx || 0) * min(t, .25); out.z = q.z - h.z + (h.kz || 0) * min(t, .25); out.h = q.head; return out; }
function stepHero(dt) {
  const h = hero, K = input.keys, has = (...k) => k.some((c) => K.has(c)); let ix = 0, iy = 0, hurry = has('ShiftLeft', 'ShiftRight'); if (has('KeyA', 'ArrowLeft')) ix--; if (has('KeyD', 'ArrowRight')) ix++; if (has('KeyW', 'ArrowUp')) iy++; if (has('KeyS', 'ArrowDown')) iy--; if (input.stick) { ix = input.x; iy = input.y; hurry = input.hurry; } let l = hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; l = 1; }
  h.stun = max(0, h.stun - dt); const top = (hurry ? 2.45 : FEEL.top) * (h.stun > 0 ? .4 : 1), y = view_.yaw, fx = sin(y), fz = cos(y), gx = fx * iy - fz * ix, gz = fz * iy + fx * ix, going = l > .05, body = h.motion ? h.motion.facing : h.head;
  // He always walks the way people do: an ordinary stride along a path that bends. Steering changes how the path curves, never how the legs work.
  const phi = Math.atan2(-ix, iy); if (!going) h.held = 0; else { if (!(abs(wrapPi(phi - h.lastPhi)) < .35)) h.held = h.sp < .5 ? 1 : 0; h.held += dt; h.lastPhi = lerp(h.lastPhi === undefined || abs(phi - h.lastPhi) > .35 ? phi : h.lastPhi, phi, .1); }
  const soft = phi * (abs(phi) > 2 ? 1 : lerp(.85, 1, smoothstep(.2, .6, h.held))), G = y + soft;
  h.headTo = going ? G : h.head; h.want = { G, y, going, top: l * top, stun: h.stun > .3, cap: h.cap }; const from_ = [h.x, h.z]; steer(h, h.want, dt); h.vx = sin(h.head + h.slip) * h.sp; h.vz = cos(h.head + h.slip) * h.sp;
  const kf = exp(-dt * 3.4); h.kx *= kf; h.kz *= kf; if (hypot(h.kx, h.kz) < .03) h.kx = h.kz = 0; if (h.kx || h.kz) advance(h, h.kx * dt, h.kz * dt); h.v = h.sp < .03 && !going ? 0 : h.sp; h.pv = max(h.v, hypot(h.kx, h.kz)); tallyUp.dist += h.sp * dt; h.dir = cos(h.head) >= 0 ? 1 : -1;
  // contact
  const at = rowOf(wrapZ(h.z)), me_ = girth(h); for (let k = max(0, at - 1); k <= min(rows.length - 1, at + 1); k++) for (const p of rows[k]) { if (p === h) continue; const dx = p.x - h.x, dz = p.z - h.z, d = hypot(dx, dz), R = me_ + girth(p); if (d >= R || d < 1e-4) continue; const nx = dx / d, nz = dz / d, pvx = p.wx || 0, pvz = p.wz || 0, close = (h.vx - pvx) * nx + (h.vz - pvz) * nz, share = mass(h) / (mass(h) + mass(p)), o = R - d; h.x -= nx * o * (1 - share); h.z -= nz * o * (1 - share); p.x = clamp(p.x + nx * o * share, -5.9, 5.9); p.z += nz * o * share; if (close > .22) collide(p, nx, nz, close); else if (close > 0) h.sp = max(0, h.sp - close * .5 * max(0, nx * sin(h.head) + nz * cos(h.head))); }
  if (!walkable.open(h.x, h.z)) [h.x, h.z] = from_; // people can't push you through a wall either
  // held up by someone standing there: slow to the pace you're really making, so the feet don't walk on without you
  { const made = ((h.x - from_[0]) * sin(h.head + h.slip) + (h.z - from_[1]) * cos(h.head + h.slip)) / max(dt, 1e-4); h.made = lerp(h.made ?? h.sp, made, 1 - exp(-dt * 14)); h.cap = h.stun <= 0 && h.made < h.sp - .25 ? max(.0, h.made + .1) : min(9, (h.cap ?? 9) + dt * 5); if (h.cap > 2.6) h.cap = 9; }
  // cutting through people who are talking
  for (const g of groups) if (g.mode === 'pause' && g.kind === 'chat' && hypot(g.cx - h.x, g.cz - h.z) < .55 && clock - (g.cut ?? -99) > 12) { g.cut = clock; say(pick(R_, g.m), pick(R_, LINES.cut), .2); for (const p of g.m) if (!p.react) p.react = { t0: 0, look: 2, stop: 0, face: false, act: null, from: 9, to: 9, end: 2.2 }; }
  if (h.act && clock > h.actEnd) h.act = null; h.gaze = h.eyes && clock < h.eyesEnd ? { yaw: wrapPi(Math.atan2(h.eyes.x - h.x, h.eyes.z - h.z) - h.mesh.rotation.y), pitch: 0 } : null; h.mesh.position.set(h.x, 0, h.z); h.mesh.rotation.y = h.motion ? h.motion.facing : h.head; hud();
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
  const was = look; look = options.look; state.ink = game ? look.outlines : state.ink; park.setScenery(look.scenery === 'reduced'); park.setShadows(look.shadows !== 'off');
  if (look.sharpness !== was.sharpness) { res = look.sharpness ?? DPR; slowFor = 0; renderer.setPixelRatio(res); frameSize(); }
  sun.castShadow = look.shadows === 'full'; if (!sun.castShadow && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  // painting the tiles takes a moment, so the menu gets to show the choice first
  clearTimeout(painting); painting = test ? 0 : setTimeout(paintLook, 60); if (test) paintLook();
}
const paintLook = () => { clearTimeout(painting); park.setTiles(look.surface === 'fine' ? 512 : 256); };
function hold(on) { // the menu is open: nothing moves, and nothing stays pressed
  held = on; if (!on) return paintLook(); input.keys.clear(); input.stick = input.drag = null; input.x = input.y = 0; input.hurry = false; $('stick').hidden = true;
}
options.onChange(applyLook); if (options.preset !== 'automatic' || test) { applyLook(); paintLook(); }
// The movement on its own, for tests/js/people/routines.ts to record. tests/js/people/moves.ts gives the same numbers in Node.
// `places` in D is for tests/js/places/park-code.ts, which records the park.
const footNow = (f) => [f.planted ? 1 : 0, f.plant.x, f.plant.z, f.yaw, f.base, f.pitch, f.toe, ...(f.planted ? [0, 0, 0, 0, 0, 0] : [f.air.x, f.airHeight, f.air.z, f.airYaw, f.aim.x, f.aim.z])];
const moves = {
  make: (recipe, r) => makeActor(buildPerson(recipe, false), r), pose: posePerson, runUp, catchUp, habit: rollHabit, doing, pickPause,
  lastSeen: ({ motion: m }) => (m ? { x: m.seenX, z: m.seenZ } : null), feet: ({ motion: m }) => [m.x, m.z, m.facing, ...footNow(m.feet.L), ...footNow(m.feet.R)],
};
if (test) window.D = { useRandom(f) { dice = f; }, words, walkable, moves, places: { park, COLLECTIONS, TILES, ShapeKit, makeMovingCopies }, rng, rollOutfit, buildPerson, makeActor, addLevels, FEEL, exhibit, state, show, step, draw, get actors() { return actors; }, camera, controls, wear, set me(v) { me = v; }, get me() { return me; }, rollPerson, THREE, BI, posePerson, scene, get pool() { return pool; }, runBench, GESTURES, doing, get groups() { return groups; }, get hero() { return hero; }, get centre() { return centre; }, view_, bubbles, join, quit, input, follow, options, hold, tallyUp, beginPause, fill, tally, renderer, choose, stepCrowd };
// The game opens in the crowd, already walking. Nothing on its page uses the bubbles' font weight, so it is asked for here.
if (game) document.fonts.load('800 54px Figtree').catch(() => {});
const ready = game ? show('crowd').then(join) : show('types'); if (game) ready.then(() => { addOptionsMenu(options, hold); meter = addFrameRate(options); }); if (test) ready.then(() => (window.done = 1)); else loop();
