// The routines that people's movement is recorded from. Each puts one person through a list of things to do, telling them
// where to go the way the crowd, the player's controls or the Body types view does, with the same random numbers and time
// steps every time. scripts/movement-fingerprints.mjs sends these functions into the page as text, so they may use nothing
// from outside themselves but each other and `digest`.

type Random = () => number;
type Arms = Partial<Record<'L' | 'R', string | null>>;

interface Place {
    x: number;
    z: number;
    h: number;
}

/** What a routine reads and changes on a walker. */
export interface Performer {
    mesh: { position: { x: number; y: number; z: number; set(x: number, y: number, z: number): unknown }; rotation: { y: number } };
    bones: { position: { x: number; y: number; z: number }; quaternion: { x: number; y: number; z: number; w: number } }[];
    style: { side: number; idleArm: number };
    phase: number;
    lookIn: number;
    blink: number;
    blinkU: { value: number };
    v: number;
    size: number;
    lod?: number;
    tread?: boolean;
    brisk?: boolean;
    runs?: boolean;
    vTo?: number;
    head?: number;
    headTo?: number;
    spin?: number;
    wx?: number;
    wz?: number;
    rx?: number;
    rz?: number;
    kx?: number;
    kz?: number;
    pv?: number;
    prop?: number;
    pointYaw?: number;
    hit?: { x: number; z: number; k: number; twist: number } | null;
    act?: Arms | null;
    gaze?: { yaw?: number; pitch?: number; nod?: number } | null;
    ahead?: (seconds: number, out: Place) => Place;
}

/** The movement being recorded, whichever version of it that is. */
export interface Moves<W extends Performer> {
    make(recipe: object, random: Random): W;
    pose(walker: W, dt: number, time: number, random: Random): void;
    runUp(walker: W, time: number, random: Random): void;
    catchUp(walker: W, missed: number, time: number, random: Random): void;
    /** Where they were at their last pose, or null before their first. */
    lastSeen(walker: W): { x: number; z: number } | null;
    /** Everything about where both feet are and are going. */
    feet(walker: W): number[];
    habit(walker: W, random: Random): object | null;
    doing(walker: W, kind: string): object | null;
    pickPause(walker: W, random: Random): string;
}

/** Something to do for a while. Speeds and turns carry on into the next one unless it says otherwise. */
export interface Step {
    name: string;
    seconds: number;
    /** Meters a second. */
    speed?: number;
    /** Turns to face this much further round, in radians, all at once. */
    turn?: number;
    /** Keeps turning, in radians a second. */
    bend?: number;
    /** Meters a second toward their own left. */
    aside?: number;
    /** Shoved toward this direction from where they face: 0 is forward, from behind. */
    shove?: { toward: number; force: number };
    /** Out of view for this long first. */
    away?: number;
    /** Moved this many meters forward at once. */
    jump?: number;
    /** What each arm does. null puts them down. */
    arms?: Arms | null;
    gaze?: Performer['gaze'];
    pointYaw?: number;
    /** How detailed they're drawn, which shortens the run-up. */
    lod?: number;
}

export interface Routine {
    name: string;
    seed: number;
    /** What the recipe must have. */
    fixed: Record<string, string | null>;
    /** Who tells them where to go: the crowd, the player, a heading alone, or nobody, walking on the spot. */
    led: 'crowd' | 'player' | 'heading' | 'spot';
    /** A heading alone may come with where the turn will end. */
    knowsTurn?: boolean;
    /** Breaks into a run when they go fast enough, and at once when they mean to. */
    runs?: boolean;
    size?: number;
    /** Seconds between frames, and the least between poses. */
    frame?: number;
    every?: number;
    steps: Step[];
}

