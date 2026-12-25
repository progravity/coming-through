// The runs that the crowd and the player are recorded from: a fixed list of random numbers, fixed time steps and scripted
// input, with what everyone is doing taken down as they go. scripts/crowd-fingerprints.mjs sends these functions into the page
// as text, so they may use nothing from outside themselves but each other and `digest`.

type Random = () => number;

export interface Pushed {
    x: number;
    z: number;
    /** Which way they face, and how fast they're going, in meters a second across the park. */
    head: number;
    speedX: number;
    speedZ: number;
    /** Walking, standing where they are, or standing there on a phone. */
    doing: 'walking' | 'standing' | 'phone';
}

/** Someone in the crowd or the player, as the recordings see them. */
export interface PersonNow {
    x: number;
    z: number;
    head: number;
    /** Everything else about them that's a number, always in the same order. NaN where there is none. */
    numbers: number[];
    /** What they're doing with their hands and eyes. */
    doing: unknown;
    /** How long a reaction to a bump lasts, in seconds. */
    reaction: number | null;
    bones: { position: { x: number; y: number; z: number }; quaternion: { x: number; y: number; z: number; w: number } }[];
}

export interface PartyNow {
    x: number;
    z: number;
    /** 'go', 'aim' for its way to a stop, or 'pause', and what kind of pause. */
    mode: string;
    kind: string | null;
    size: number;
    numbers: number[];
}

/** The crowd and the player being recorded, whichever version of them that is. */
export interface CrowdCode {
    useRandom(random: Random): void;
    /** Empties the path and puts this many people on it. */
    fill(count: number): void;
    join(): void;
    quit(): void;
    /** One frame, as the main loop does it. */
    step(dt: number): void;
    /** Whether the crowd walks, and whether effort goes only where it shows. */
    setWalking(on: boolean): void;
    setSavings(on: boolean): void;
    /** The keys held down, by code. */
    keys(codes: string[]): void;
    /** A thumb on the screen: how far it leans, up to 1, and whether it hurries. null lets go. */
    stick(lean: { x: number; y: number; hurry: boolean } | null): void;
    /** Turns the camera, as dragging does. */
    look(yaw: number): void;
    putPlayer(x: number, z: number, head: number): void;
    putPerson(i: number, put: Pushed): void;
    people(): PersonNow[];
    parties(): PartyNow[];
    player(): (PersonNow & { bumps: number; meters: number }) | null;
    /** Where the camera is and what it follows. */
    camera(): number[];
    bubbles(): { text: string; by: number; numbers: number[] }[];
    /** How many people are drawn at each detail level. */
    tally(): number[];
    solids(): { x: number; z: number; r: number }[];
}

export type RunName = '60 people' | '100 people' | '300 people' | 'a long walk' | 'along the edges' | 'bumps' | 'uneven frames';

export interface Run {
    name: RunName;
    /** How many people. */
    count: number;
    seed: number;
    /** How long to watch the crowd on its own. The other runs last as long as their script. */
    seconds?: number;
    /** Less of it in Node, where it's slow, to keep `npm test` quick. */
    secondsInNode?: number;
}

export const RUNS: Run[] = [
    { name: '60 people', count: 60, seed: 1, seconds: 240 },
    { name: '100 people', count: 100, seed: 2, seconds: 180 },
    { name: '300 people', count: 300, seed: 3, seconds: 120, secondsInNode: 45 },
    { name: 'a long walk', count: 100, seed: 4 },
    { name: 'along the edges', count: 60, seed: 5 },
    { name: 'bumps', count: 60, seed: 6 },
    { name: 'uneven frames', count: 100, seed: 7 },
];

export interface Recording {
    /** For each few seconds, how many random numbers have been used, the bumps so far and a hash of everything else. */
    print: Record<string, string>;
    /** How often each thing happened, to see what a run covers and to check the rules by. */
    happened: Record<string, number>;
    /** What was said, in order. */
    said: string[];
}

