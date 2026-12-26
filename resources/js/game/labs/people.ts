// The People lab, /lab/people: one of each body type side by side, the Wardrobe, where one person can be changed bit by bit, and
// someone running.
import { Vector3 } from 'three';
import { randomSeed } from '../core/rng.ts';
import { BODY_TYPES } from '../people/body-types.ts';
import { doing } from '../people/movement/activities.ts';
import { WALKS } from '../people/movement/walks.ts';
import { rollPerson, type WalkName } from '../people/recipe.ts';
import { element, findElement } from '../shared/element.ts';
import { clamp } from '../shared/math.ts';
import { rng } from '../shared/seeded-random.ts';
import type { Actor, ActorBody } from '../stage/actor.ts';
import { Address } from './address.ts';
import type { LabCamera, Room } from './camera.ts';
import { addSwitch, describeFigures, Lab, markChosen, showRows, SLOW } from './lab.ts';
import { CASTS, PEOPLE_ADDRESS, type PeopleShown, RUN_SPEEDS, type RunningShown, SEEDS, TYPES } from './people-address.ts';
import { runnerRecipe, RunningView } from './running-view.ts';
import { dress, pick, PLAYER, ROW_NAMES, ROWS, type Someone, withOutfit } from './someone.ts';

/** How wide the camera sees, in degrees, and the farthest it can be moved by hand. */
const FOV = 28;
const FARTHEST = 40;
/** A page narrower than this, unless it's wider than it's high, shows the body types in two rows of five. */
const NARROW = 760;
const COLUMN = 0.93;
const ROW_DEPTHS = [-4.4, 1.6];
/** What has to fit, in meters, how high the camera looks, and how far above that it is for each meter away. */
const FRAMES = {
    row: { width: 10.1, height: 2.7, middle: 0.82, above: 0.1 },
    rows: { width: 4.9, height: 4.2, middle: 0.4, above: 0.42 },
    one: { width: 1.3, height: 2.15, middle: 0.9, above: 0.1 },
};
/** The camera sees someone in the Wardrobe from this much to one side, for each meter away. */
const ASIDE = 0.3;
/** How far below someone's feet their name is, in pixels. */
const LABEL_BELOW = 14;
/** How quickly people get up to speed and slow down, in meters a second each second, and how fast Turn turns them, in radians. */
const SPEED_UP = 1.1;
const SLOW_DOWN = 1.5;
const TURN = 0.55;

/** One of each, with walks as different as they come. */
const TYPE_WALKS: WalkName[] = ['light', 'easy', 'march', 'amble', 'stroll', 'bouncy', 'sway', 'brisk', 'loose', 'bustle'];

let walking = true;
let turning = false;
/** What each view goes back to when it's switched to. */
let cast = CASTS.otherwise;
let someone: Someone = PLAYER;
let run: RunningShown = { view: 'running', speed: RUN_SPEEDS.otherwise, from: 'side', type: null };
const labels: { actor: Actor; label: HTMLElement }[] = [];
const spot = new Vector3();

const lab = new Lab({ move, aim, drawn: placeLabels, rated: showFigures });
const { stage, cast: actors, buildPerson } = lab.engine;
const address = new Address<PeopleShown>(PEOPLE_ADDRESS, () => void show());

const running = new RunningView(lab, run, (shown) => address.go(shown));
const isRunning = (): boolean => address.shown.view === 'running';

function move(real: number): void {
    const dt = isRunning() ? running.timeFor(real) : real;
    actors.time += dt;
    for (const actor of actors.actors) {
        if (isRunning()) {
            running.move(actor, dt);
            continue;
        }
        actor.v += clamp((walking ? actor.style.pace : 0) - actor.v, -SLOW_DOWN * dt, SPEED_UP * dt);
        if (turning) { actor.mesh.rotation.y += dt * TURN; }
    }
    actors.show(dt, null);
    if (isRunning() && actors.actors[0]) { running.follow(actors.actors[0]); }
}

const isNarrow = (): boolean => innerWidth < NARROW && innerHeight > innerWidth;

function aim(camera: LabCamera, room: Room): void {
    if (isRunning()) {
        running.aim(camera, room, actors.actors[0]);
        return;
    }
    const alone = address.shown.view === 'wardrobe';
    const { width, height, middle, above } = alone ? FRAMES.one : isNarrow() ? FRAMES.rows : FRAMES.row;
    camera.fit(room, FOV);
    const distance = camera.distanceFor(width, height);
    camera.lookFrom([alone ? distance * ASIDE : 0, middle + distance * above, distance], [0, middle, 0], Math.max(FARTHEST, distance));
    if (!alone) { lineUp(); }
}

/** Shows what the address says. */
async function show(): Promise<void> {
    const { shown } = address;
    const { view } = shown;
    const wanted = lab.begin();
    const before = document.body.dataset.view;
    document.body.dataset.view = view;
    findElement('wardrobe').hidden = view !== 'wardrobe';
    markChosen(document.querySelectorAll<HTMLElement>('[data-show]'), (button) => button.dataset.show === view);
    running.show(shown.view === 'running' ? shown : null);
    lab.fit(before !== view || (shown.view === 'running' && shown.from !== run.from));
    if (shown.view === 'types') {
        cast = shown.cast;
        await showTypes(wanted);
    } else if (shown.view === 'running') {
        const again = before === view && shown.type === run.type && actors.actors.length > 0;
        run = shown;
        if (!again) { await showRunner(shown, before === view, wanted); }
        lab.tell('');
    } else {
        someone = shown.someone;
        showChoices();
        // several quick changes are only built once
        await lab.pause();
        if (wanted()) { await showSomeone(before === view, wanted); }
    }
}