/** Does a routine and returns, for each step, how many random numbers have been used so far and a hash of everything recorded. */
export async function perform<W extends Performer>(
    routine: Routine,
    moves: Moves<W>,
    tools: { rng(seed: number): Random; rollPerson(seed: number, fixed: object): object; digest(parts: (string | ArrayBufferView)[]): Promise<string> },
): Promise<Record<string, string>> {
    const { led } = routine;
    const frame = routine.frame ?? 1 / 60;
    const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const walker = moves.make(tools.rollPerson(routine.seed, routine.fixed), tools.rng(routine.seed + 1));
    const dice = tools.rng(routine.seed + 2);
    let used = 0;
    const random = () => {
        used++;
        return dice();
    };

    let x = 1.3;
    let z = -4.2;
    let face = 0.4;
    let speed = 0;
    let time = 50 + routine.seed % 7;
    let wait = 0;
    walker.size = routine.size ?? 1;
    walker.tread = led === 'spot';
    walker.lod = 0;
    walker.head = led === 'spot' ? undefined : face;
    walker.mesh.position.set(x, 0, z);
    walker.mesh.rotation.y = led === 'spot' ? 0 : face;
    if (led === 'player') {
        Object.assign(walker, { brisk: true, spin: 0, kx: 0, kz: 0, headTo: face, ...(routine.runs && { runs: true }) });
    }

    /** One step of the player's steering, for them and for looking ahead. */
    const steer = (at: { x: number; z: number; head: number; spin: number }, dt: number) => {
        const wanted = clamp(wrap(face - at.head) * 17, -11, 11);
        const already = at.spin * wanted > 0 ? Math.abs(at.spin) : 0;
        at.spin = Math.sign(wanted) * Math.min(Math.abs(wanted), already + 170 * dt);
        at.head = wrap(at.head + at.spin * dt);
        at.x += Math.sin(at.head) * walker.v * dt;
        at.z += Math.cos(at.head) * walker.v * dt;
    };
    if (led === 'player') {
        walker.ahead = (seconds, out) => {
            const at = { x, z, head: walker.head!, spin: walker.spin! };
            const count = Math.max(1, Math.ceil(seconds / 0.03));
            for (let i = 0; i < count; i++) { steer(at, seconds / count); }
            out.x = at.x - x + (walker.kx || 0) * Math.min(seconds, 0.25);
            out.z = at.z - z + (walker.kz || 0) * Math.min(seconds, 0.25);
            out.h = at.head;
            return out;
        };
    }
    if (led === 'crowd') {
        walker.ahead = (seconds, out) => {
            const most = 1.9 * seconds;
            out.x = (walker.rx ?? walker.wx ?? 0) * seconds + (walker.kx || 0) * Math.min(seconds, 0.25);
            out.z = (walker.rz ?? walker.wz ?? 0) * seconds + (walker.kz || 0) * Math.min(seconds, 0.25);
            out.h = walker.head! + clamp(wrap(walker.headTo! - walker.head!) * (1 - Math.exp(-4 * seconds)), -most, most);
            return out;
        };
    }

    const goTo = (step: Step, dt: number) => {
        face = wrap(face + (step.bend ?? 0) * dt);
        if (led === 'player') {
            walker.v += clamp(speed - walker.v, -18 * dt, 18 * dt);
            if (routine.runs) { walker.vTo = speed; }
        } else {
            walker.v += clamp(speed - walker.v, -1.6 * dt, 1.15 * dt);
        }
        if (led === 'spot') {
            walker.mesh.rotation.y += (step.bend ?? 0) * dt;
            return;
        }
        const fromX = x;
        const fromZ = z;
        if (led === 'player') {
            const at = { x, z, head: walker.head!, spin: walker.spin! };
            walker.headTo = face;
            steer(at, dt);
            ({ x, z } = at);
            walker.head = at.head;
            walker.spin = at.spin;
        } else {
            if (led === 'crowd') {
                walker.headTo = face;
                walker.spin = (walker.spin || 0) + (clamp(wrap(face - walker.head!) * 5, -1.7, 1.7) - (walker.spin || 0)) * (1 - Math.exp(-dt * 9));
                walker.head = wrap(walker.head! + walker.spin * dt);
            } else {
                walker.head = face;
                walker.headTo = routine.knowsTurn ? face : undefined;
            }
            const aside = step.aside ?? 0;
            walker.wx = Math.sin(walker.head!) * walker.v + Math.cos(walker.head!) * aside;
            walker.wz = Math.cos(walker.head!) * walker.v - Math.sin(walker.head!) * aside;
            x += walker.wx * dt;
            z += walker.wz * dt;
        }
        // pushed along, and losing that speed again
        const push = Math.hypot(walker.kx || 0, walker.kz || 0);
        if (push > 0.04) {
            x += walker.kx! * dt;
            z += walker.kz! * dt;
            walker.kx! *= Math.exp(-dt * 3.4);
            walker.kz! *= Math.exp(-dt * 3.4);
            walker.pv = Math.max(walker.v, push);
        } else {
            walker.kx = 0;
            walker.kz = 0;
            walker.pv = undefined;
        }
        if (led === 'crowd') {
            const f = 1 - Math.exp(-dt * 12);
            walker.rx = (walker.rx ?? walker.wx!) + ((x - fromX) / dt - (walker.rx ?? walker.wx!)) * f;
            walker.rz = (walker.rz ?? walker.wz!) + ((z - fromZ) / dt - (walker.rz ?? walker.wz!)) * f;
        }
        walker.mesh.position.set(x, 0, z);
    };

    /** Poses them the way the game does: a run-up when they're new or long gone, and catching up after a short absence. */
    const pose = () => {
        const last = moves.lastSeen(walker);
        const { position } = walker.mesh;
        const gone = last && !walker.tread ? Math.hypot(position.x - last.x, position.z - last.z) : 0;
        if (!last || wait > 0.6 || gone > 1.1) {
            moves.runUp(walker, time, random);
        } else if (wait > 0.07) {
            moves.catchUp(walker, wait, time, random);
        } else {
            moves.pose(walker, wait, time, random);
        }
        wait = 0;
    };
    const look = (): Float64Array => {
        const numbers = [used, walker.mesh.position.x, walker.mesh.position.z, walker.mesh.rotation.y, walker.blinkU.value, walker.prop || 0];
        for (const { position, quaternion } of walker.bones) {
            numbers.push(position.x, position.y, position.z, quaternion.x, quaternion.y, quaternion.z, quaternion.w);
        }
        numbers.push(...moves.feet(walker));
        // A hash would hide this: broken numbers all look alike.
        if (numbers.some((number) => !Number.isFinite(number))) { throw new Error(`${routine.name} has a number that isn't one`); }
        return new Float64Array(numbers);
    };

    const { style, phase, lookIn, blink } = walker;
    const rolled = JSON.stringify([Object.entries(style).sort(([a], [b]) => (a < b ? -1 : 1)), phase, lookIn, blink]);
    const prints: Record<string, string> = { 'how they walk': await tools.digest([rolled]) };
    let frames = 0;
    for (const step of routine.steps) {
        const seen: Float64Array[] = [];
        speed = step.speed ?? speed;
        face = wrap(face + (step.turn ?? 0));
        walker.lod = step.lod ?? walker.lod;
        if (step.jump) {
            x += Math.sin(walker.head!) * step.jump;
            z += Math.cos(walker.head!) * step.jump;
        }
        if (step.shove) {
            const { toward, force } = step.shove;
            const way = walker.mesh.rotation.y + toward;
            walker.kx = (walker.kx || 0) + Math.sin(way) * force * 0.5;
            walker.kz = (walker.kz || 0) + Math.cos(way) * force * 0.5;
            walker.hit = { x: Math.sin(way), z: Math.cos(way), k: force * 0.55, twist: (toward > 0 ? 1 : -1) * 0.9 };
        }
        if (step.arms !== undefined) { walker.act = step.arms; }
        if (step.gaze !== undefined) { walker.gaze = step.gaze; }
        walker.pointYaw = step.pointYaw;
        const count = Math.round(step.seconds / frame);
        for (let i = 0; i < count; i++) {
            time += frame;
            wait += frame;
            goTo(step, frame);
            const hidden = i * frame < (step.away ?? 0);
            if (hidden || wait < (routine.every ?? 0)) { continue; }
            pose();
            frames++;
            if (frames % 3 === 0 || i === count - 1) { seen.push(look()); }
        }
        prints[step.name] = `${used} ${await tools.digest(seen)}`;
    }
    return prints;
}