export interface Tools {
    rng(seed: number): Random;
    digest(parts: (string | ArrayBufferView)[]): Promise<string>;
}

/** Does a run and records it. `watch` sees every frame, for tests of the rules. */
export async function record({ name, count, seed, seconds = 0 }: Run, code: CrowdCode, { rng, digest }: Tools, watch?: (time: number) => void): Promise<Recording> {
    const FRAME = 1 / 60;
    const SAMPLE = 0.5;
    const CHUNK = 5;
    const dice = rng(seed * 7919);
    let used = 0;
    code.useRandom(() => {
        used++;
        return dice();
    });
    const print: Record<string, string> = {};
    const happened: Record<string, number> = {};
    const said: string[] = [];
    const tick = (what: string) => { happened[what] = (happened[what] ?? 0) + 1; };
    let parts: (string | ArrayBufferView)[] = [];
    let time = 0;
    let nextSample = 0;
    let nextChunk = CHUNK;
    let modes: string[] = [];
    let spoken = new Map<string, number>();

    const sample = () => {
        const people = code.people();
        const player = code.player();
        const numbers: number[] = [];
        const words: unknown[] = [];
        for (const person of people) {
            numbers.push(person.x, person.z, person.head, ...person.numbers);
            words.push(person.doing);
        }
        for (const party of code.parties()) {
            numbers.push(party.x, party.z, party.size, ...party.numbers);
            words.push(party.mode, party.kind);
        }
        if (player) { numbers.push(player.x, player.z, player.head, player.bumps, player.meters, ...player.numbers); }
        numbers.push(...code.camera(), ...code.tally(), used);
        for (const { text, by, numbers: shown } of code.bubbles()) {
            words.push(text);
            numbers.push(by, ...shown);
        }
        parts.push(Float64Array.from(numbers), JSON.stringify(words));
    };
    const poses = () => {
        const numbers: number[] = [];
        for (const { bones } of code.people()) {
            for (const { position, quaternion } of bones) { numbers.push(position.y, quaternion.x, quaternion.y, quaternion.z, quaternion.w); }
        }
        parts.push(Float64Array.from(numbers));
    };
    const finishChunk = async () => {
        poses();
        const player = code.player();
        print[`${Math.round(time * 100) / 100} s`] = `${used} random numbers, ${player ? `${player.bumps} bumps, ` : ''}${await digest(parts)}`;
        parts = [];
    };
    const notice = () => {
        const now = code.parties().map(({ mode, kind }) => (mode === 'pause' ? `pause: ${kind}` : mode));
        now.forEach((mode, i) => { if (modes[i] !== undefined && modes[i] !== mode) { tick(mode); } });
        modes = now;
        const speaking = new Map<string, number>();
        for (const { text, by, numbers } of code.bubbles()) {
            const key = `${by} ${text}`;
            // how long ago it was said comes first, and it starts below 0
            speaking.set(key, numbers[0]);
            const before = spoken.get(key);
            if (before === undefined || numbers[0] < before) { said.push(text); }
        }
        spoken = speaking;
    };
    const go = async (seconds: number, dt = FRAME) => {
        const end = time + seconds - 1e-9;
        while (time < end) {
            code.step(dt);
            time += dt;
            notice();
            watch?.(time);
            if (time >= nextSample) {
                sample();
                nextSample += SAMPLE;
            }
            if (time >= nextChunk) {
                await finishChunk();
                nextChunk += CHUNK;
            }
        }
    };
    /** People walk in and out of parties' places, so what they were doing before doesn't count as a change. */
    const fill = (people: number) => {
        code.fill(people);
        modes = [];
    };

    code.quit();
    code.setWalking(true);
    code.setSavings(true);
    fill(count);
    if (name === '60 people' || name === '300 people') {
        await go(seconds);
    } else if (name === '100 people') {
        await go(80);
        code.setWalking(false);
        await go(6);
        code.setWalking(true);
        await go(60);
        code.setSavings(false);
        await go(8);
        code.setSavings(true);
        await go(seconds - 154);
    } else if (name === 'a long walk') {
        await longWalk(code, go);
    } else if (name === 'along the edges') {
        await alongTheEdges(code, go, tick);
    } else if (name === 'bumps') {
        await bumpEveryWay(code, go, tick);
    } else {
        await unevenFrames(code, go, fill);
    }
    if (parts.length) { await finishChunk(); }
    return { print, happened, said };
}

