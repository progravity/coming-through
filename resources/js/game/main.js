// The game's start-up code, and the parts of the Crowd Cast demo that only /play?demo shows: its Body types, Wardrobe, Places and
// Crowd views with their buttons, and its benchmark. The game itself is in promenade.ts and the folders beside it.
//
// The demo's own code below began as docs/reference/crowd-cast/src, and is left as it was until its views are tidied.
import { Vector3, Vector4 } from 'three';
import * as exactMath from './core/dmath.ts';
import { Hasher } from './core/hash.ts';
import { makeStreams, randomSeed } from './core/rng.ts';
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
import { WALKS } from './people/movement/walks.ts';
import { buildPerson as buildPersonIn } from './people/person.ts';
import { DENIMS, HAIR_COLORS as HAIRS, HAIR_F, HAIR_M, rollFace, rollOutfit, rollPerson, SKINS } from './people/recipe.ts';
import { BAGS, BOTTOMS, GLASSES, HATS, OUTERS, SHOES, TOPS } from './people/wardrobe.ts';
import { COLLECTIONS } from './places/catalog.ts';
import { makeMovingCopies } from './places/moving-copies.ts';
import { Park } from './places/park/park.ts';
import { ShapeKit } from './places/shape-kit.ts';
import { TILES } from './places/tiles/tiles.ts';
import { Promenade } from './promenade.ts';
import { chooseRun, usualPeople } from './run.ts';
import { makeCelRamp } from './shared/cel-ramp.ts';
import { clamp } from './shared/math.ts';
import { rng, rollsOf } from './shared/seeded-random.ts';
import { disposeBody, makeActor } from './stage/actor.ts';
import { Cast } from './stage/cast.ts';
import { addControls } from './stage/controls.ts';
import { PlayDisplay } from './stage/display.ts';
import { FrameLoop } from './stage/frame-loop.ts';
import { Graphics } from './stage/graphics.ts';
import { Screen } from './stage/screen.ts';
import { Stage } from './stage/stage.ts';

/* ---------- Putting everything together ---------- */

const $ = (id) => document.getElementById(id);
const { floor, max, min, PI } = Math;