/** What people take up: their habits, every named activity, and what they stop to do, for many rolls of the dice. */
export async function chooseActivities<W extends Performer>(
    recipe: object,
    seed: number,
    moves: Moves<W>,
    tools: { rng(seed: number): Random; digest(parts: string[]): Promise<string> },
): Promise<string> {
    const walker = moves.make(recipe, tools.rng(seed));
    const dice = tools.rng(seed + 1);
    let used = 0;
    const random = () => {
        used++;
        return dice();
    };
    const sorted = (value: object | null) => (value ? JSON.stringify(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : 'nothing');
    const lines: string[] = [];
    for (let i = 0; i < 60; i++) {
        lines.push(sorted(moves.habit(walker, random)), moves.pickPause(walker, random), String(used));
    }
    for (const side of [1, -1]) {
        for (const idleArm of [0.2, 0.42, 0.48, 0.8]) {
            Object.assign(walker.style, { side, idleArm });
            for (const kind of ['phone', 'hips', 'pocket', 'photo', 'strap', 'bag', 'watch', 'shade', 'point', 'talk', 'look', 'chat']) {
                lines.push(sorted(moves.doing(walker, kind)));
            }
        }
    }
    return tools.digest(lines);
}

const WALKS = ['bouncy', 'brisk', 'stroll', 'sway', 'amble', 'easy', 'swagger', 'light', 'loose', 'bustle', 'march', 'drift'];
const TYPES = ['lean', 'average', 'athletic', 'stocky', 'big', 'petite', 'slender', 'sporty', 'curvy', 'plus'];

const shoves = (while_: string, force: number): Step[] => [
    { name: `shoved from behind ${while_}`, seconds: 1.4, shove: { toward: 0, force } },
    { name: `shoved from the front ${while_}`, seconds: 1.4, shove: { toward: Math.PI, force } },
    { name: `shoved to the left ${while_}`, seconds: 1.4, shove: { toward: Math.PI / 2, force } },
    { name: `shoved to the right ${while_}`, seconds: 1.4, shove: { toward: -Math.PI / 2, force } },
];

/** Everything the crowd may ask of someone. */
const outing: Step[] = [
    { name: 'appears walking', seconds: 2, speed: 1.2 },
    { name: 'turns gently', seconds: 2.5, bend: 0.4 },
    { name: 'turns sharply', seconds: 2.2, turn: -2 },
    { name: 'turns right round', seconds: 2.6, turn: 3 },
    { name: 'moves over to the left', seconds: 1.4, aside: 0.55 },
    { name: 'moves over to the right', seconds: 1.4, aside: -0.55 },
    { name: 'speeds up', seconds: 2, speed: 1.9 },
    { name: 'slows down', seconds: 2.5, speed: 0.35 },
    { name: 'walks on', seconds: 1.5, speed: 1.2 },
    ...shoves('walking', 1.4),
    { name: 'stops', seconds: 2, speed: 0 },
    { name: 'stands around', seconds: 7 },
    { name: 'turns to the left standing', seconds: 2, turn: 1.1 },
    { name: 'turns far to the right standing', seconds: 2.6, turn: -2.5 },
    ...shoves('standing', 2.4),
    { name: 'steps aside', seconds: 1.4, aside: 0.4 },
    { name: 'sets off', seconds: 2, speed: 1.2 },
    { name: 'is out of view a moment', seconds: 1, away: 0.2 },
    { name: 'is out of view half a second', seconds: 1.5, away: 0.5 },
    { name: 'is out of view a long time', seconds: 3.5, away: 2 },
    { name: 'is moved a meter', seconds: 1.2, jump: 1.05 },
    { name: 'is out of view while stopping', seconds: 4, speed: 0, away: 3 },
];

const everyWalk: Routine[] = WALKS.map((walk, i) => ({
    name: `crowd, ${walk}`,
    seed: 700 + i,
    fixed: { walk, type: TYPES[i % 10] },
    led: 'crowd',
    size: 0.97 + (i % 4) * 0.02,
    steps: outing,
}));

/** As in Body types, with the Turn and Walk buttons. */
const onTheSpot: Routine[] = WALKS.map((walk, i) => ({
    name: `on the spot, ${walk}`,
    seed: 730 + i,
    fixed: { walk, type: TYPES[(i + 5) % 10] },
    led: 'spot',
    steps: [
        { name: 'appears walking', seconds: 3, speed: 1.2 },
        { name: 'is turned round', seconds: 2, bend: 0.55 },
        { name: 'is out of view a moment', seconds: 1, away: 0.3 },
        { name: 'stops', seconds: 3, speed: 0 },
        { name: 'sets off', seconds: 1.5, speed: 1.4 },
    ],
}));

/** With only a heading, the hips turn as far as the standing leg lets them. */
const byHeading: Routine[] = ['lean', 'big', 'curvy', 'average'].map((type, i) => ({
    name: `heading only, ${type}`,
    seed: 760 + i,
    fixed: { walk: WALKS[i * 3], type },
    led: 'heading',
    knowsTurn: i % 2 === 1,
    steps: outing,
}));

const player: Routine[] = ['average', 'plus', 'athletic', 'petite'].map((type, i) => ({
    name: `player, ${type}`,
    seed: 780 + i,
    fixed: { walk: WALKS[i * 2 + 1], type },
    led: 'player',
    runs: true,
    steps: [
        { name: 'appears standing', seconds: 1.5, speed: 0 },
        { name: 'sets off', seconds: 3, speed: 2.5 },
        { name: 'turns gently', seconds: 2.5, bend: 0.5 },
        { name: 'turns sharply', seconds: 2, turn: 1.6 },
        { name: 'turns right round', seconds: 2.5, turn: -3 },
        { name: 'speeds up', seconds: 2, speed: 4 },
        { name: 'goes at top speed', seconds: 3, speed: 5.5 },
        { name: 'turns gently at top speed', seconds: 2, bend: -0.6 },
        { name: 'turns sharply at top speed', seconds: 2, turn: -1.7 },
        { name: 'turns right round at top speed', seconds: 2, turn: 3 },
        ...shoves('at top speed', 2.6),
        { name: 'stumbles', seconds: 1.5, speed: 0.76, shove: { toward: Math.PI, force: 3 } },
        { name: 'squeezes past slowly', seconds: 2, speed: 0.3 },
        { name: 'stops', seconds: 2, speed: 0 },
        { name: 'turns on the spot', seconds: 2.5, turn: 2.6 },
        ...shoves('standing', 2),
        { name: 'bolts', seconds: 2, speed: 2.45 },
        { name: 'is out of view a long time', seconds: 2, away: 1 },
    ],
}));

/** Walking, running and changing between the two. */
const runner: Routine[] = ['average', 'big', 'petite'].map((type, i) => ({
    name: `runner, ${type}`,
    seed: 790 + i,
    fixed: { walk: WALKS[i * 4 + 2], type },
    led: 'player',
    runs: true,
    frame: [1 / 60, 1 / 144, 1 / 30][i],
    steps: [
        { name: 'appears standing', seconds: 1, speed: 0 },
        { name: 'walks', seconds: 2, speed: 2 },
        { name: 'breaks into a jog', seconds: 2, speed: 2.4 },
        { name: 'runs fast', seconds: 2.5, speed: 5.5 },
        { name: 'turns gently', seconds: 2, bend: 0.5 },
        { name: 'slows to a jog', seconds: 1.5, speed: 2.3 },
        { name: 'goes back to walking', seconds: 2, speed: 1.7 },
        { name: 'bolts', seconds: 2, speed: 5.5 },
        { name: 'is out of view a long time', seconds: 2, away: 1 },
        { name: 'stops', seconds: 2, speed: 0 },
    ],
}));

/** Other frame rates, and people so far off that they're posed less often. */
const otherRates: Routine[] = [
    { name: '30 frames a second', frame: 1 / 30, every: 0, lod: 0 },
    { name: '144 frames a second', frame: 1 / 144, every: 0, lod: 0 },
    { name: 'some way off', frame: 1 / 60, every: 1 / 32, lod: 2 },
    { name: 'far off', frame: 1 / 60, every: 1 / 21, lod: 3 },
].map(({ lod, ...rate }, i) => ({
    ...rate,
    seed: 800 + i,
    fixed: { walk: WALKS[(i * 5 + 2) % 12], type: TYPES[i * 2] },
    led: 'crowd',
    steps: outing.map((step, k) => (k ? step : { ...step, lod })),
}));

const GESTURES = ['hips', 'pocket', 'phone', 'tap', 'photo', 'strap', 'bag', 'watch', 'shade', 'point', 'whatup', 'rub', 'palm', 'talk'];

const gestureSteps: Step[] = [
    { name: 'appears standing', seconds: 0.5, speed: 0 },
    ...GESTURES.flatMap((gesture): Step[] => [
        { name: `${gesture}, both hands`, seconds: 0.9, arms: { L: gesture, R: gesture } },
        { name: `${gesture}, left hand`, seconds: 0.5, arms: { L: gesture } },
        { name: `${gesture}, right hand`, seconds: 0.7, arms: { L: null, R: gesture }, pointYaw: 0.8 },
    ]),
    { name: 'puts their hands down', seconds: 1.2, arms: null },
    { name: 'looks at someone', seconds: 1, gaze: { yaw: 0.9, pitch: 0.02, nod: 0.05 } },
    { name: 'looks down', seconds: 1, gaze: { pitch: 0.42 } },
    { name: 'looks away', seconds: 0.8, gaze: null },
    { name: 'holds a phone walking', seconds: 2, speed: 1.1, arms: { R: 'phone' }, gaze: { pitch: 0.42 } },
    { name: 'holds straps turning', seconds: 1.5, turn: 1.5, arms: { L: 'strap', R: 'strap' }, gaze: null },
    { name: 'has their hands in their pockets when shoved', seconds: 1.5, arms: { L: 'pocket', R: 'pocket' }, shove: { toward: 1, force: 2 } },
    { name: 'points after being away', seconds: 1.5, arms: { L: 'point' }, pointYaw: -0.7, away: 0.3 },
    { name: 'photographs after a long time', seconds: 2, speed: 0, arms: { L: 'photo', R: 'photo' }, away: 1 },
];

/** Between them they have a hood, straps, a crossbody bag and a skirt, which all change where hands go. */
const dressed: Record<string, string>[] = [
    { type: 'average', outer: 'hoodie', bag: 'backpack' },
    { type: 'big', outer: 'none', top: 'tee', bag: 'crossbody' },
    { type: 'petite', outer: 'none', top: 'dress', bag: 'none' },
    { type: 'slender', outer: 'blazer', bag: 'waist' },
];

const everyGesture: Routine[] = dressed.map((fixed, i) => ({
    name: `gestures, ${fixed.type}`,
    seed: 820 + i,
    fixed,
    led: i === 3 ? 'spot' : 'crowd',
    steps: gestureSteps,
}));

export const ROUTINES: Routine[] = [...everyWalk, ...onTheSpot, ...byHeading, ...player, ...otherRates, ...everyGesture, ...runner];