type Go = (seconds: number, dt?: number) => Promise<void>;

/** Past the point where the park repeats and back again: strolling, hurrying, stopping, turning on the spot and doubling back. */
export async function longWalk(code: CrowdCode, go: Go): Promise<void> {
    code.join();
    await go(1);
    const plan: [seconds: number, keys: string[]][] = [
        [4, ['KeyW']], [1.2, []], [3, ['KeyW', 'KeyD']], [3, ['KeyW', 'KeyA']], [7, ['KeyW', 'ShiftLeft']], [0.8, []],
        [1.5, ['KeyS']], [1, ['KeyA']], [2.5, ['ArrowUp', 'ShiftRight']], [0.6, ['ArrowLeft', 'ArrowRight']], [5, ['ArrowUp', 'ShiftRight']],
    ];
    for (const yaw of [Math.PI, Math.PI, Math.PI, 0]) {
        for (const [seconds, keys] of plan) {
            code.keys(keys);
            if (keys.includes('ShiftLeft')) { code.look(yaw + 0.1); }
            await go(seconds);
            if (!keys.length) { code.look(yaw); }
        }
    }
    // a thumb instead of keys, leaning a little and then all the way, and round in a circle
    code.keys([]);
    for (let i = 0; i < 24; i++) {
        const lean = i < 6 ? 0.4 : 1;
        code.stick({ x: Math.sin(i / 3) * lean, y: Math.cos(i / 3) * lean, hurry: i > 15 });
        await go(0.5);
    }
    code.stick(null);
    await go(2);
}

/** Up to solid things from several sides, along both railings, and onto every patio, on both sides of the repeat. */
export async function alongTheEdges(code: CrowdCode, go: Go, count: (what: string) => void): Promise<void> {
    code.join();
    const solids = code.solids().filter(({ x }) => Math.abs(x) < 5.8);
    for (let i = 0; i < 28; i++) {
        const { x, z, r } = solids[Math.floor(i * solids.length / 28)];
        // straight at it, then a little to each side of its middle, from the open side of the path
        const from = -Math.sign(x) * (Math.PI / 2) + (i % 4 - 1.5) * 0.6;
        const off = [0, 0.16, -0.3][i % 3];
        const away = r + 1;
        const startX = Math.max(-5.7, Math.min(5.7, x + Math.sin(from) * away + Math.cos(from) * off));
        const startZ = z - (i % 2) * 120 + Math.cos(from) * away - Math.sin(from) * off;
        code.putPlayer(startX, startZ, from + Math.PI);
        code.look(from + Math.PI);
        code.keys(i % 5 === 4 ? ['KeyW', 'ShiftLeft'] : ['KeyW']);
        await go(2.2);
        code.keys([]);
        await go(0.5);
    }
    for (const side of [1, -1]) {
        for (const turn of [0.4, 0.9, 1.4]) {
            code.putPlayer(side * 4.6, -36 + turn * 10, Math.PI);
            code.look(Math.PI - side * turn);
            code.keys(['KeyW', 'ShiftLeft']);
            await go(3);
        }
        // the middles of the patios
        for (const z of side > 0 ? [-19, -56, -94] : [-19, -69]) {
            for (const further of [0, -120]) {
                code.putPlayer(side * 4.9, z + further, side * Math.PI / 2);
                code.look(side * Math.PI / 2);
                code.keys(['KeyW']);
                await go(2.4);
                if (Math.abs(code.player()!.x) > 6.5) { count('on a patio'); }
                code.keys(['KeyD']);
                await go(1.2);
                code.keys(['KeyS']);
                await go(2);
            }
        }
    }
    code.keys([]);
    await go(1);
}

