// The runs that the crowd and the player are recorded from: a seed and scripted input, with a hash of everything that anyone is
// doing taken as they go. scripts/crowd-fingerprints.mjs sends these functions into the page as text, so they may use nothing from
// outside themselves but each other. Math that differs between devices comes in as `exact`, as it does in the game.
import type { CrowdPerson } from '../../../resources/js/game/crowd/person.ts';
import type { Party } from '../../../resources/js/game/crowd/party.ts';
import type { Player } from '../../../resources/js/game/player/player.ts';

/** The game's own math; see core/dmath.ts. */
export interface Exact {
    sin(x: number): number;
    cos(x: number): number;
    atan2(y: number, x: number): number;
}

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

/** The game being recorded. */
export interface RunCode {
    exact: Exact;
    /** Begins a run with a seed and this many people. */
    start(seed: number, count: number): void;
    join(): void;
    quit(): void;
    step(): void;
    /** Whether the crowd walks. */
    setWalking(on: boolean): void;
    /** The keys held down, by code. */
    keys(codes: string[]): void;
    /** A thumb on the screen: how far it leans, up to 1. null lets go. */
    stick(lean: { x: number; y: number } | null): void;
    /** Asks for a shout in the next step. */
    shout(): void;
    /** Turns the camera, as dragging does. */
    look(yaw: number): void;
    putPlayer(x: number, z: number, head: number): void;
    putPerson(i: number, put: Pushed): void;
    people(): CrowdPerson[];
    parties(): Party[];
    player(): Player | null;
    solids(): { x: number; z: number; r: number }[];
    /** Of everything that decides what happens next. */
    hash(): string;
}

export type RunName = '60 people' | '100 people' | '300 people' | 'a long walk' | 'along the edges' | 'bumps' | 'coming and going';

export interface Run {
    name: RunName;
    /** How many people. */
    count: number;
    seed: number;
    /** How long to watch the crowd on its own. The other runs last as long as their script. */
    seconds?: number;
}

export const RUNS: Run[] = [
    { name: '60 people', count: 60, seed: 1, seconds: 240 },
    { name: '100 people', count: 100, seed: 2, seconds: 180 },
    { name: '300 people', count: 300, seed: 3, seconds: 60 },
    { name: 'a long walk', count: 100, seed: 4 },
    { name: 'along the edges', count: 60, seed: 5 },
    { name: 'bumps', count: 60, seed: 6 },
    { name: 'coming and going', count: 100, seed: 7 },
];

export interface Recording {
    /** For each few seconds, the bumps so far and a hash of everything. */
    print: Record<string, string>;
    /** How often each thing happened, to see what a run covers. */
    happened: Record<string, number>;
}

/** Does a run and records it. `watch` sees every step, for tests of the rules. */
export async function record({ name, count, seed, seconds = 0 }: Run, code: RunCode, watch?: (time: number) => void): Promise<Recording> {
    const RATE = 60;
    const PRINT_EVERY = 5 * RATE;
    const print: Record<string, string> = {};
    const happened: Record<string, number> = {};
    const tick = (what: string) => { happened[what] = (happened[what] ?? 0) + 1; };
    let steps = 0;
    let modes: string[] = [];

    const takePrint = () => {
        const player = code.player();
        print[`${Math.round(steps / RATE * 100) / 100} s`] = `${player ? `${player.bumps} bumps, ` : ''}${code.hash()}`;
    };
    const notice = () => {
        const now = code.parties().map(({ mode, kind }) => (mode === 'stop' ? `stop: ${kind}` : mode));
        now.forEach((mode, i) => { if (modes[i] !== undefined && modes[i] !== mode) { tick(mode); } });
        modes = now;
    };
    const go: Go = async (duration) => {
        for (let left = Math.round(duration * RATE); left > 0; left--) {
            code.step();
            steps++;
            notice();
            watch?.(steps / RATE);
            if (steps % PRINT_EVERY === 0) { takePrint(); }
        }
    };
    const start = (people: number) => {
        code.start(seed, people);
        modes = [];
    };

    start(count);
    if (name === '60 people' || name === '300 people') {
        await go(seconds);
    } else if (name === '100 people') {
        await go(80);
        code.setWalking(false);
        await go(6);
        code.setWalking(true);
        await go(seconds - 86);
    } else if (name === 'a long walk') {
        await longWalk(code, go);
    } else if (name === 'along the edges') {
        await alongTheEdges(code, go, tick);
    } else if (name === 'bumps') {
        await bumpEveryWay(code, go, tick);
    } else {
        await comeAndGo(code, go, start);
    }
    takePrint();
    return { print, happened };
}

type Go = (seconds: number) => Promise<void>;