// Set on <body> by game.blade.php: the game itself, rather than the full demo at /play?demo.
const game = 'game' in document.body.dataset;
const search = new URLSearchParams(location.search);
const test = search.has('test');
const small = innerWidth < 700;
/** Which run the game shows. The demo has a seed of its own, which its New cast button changes. */
const run = game ? chooseRun(search, small) : null;
const device = {
    sharpness: min(2, devicePixelRatio),
    phone: small,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
// ?demo and ?test=1 neither read nor save the player's options, so comparisons always start on Automatic.
const options = new GameOptions(device, game && !test ? browserStorage() : null);

function newCanvas(width, height = width) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

// Where the player is, seen from the camera, so that whatever is in between turns see-through.
const seeThrough = { value: new Vector4(0, 0, 0, 0) };
const studioKit = { newCanvas, scratch: newCanvas(SHEET).getContext('2d', { willReadFrequently: true }), ramp: makeCelRamp(), seeThrough };
const buildPerson = (recipe, close = true) => buildPersonIn(recipe, studioKit, close);

// three.js draws materials in the order they were made, so keep the order of these.
const inkMaterial = makeInkMaterial();
const park = new Park(studioKit, small ? 256 : 512);
const viewport = $('stage');
const screen = new Screen(viewport);
const detailLevels = new DetailLevels(screen.renderer);
const stage = new Stage(viewport, screen.renderer.domElement);
stage.plaza.add(park.group);
const cast = new Cast(stage, { inkMaterial, newCanvas, look: options.look });
const promenade = new Promenade({ stage, cast, park, seeThrough });
const graphics = new Graphics(options, { park, stage, screen, cast, choosesOutlines: game, paintsAtOnce: test });
const display = new PlayDisplay($('hud'), $('hint'));

/** What the demo's buttons set. */
const state = {
    view: 'types',
    slow: false,
    turn: false,
    place: 'cart-ice-cream',
    tint: 3,
    count: run ? run.people : usualPeople(small),
    seed: 1,
    get walk() { return promenade.crowd.walking; },
    set walk(on) { promenade.crowd.walking = on; },
    get opt() { return cast.detail.savings; },
    set opt(on) { cast.detail.savings = on; },
    get ink() { return cast.detail.outlines; },
    set ink(on) { cast.detail.outlines = on; },
};

/** Everything a crowd is rolled with. The same seed always gives the same streams. */
const streams = () => makeStreams(run ? run.seed : state.seed);

/** How many different people the crowd is made up of, their bodies, and who the player and the Wardrobe's person are. */
const CROWD_BODIES = 36;
let pool = [];
let me = rollPerson(23, { type: 'average' });
/** The benchmark is running. */
let bench = false;
let framesPerSecond = 0;
let meter = null;

/* ---------- Playing ---------- */

/** Puts the chosen number of people on the path. */
const fill = () => promenade.fill(pool, state.count, streams());

function join() {
    if (state.view !== 'crowd' || pool.length < CROWD_BODIES || bench) { return; }
    quit();
    promenade.join(buildPerson({ ...me, doing: undefined }, false), rng(me.seed + 1));
    document.body.dataset.play = '1';
    $('play').textContent = 'Stop playing';
    $('play').setAttribute('aria-pressed', 'true');
    $('walk').setAttribute('aria-pressed', 'true');
    display.show(promenade.player);
}

function quit() {
    if (!promenade.player) { return; }
    promenade.quit();
    $('stick').hidden = true;
    delete document.body.dataset.play;
    $('play').textContent = 'Walk through it';
    $('play').setAttribute('aria-pressed', 'false');
    display.hide();
    frame();
}

/** The options menu opens or closes. */
function hold(on) {
    promenade.pause(on);
    if (on) {
        $('stick').hidden = true;
    } else {
        graphics.paintTiles();
    }
}

addControls({
    surface: viewport,
    stick: $('stick'),
    input: promenade.input,
    view: promenade.view,
    playing: () => promenade.player !== null,
    paused: () => promenade.paused,
    started: () => display.hideHint(),
    escape: game ? null : quit,
});

/* ---------- The main loop ---------- */

/** Moves on whatever is shown by some seconds. */
function step(dt) {
    if (state.view !== 'crowd') {
        stepDemo(dt);
        return;
    }
    promenade.move(dt);
    if (promenade.player) { display.update(promenade.player); }
}

function draw() {
    screen.draw(stage);
    placeLabels();
}

const loop = new FrameLoop({
    frame(dt, real) {
        if (bench) { return false; }
        meter?.(real);
        promenade.shakes = graphics.look.shake;
        if (promenade.paused) {
            promenade.showAgain();
            draw();
            return false;
        }
        // the crowd and the player see to long frames themselves
        const passed = state.view === 'crowd' ? real : dt;
        step(state.slow ? passed * 0.25 : passed);
        if (!promenade.player) { stage.controls.update(); }
        draw();
        return true;
    },
    rate(rate) {
        framesPerSecond = rate;
        if (state.view === 'crowd' && state.opt) {
            screen.adapt(rate, graphics.look.sharpness === null);
        } else {
            screen.restoreSharpness();
        }
        stats();
    },
});

/* ---------- The demo's views ---------- */

const { camera } = stage;
const labelAt = new Vector3();
let busyRun = 0;
const wait = () => new Promise((resolve) => setTimeout(resolve, 0));

function clearActors() {
    for (const { label } of cast.actors) { label?.remove(); }
    promenade.empty(pool);
}

/** Puts someone in one of the views, walking on the spot. */
function place(body, own) {
    const actor = cast.add(body, own, rollsOf(streams().cosmetic.fork(`shown:${cast.actors.length}`)));
    actor.v = state.walk ? actor.style.pace : 0;
    actor.tread = true;
    return actor;
}

/** Moves the views other than the crowd on. */
function stepDemo(dt) {
    cast.time += dt;
    exhibit.on?.move(cast.time);
    for (const p of cast.actors) {
        if (exhibit.on && state.turn) exhibit.on.group.rotation.y += dt * .3; p.v += clamp((state.walk && state.view !== 'places' ? p.style.pace : 0) - p.v, -1.5 * dt, 1.1 * dt); if (state.turn && state.view !== 'places') p.mesh.rotation.y += dt * .55;
    }
    cast.show(dt, null);
}

function placeLabels() {
    if (state.view === 'crowd') { return; }
    for (const a of cast.actors) if (a.label) { labelAt.set(a.x, 0, a.z).project(camera); a.label.style.transform = `translate(-50%,0) translate(${((labelAt.x * .5 + .5) * viewport.clientWidth).toFixed(1)}px,${((-labelAt.y * .5 + .5) * viewport.clientHeight + 14).toFixed(1)}px)`; }
}

const busy = (t) => { $('busy').hidden = !t; $('busy').textContent = t || ''; };
async function show(view) {
  state.view = view; const run = ++busyRun; document.querySelectorAll('nav [data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view)); $('wardrobe').hidden = view !== 'wardrobe'; $('places').hidden = view !== 'places'; clearShow(); document.body.dataset.view = view; if (promenade.player) quit(); clearActors(); stage.show(view === 'crowd' ? 'park' : 'studio'); frame();
  if (view === 'types') { const ks = Object.keys(TYPES); stage.lightAround(0, 0, 6.5); for (let i = 0; i < ks.length; i++) { busy(`Building ${i + 1} of ${ks.length}`); await wait(); if (run !== busyRun) return; const a = place(buildPerson(rollPerson(state.seed * 100 + i, { type: ks[i], walk: ['light', 'easy', 'march', 'amble', 'stroll', 'bouncy', 'sway', 'brisk', 'loose', 'bustle'][i] }), innerWidth >= 760), rng(i + state.seed)); a.i = i; const l = document.createElement('div'); l.className = 'tag'; const b = document.createElement('b'); b.textContent = TYPES[ks[i]].name; l.append(b, `${WALKS[a.body.o.walk].name.toLowerCase()} walk`); $('tags').append(l); a.label = l; layout(); } }
  if (view === 'wardrobe') { stage.lightAround(0, 0, 1.8); wear(); }
  if (view === 'places') { busy('Building'); await wait(); if (run !== busyRun) return; exhibit(); }
  if (view === 'crowd') { stage.lightAround(0, -4, 15); await park.build((t) => run === busyRun && busy(t)); if (run !== busyRun) return; const N = CROWD_BODIES; for (let i = pool.length; i < N; i++) { busy(`Dressing ${i + 1} of ${N} people`); if (i % 2 === 0) await wait(); if (run !== busyRun) return; pool.push(detailLevels.addTo(buildPerson(rollPerson(streams().recipe.fork(`person:${i}`).seed), false))); }
    fill(); }
  busy('');
}
function layout() { const cols = innerWidth < 760 ? 5 : 10; cast.actors.forEach((a, i) => { a.x = ((i % cols) - (cols - 1) / 2) * .93; a.z = cols === 5 ? (i < 5 ? -3.3 : 1.4) : 0; a.mesh.position.set(a.x, 0, a.z); }); }
/** Fits the view to the window. */
function frame() { const w = viewport.clientWidth, h = viewport.clientHeight; if (!w || !h) return; screen.fit(); camera.aspect = w / h; const half = Math.tan(camera.fov * PI / 360), panel = state.view === 'wardrobe' || state.view === 'places', side = panel && w > 760; camera.clearViewOffset(); if (side) camera.setViewOffset(w, h, 180, 0, w, h); else if (panel) camera.setViewOffset(w, h, 0, h * .175, w, h); if (state.view !== 'places' && !promenade.player) camera.fov = 28; stage.controls.maxDistance = state.view === 'places' ? 160 : 40; camera.updateProjectionMatrix(); if (promenade.player) return; if (state.view === 'places') return aimShow(side);
  if (state.view === 'crowd') stage.watchCrowd(); else { const [W2, H2, y] = state.view === 'types' ? (w < 760 ? [4.9, 4.2, .4] : [10.1, 2.7, .82]) : [1.3, side ? 2.15 : 5.0, .9]; const d = max(W2 / 2 / (half * camera.aspect), H2 / 2 / half); stage.lookFrom([state.view === 'wardrobe' ? d * .3 : 0, y + d * (state.view === 'types' && w < 760 ? .42 : .1), d], [0, y, 0]); } }
const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)} million` : `${Math.round(n / 1000)}k`);
const stats = () => { const n = cast.actors.length; if (!n) return ($('stats').textContent = ''); $('stats').textContent = `${Math.round(framesPerSecond)} frames a second, ${n} ${n > 1 ? 'people' : 'person'}, ${short(screen.renderer.info.render.triangles)} triangles drawn${screen.sharpness < screen.full ? `, sharpness ${Math.round(screen.sharpness / screen.full * 100)}%` : ''}`; };

/* ---------- Places: look at one thing at a time, with a person beside it for scale ---------- */
function clearShow() { const e = exhibit.on; if (!e) return; stage.studio.remove(e.group); e.group.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); }); exhibit.on = null; }
function exhibit() { clearShow(); clearActors(); const e = exhibit.on = park.showcase(state.place, state.tint); stage.studio.add(e.group); e.move(cast.time); const a = place(buildPerson({ ...me, doing: undefined }), rng(me.seed + 3)); a.v = 0; a.still = true; const b = e.box, near = b.max.x > 9; a.mesh.position.set(near ? min(b.max.x * .55, 9) : b.max.x + .75, 0, near ? b.max.z + 1.2 : clamp(b.max.z - .2, 0, 1.6)); a.tread = false; a.head = -.35; a.mesh.rotation.y = -.35; stage.lightAround(a.mesh.position.x, a.mesh.position.z, 1.8); busy(''); placeChips(); frame(); }
function aimShow(side) { const e = exhibit.on; if (!e) return; camera.fov = 26; camera.updateProjectionMatrix(); const b = e.box, w = b.max.x - b.min.x + 1.6, h = max(2, b.max.y - b.min.y), dp = b.max.z - b.min.z, half = Math.tan(13 * PI / 180), room = side ? (viewport.clientWidth - 400) / viewport.clientHeight : camera.aspect, d = max(h * .62 / half * (side ? 1 : 1.75), (w * .85 + dp * .4) * .56 / (half * room)) + dp * .45; const cx = (b.max.x + b.min.x) / 2 + .3, cy = b.min.y + h * .47; stage.lookFrom([cx + d * .42, cy + d * .16, d * .89], [cx, cy, 0]); }
function placeChips() { const box = $('plist'), keep = box.scrollTop, foc = document.activeElement?.dataset?.p; box.replaceChildren(); for (const { title, objects } of COLLECTIONS) { const d = document.createElement('div'); d.className = 'row'; const h = document.createElement('h3'); h.textContent = title; const c = document.createElement('div'); for (const k in objects) { const b = document.createElement('button'); b.textContent = objects[k].name; b.dataset.p = k; b.setAttribute('aria-pressed', k === state.place); b.onclick = () => { state.place = k; exhibit(); }; c.append(b); } d.append(h, c); box.append(d); } box.scrollTop = keep; if (foc) box.querySelector(`[data-p="${foc}"]`)?.focus({ preventScroll: true }); }
$('tint').onclick = () => { state.tint++; exhibit(); };
/* ---------- Benchmark ---------- */
async function runBench() {
  if (bench) return; const keep = { count: state.count, opt: state.opt, walk: state.walk, slow: state.slow }, out = [], gl = screen.renderer.getContext(), px = new Uint8Array(4), raf = () => new Promise((r) => requestAnimationFrame(r)); if (state.view !== 'crowd') await show('crowd'); if (state.view !== 'crowd' || !pool.length) return;
  if (promenade.player) quit(); bench = true; $('bench').disabled = true; $('result').hidden = true; state.walk = true; state.slow = false; screen.restoreSharpness(); frame();
  try {
    for (const [n, opt] of [[50, true], [100, true], [200, true], [300, true], [100, false]]) {
      state.count = n; state.opt = opt; fill(); busy(`Testing ${n} people${opt ? '' : ', without the savings'}`); for (let i = 0; i < 40; i++) { step(1 / 60); if (i % 8 === 0) { draw(); await raf(); } }
      const gaps = []; let last = await raf(); const end = last + 2500; while (last < end) { step(1 / 60); draw(); const t = await raf(); gaps.push(t - last); last = t; }
      // then draw flat out, waiting for the graphics chip each time, to see how much room is left
      const work = [], w0 = performance.now(); for (let i = 0; i < 30 && (i < 4 || performance.now() - w0 < 2000); i++) { const t = performance.now(); step(1 / 60); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); work.push(performance.now() - t); } await raf(); const sort = (a) => a.sort((x, y) => x - y), g = sort(gaps), w = sort(work);
      out.push({ n, opt, fps: 1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length), low: 1000 / g[floor(g.length * .97)], work: w[floor(w.length * .5)], tris: screen.renderer.info.render.triangles, calls: screen.renderer.info.render.calls });
    }
  } finally { Object.assign(state, keep); bench = false; $('bench').disabled = false; busy(''); if (state.view === 'crowd') fill(); }
  const b = $('bt'); b.replaceChildren(); for (const r of out) { const tr = document.createElement('tr'); for (const c of [`${r.n}${r.opt ? '' : ' (savings off)'}`, r.fps.toFixed(0), r.low.toFixed(0), `${r.work.toFixed(1)} ms`, short(r.tris)]) { const td = document.createElement('td'); td.textContent = c; tr.append(td); } b.append(tr); }
  const best = out.filter((r) => r.opt && r.work < 11 && r.low > 50).pop(); $('verdict').textContent = best ? `Smooth with ${best.n} people, with room left for the rest of the game.` : 'This device has little room to spare, even at 50 people.'; $('result').hidden = false;
  $('copy').onclick = async () => { const dbg = gl.getExtension('WEBGL_debug_renderer_info'), txt = [`Crowd Cast benchmark, ${viewport.clientWidth}x${viewport.clientHeight} at ${screen.full}x`, dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '', 'People | fps | slowest fps | work per frame | triangles | draw calls', ...out.map((r) => `${r.n}${r.opt ? '' : ' (savings off)'} | ${r.fps.toFixed(1)} | ${r.low.toFixed(1)} | ${r.work.toFixed(1)} ms | ${r.tris} | ${r.calls}`)].join('\n'); try { await navigator.clipboard.writeText(txt); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Copy failed'; } setTimeout(() => ($('copy').textContent = 'Copy results'), 1600); };
  return out;
}
$('bench').onclick = runBench; $('shut').onclick = () => ($('result').hidden = true);

/* ---------- 23. Wardrobe ---------- */
let wearT = 0; function wear() { clearTimeout(wearT); wearT = setTimeout(() => { if (state.view !== 'wardrobe') return; const old = cast.actors[0], a0 = old && { r: old.mesh.rotation.y, p: old.motion?.phase ?? old.phase, v: old.v, m: old.motion, hold: old.hold, prop: old.prop, type: old.body.o.type }; const b = buildPerson(me); clearActors(); const a = place(b, rng(me.seed + 3)); a.mesh.rotation.y = a0 ? a0.r : 0; if (a0) { a.phase = a0.p; a.v = a0.v; if (a0.m && a0.type === a.body.o.type) { a.motion = a0.m; a.hold = a0.hold; a.prop = a0.prop; } } // same stride, new clothes
 a.act = me.doing ? doing(a, me.doing) : null; a.gaze = a.act?.pitch != null ? { pitch: a.act.pitch } : null; chips(); }, old_() ? 10 : 0); } const old_ = () => cast.actors.length;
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
$('person').onclick = () => { me = rollPerson(randomSeed() % 1e6); wear(); }; $('outfit').onclick = () => { rollOutfit(me, rng(randomSeed() % 1e6)); if (TYPES[me.type].sex !== 'f' && BOTTOMS[me.bottom].skirt) me.bottom = 'chinos'; wear(); };
document.querySelectorAll('nav [data-view]').forEach((b) => (b.onclick = () => { if (!bench) show(b.dataset.view); }));
const toggle = (id, k, fn) => { const b = $(id); b.setAttribute('aria-pressed', state[k]); b.onclick = () => { state[k] = !state[k]; b.setAttribute('aria-pressed', state[k]); fn?.(); }; };
toggle('walk', 'walk'); toggle('slow', 'slow'); toggle('turn', 'turn', () => { if (!state.turn && state.view !== 'crowd') cast.actors.forEach((a) => (a.mesh.rotation.y = 0)); }); toggle('opt', 'opt'); const counts = () => document.querySelectorAll('[data-n]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.n === state.count)); document.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { if (bench) return; state.count = +b.dataset.n; counts(); if (pool.length >= CROWD_BODIES) { const on = !!promenade.player; fill(); if (on) join(); } })); counts(); toggle('ink', 'ink', () => cast.actors.forEach((a) => (a.ink.visible = state.ink)));
$('again').onclick = () => { state.seed++; if (state.view === 'crowd') { clearActors(); pool.forEach(disposeBody); pool = []; } if (state.view === 'wardrobe') $('person').onclick(); else show(state.view); };

$('play').onclick = () => (promenade.player ? quit() : join());
addEventListener('resize', () => { frame(); if (state.view === 'types') layout(); });

/* ---------- For scripted checks, with ?test=1 ---------- */

// The movement on its own, for tests/js/people/routines.ts to record. tests/js/people/moves.ts gives the same numbers in Node.
const footNow = (f) => [f.planted ? 1 : 0, f.plant.x, f.plant.z, f.yaw, f.base, f.pitch, f.toe, ...(f.planted ? [0, 0, 0, 0, 0, 0] : [f.air.x, f.airHeight, f.air.z, f.airYaw, f.aim.x, f.aim.z])];
const makeTestActor = (body, own) => makeActor(body, inkMaterial, own, own);
const moves = {
    make: (recipe, own) => makeTestActor(buildPerson(recipe, false), own),
    pose: posePerson,
    runUp,
    catchUp,
    habit: rollHabit,
    doing,
    pickPause,
    lastSeen: ({ motion: m }) => (m ? { x: m.seenX, z: m.seenZ } : null),
    feet: ({ motion: m }) => [m.x, m.z, m.facing, ...footNow(m.feet.L), ...footNow(m.feet.R)],
};

if (test) {
    window.D = {
        // the game
        promenade, cast, stage, park, options, state, run, show, fill, join, quit, hold, step, draw,
        exact: { ...exactMath, makeStreams, Hasher },
        renderer: screen.renderer,
        get pool() { return pool; },
        // for the scripts that take fingerprints
        rng, rollPerson, rollOutfit, buildPerson, moves, doing,
        makeActor: makeTestActor,
        addLevels: (body) => detailLevels.addTo(body),
        places: { park, COLLECTIONS, TILES, ShapeKit, makeMovingCopies },
        runBench,
    };
}

/* ---------- Starting ---------- */

if (game) {
    // The game opens in the crowd, already walking. Nothing on its page uses the bubbles' font weight, so it is asked for here.
    document.fonts.load('800 54px Figtree').catch(() => {});
}
const ready = game ? show('crowd').then(join) : show('types');
if (game) {
    ready.then(() => {
        addOptionsMenu(options, hold, run);
        meter = addFrameRate(options);
    });
}
if (test) {
    ready.then(() => { window.done = 1; });
} else {
    loop.run();
}