function clear(): void {
    for (const { label } of labels.splice(0)) { label.remove(); }
    actors.clear([]);
}

function add(body: ActorBody, seed: number): Actor {
    const actor = lab.add(body, rng(seed));
    actor.v = walking ? actor.style.pace : 0;
    actor.tread = true;
    return actor;
}

async function showTypes(wanted: () => boolean): Promise<void> {
    clear();
    stage.lightAround(0, 0, 6.5);
    const close = !isNarrow();
    const report = (done: number) => lab.tell('Building people', done / TYPES.length);
    report(0);
    // all of them at once, and shown in order
    const bodies = TYPES.map((type, i) => buildPerson({ recipe: rollPerson(cast * 100 + i, { type, walk: TYPE_WALKS[i] }), close, simpler: false, wanted }));
    for (const [i, type] of TYPES.entries()) {
        const body = await bodies[i];
        if (!body || !wanted()) { return; }
        report(i + 1);
        const actor = add(body, i + cast);
        const label = element('div', { className: 'tag' }, element('b', { textContent: BODY_TYPES[type].name }), `${WALKS[TYPE_WALKS[i]].name.toLowerCase()} walk`);
        findElement('tags').append(label);
        labels.push({ actor, label });
        lineUp();
    }
    lab.tell('');
}

/** In a row, or two on a narrow page. */
function lineUp(): void {
    const columns = isNarrow() ? TYPES.length / 2 : TYPES.length;
    for (const [i, { actor }] of labels.entries()) {
        actor.x = (i % columns - (columns - 1) / 2) * COLUMN;
        actor.z = isNarrow() ? ROW_DEPTHS[Math.floor(i / columns)] : 0;
        actor.mesh.position.set(actor.x, 0, actor.z);
    }
}

/** Dressing someone differently doesn't interrupt their walk, if `carriesOn`. */
async function showSomeone(carriesOn: boolean, wanted: () => boolean): Promise<void> {
    const { look } = dress(someone);
    const { recipe } = look;
    const body = await buildPerson({ recipe, close: true, simpler: false, wanted });
    if (!body) { return; }
    const before = carriesOn ? actors.actors[0] : undefined;
    clear();
    stage.lightAround(0, 0, 1.8);
    const actor = add(body, recipe.seed + 3);
    if (before) {
        actor.mesh.rotation.y = before.mesh.rotation.y;
        actor.phase = before.motion?.phase ?? before.phase;
        actor.v = before.v;
        if (before.motion && before.body.o.type === recipe.type) {
            actor.motion = before.motion;
            actor.hold = before.hold;
            actor.prop = before.prop;
        }
    }
    const activity = look.doing && doing(actor, look.doing);
    actor.act = activity;
    actor.gaze = activity?.pitch === undefined ? null : { pitch: activity.pitch };
    lab.tell('');
}

/** Someone else running goes on at the same speed, if `carriesOn`. */
async function showRunner(shown: RunningShown, carriesOn: boolean, wanted: () => boolean): Promise<void> {
    const recipe = runnerRecipe(shown);
    lab.tell('Building a runner');
    const body = await buildPerson({ recipe, close: true, simpler: false, wanted });
    if (!body) { return; }
    const before = carriesOn ? actors.actors[0] : undefined;
    clear();
    stage.lightAround(0, 0, 3);
    running.begin(add(body, recipe.seed + 3), before);
}

function showChoices(): void {
    const { look } = dress(someone);
    showRows(findElement('rows'), ROW_NAMES.map((name) => {
        const { title, options, worn } = ROWS[name];
        const now = worn(look);
        return {
            title,
            choices: options(look).map((option) => ({
                key: `${name} ${option.value}`,
                name: option.name,
                color: option.color,
                chosen: option.value === now,
                choose: () => wear(pick(someone, name, option.value)),
            })),
        };
    }));
}

const wear = (next: Someone): void => address.go({ view: 'wardrobe', someone: next });

/** What each view was showing last. */
function switchTo(view: string | undefined): PeopleShown {
    if (view === 'running') { return run; }
    return view === 'wardrobe' ? { view, someone } : { view: 'types', cast };
}

function placeLabels(): void {
    const { viewport, camera } = stage;
    for (const { actor, label } of labels) {
        spot.set(actor.x, 0, actor.z).project(camera);
        const x = (spot.x + 1) / 2 * viewport.clientWidth;
        const y = (1 - spot.y) / 2 * viewport.clientHeight + LABEL_BELOW;
        label.style.transform = `translate(-50%, 0) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
}

function showFigures(framesPerSecond: number): void {
    const [first] = actors.actors;
    findElement('figures').textContent = isRunning() && first ? running.describe(first) : describeFigures(lab.engine, framesPerSecond);
}

addSwitch('walk', walking, (on) => { walking = on; });
addSwitch('slow', false, (on) => { lab.rate = on ? SLOW : 1; });
addSwitch('turn', turning, (on) => {
    turning = on;
    if (!on) { for (const { mesh } of actors.actors) { mesh.rotation.y = 0; } }
});
addSwitch('outlines', false, (on) => { actors.detail.outlines = on; });
for (const button of document.querySelectorAll<HTMLElement>('[data-show]')) {
    button.addEventListener('click', () => address.go(switchTo(button.dataset.show)));
}
findElement('new-cast').addEventListener('click', () => address.go({ view: 'types', cast: cast < CASTS.most ? cast + 1 : CASTS.least }));
findElement('new-person').addEventListener('click', () => wear({ ...PLAYER, seed: randomSeed() % SEEDS }));
findElement('new-outfit').addEventListener('click', () => wear(withOutfit(someone, randomSeed() % SEEDS)));

stage.show('studio');
void lab.open(show, { address });