/** Someone walking, standing or on a phone meets the player from every side, at three speeds. Then the player walks into people. */
export async function bumpEveryWay(code: CrowdCode, go: Go, count: (what: string) => void): Promise<void> {
    code.join();
    code.keys([]);
    const kinds = ['walking', 'standing', 'phone'] as const;
    const sides = ['in front', 'front left', 'left', 'back left', 'behind', 'back right', 'right', 'front right'];
    const strength = (reaction: number | null) => (reaction === null ? 'missed' : reaction <= 1 ? 'brush' : reaction < 3 ? 'bump' : 'hard bump');
    const crowd = code.people().length - 1;
    let turn = 0;
    const meet = async (doing: Pushed['doing'], side: number, speed: number, keys: string[]) => {
        const i = turn % crowd;
        turn++;
        const z = -4 - (turn % 20) * 6;
        const heading = Math.PI + (turn % 5 - 2) * 0.2;
        code.putPlayer((turn % 3 - 1) * 1.5, z, heading);
        code.look(heading);
        code.keys(keys);
        const player = code.player()!;
        const toward = heading + side * Math.PI / 4;
        // close enough to touch at once, or in a moment
        code.putPerson(i, {
            x: player.x + Math.sin(toward) * 0.56,
            z: player.z + Math.cos(toward) * 0.56,
            head: toward + Math.PI,
            speedX: -Math.sin(toward) * speed,
            speedZ: -Math.cos(toward) * speed,
            doing,
        });
        let reaction: number | null = null;
        for (let k = 0; k < 9; k++) {
            await go(0.05);
            reaction ??= code.people()[i].reaction;
        }
        count(strength(reaction));
        count(`${sides[side]}: ${strength(reaction)}`);
        count(`${doing}: ${strength(reaction)}`);
        code.keys([]);
        await go(1);
    };
    for (const doing of kinds) {
        for (let side = 0; side < sides.length; side++) {
            for (const speed of [0.9, 2.4, 4.5]) { await meet(doing, side, speed, []); }
        }
    }
    for (const doing of kinds) {
        for (const side of [0, 1, 7]) {
            for (const speed of [0, 2]) { await meet(doing, side, speed, ['KeyW', 'ShiftLeft']); }
        }
    }
    // through the middle of people who are talking
    for (let tries = 0; tries < 6; tries++) {
        const talking = code.parties().find(({ mode, kind, x }) => mode === 'pause' && kind === 'chat' && Math.abs(x) < 4.6);
        if (talking) {
            code.putPlayer(talking.x, talking.z + 1.6, Math.PI);
            code.look(Math.PI);
            code.keys(['KeyW']);
            count('through a chat');
        }
        await go(2.5);
        code.keys([]);
        await go(12);
    }
}

/** Frames of different lengths, up to the longest the main loop allows, with the player leaving and joining again. */
export async function unevenFrames(code: CrowdCode, go: Go, fill: (people: number) => void): Promise<void> {
    const lengths = [1 / 144, 1 / 60, 1 / 30, 0.05, 1 / 75, 0.0421];
    code.join();
    code.keys(['KeyW']);
    for (let i = 0; i < 60; i++) {
        if (i === 20) { code.keys(['KeyW', 'KeyA', 'ShiftLeft']); }
        if (i === 30) {
            code.quit();
            code.keys([]);
        }
        if (i === 38) {
            code.join();
            code.keys(['KeyW']);
        }
        if (i === 50) { fill(200); }
        if (i === 52) { code.join(); }
        await go(0.8, lengths[i % lengths.length]);
    }
}