/** Past the point where the park repeats and back again: at a stretch, stopping, turning on the spot, doubling back and shouting. */
export async function longWalk(code: RunCode, go: Go): Promise<void> {
    const { cos, sin } = code.exact;
    code.join();
    await go(1);
    const plan: [seconds: number, keys: string[]][] = [
        [4, ['KeyW']], [1.2, []], [3, ['KeyW', 'KeyD']], [3, ['KeyW', 'KeyA']], [7, ['KeyW']], [0.8, []],
        [1.5, ['KeyS']], [1, ['KeyA']], [2.5, ['ArrowUp']], [0.6, ['ArrowLeft', 'ArrowRight']], [5, ['ArrowUp']],
    ];
    for (const yaw of [Math.PI, Math.PI, Math.PI, 0]) {
        for (const [seconds, keys] of plan) {
            code.keys(keys);
            if (seconds === 7) {
                // shouting halfway, and again too soon
                code.look(yaw + 0.1);
                await go(3.5);
                code.shout();
                await go(1);
                code.shout();
                await go(2.5);
            } else {
                await go(seconds);
            }
            if (!keys.length) { code.look(yaw); }
        }
    }
    // a thumb instead of keys, leaning a little and then all the way, and round in a circle
    code.keys([]);
    for (let i = 0; i < 24; i++) {
        const lean = i < 6 ? 0.4 : 1;
        code.stick({ x: sin(i / 3) * lean, y: cos(i / 3) * lean });
        await go(0.5);
    }
    code.stick(null);
    await go(2);
}

/** Up to solid things from several sides, along both railings, and onto every patio, on both sides of the repeat. */
export async function alongTheEdges(code: RunCode, go: Go, count: (what: string) => void): Promise<void> {
    const { cos, sin } = code.exact;
    code.join();
    const solids = code.solids().filter(({ x }) => Math.abs(x) < 5.8);
    for (let i = 0; i < 28; i++) {
        const { x, z, r } = solids[Math.floor(i * solids.length / 28)];
        // straight at it, then a little to each side of its middle, from the open side of the path
        const from = -Math.sign(x) * (Math.PI / 2) + (i % 4 - 1.5) * 0.6;
        const off = [0, 0.16, -0.3][i % 3];
        const away = r + 1;
        const startX = Math.max(-5.7, Math.min(5.7, x + sin(from) * away + cos(from) * off));
        const startZ = z - (i % 2) * 120 + cos(from) * away - sin(from) * off;
        code.putPlayer(startX, startZ, from + Math.PI);
        code.look(from + Math.PI);
        code.keys(['KeyW']);
        await go(2.2);
        code.keys([]);
        await go(0.5);
    }
    for (const side of [1, -1]) {
        for (const turn of [0.4, 0.9, 1.4]) {
            code.putPlayer(side * 4.6, -36 + turn * 10, Math.PI);
            code.look(Math.PI - side * turn);
            code.keys(['KeyW']);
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
export async function bumpEveryWay(code: RunCode, go: Go, count: (what: string) => void): Promise<void> {
    const { cos, sin } = code.exact;
    code.join();
    code.keys([]);
    const kinds = ['walking', 'standing', 'phone'] as const;
    const sides = ['in front', 'front left', 'left', 'back left', 'behind', 'back right', 'right', 'front right'];
    const strength = (reaction: number | null) => (reaction === null ? 'missed' : reaction <= 1 ? 'brush' : reaction < 3 ? 'bump' : 'hard bump');
    const crowd = code.people().length;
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
            x: player.x + sin(toward) * 0.56,
            z: player.z + cos(toward) * 0.56,
            head: toward + Math.PI,
            speedX: -sin(toward) * speed,
            speedZ: -cos(toward) * speed,
            doing,
        });
        let reaction: number | null = null;
        for (let k = 0; k < 9; k++) {
            await go(0.05);
            reaction ??= code.people()[i].reaction?.lasts ?? null;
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
            for (const speed of [0, 2]) { await meet(doing, side, speed, ['KeyW']); }
        }
    }
    // through the middle of people who are talking
    for (let tries = 0; tries < 6; tries++) {
        const talking = code.parties().find(({ mode, kind, center }) => mode === 'stop' && kind === 'chat' && Math.abs(center!.x) < 4.6);
        if (talking) {
            code.putPlayer(talking.center!.x, talking.center!.z + 1.6, Math.PI);
            code.look(Math.PI);
            code.keys(['KeyW']);
            count('through a chat');
        }
        await go(2.5);
        code.keys([]);
        await go(12);
    }
}

/** The player leaves, joins again further on, and does so in a new and larger crowd. */
export async function comeAndGo(code: RunCode, go: Go, start: (people: number) => void): Promise<void> {
    code.join();
    code.keys(['KeyW']);
    await go(16);
    code.keys(['KeyW', 'KeyA']);
    await go(8);
    code.quit();
    code.keys([]);
    await go(6);
    code.join();
    code.keys(['KeyW']);
    await go(10);
    start(200);
    await go(2);
    code.join();
    code.keys(['KeyW']);
    await go(4);
    code.shout();
    await go(4);
}
