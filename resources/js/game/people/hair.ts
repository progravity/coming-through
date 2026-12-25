// Hair: a shell that rises out of the scalp along a drawn hairline, combed into chunky locks, plus falls, tails and buns
// where the style needs them.
import { bump, clamp, curve, curves, lerp, smoothstep, TAU } from '../shared/math.ts';
import { add, cross, dot, norm, scale, type Vec3 } from '../shared/vectors.ts';
import { inArea, swatch, type UV } from './atlas.ts';
import { CROWN, HEAD_WEIGHTS, type Head } from './head.ts';
import type { GridPoint, PersonMesh } from './person-mesh.ts';
import type { HairName } from './recipe.ts';
import { weigh } from './skeleton.ts';

const { sin, cos, abs, max, min, sqrt, hypot, atan2, PI } = Math;

/** Rounded locks with sharp valleys between them. */
export const clump = (x: number): number => abs(sin(x)) ** 0.55;

/** The height of the hairline from the forehead, past the temple and the ear, to the nape. */
const HAIRLINES = {
    man: curve([[0, 0.188], [0.35, 0.189], [0.6, 0.181], [0.85, 0.16], [1.08, 0.136], [1.24, 0.106], [1.4, 0.102], [1.5, 0.137], [1.8, 0.137], [2.0, 0.1], [2.3, 0.058], [PI, 0.04]]),
    woman: curve([[0, 0.186], [0.35, 0.185], [0.6, 0.176], [0.85, 0.158], [1.08, 0.137], [1.26, 0.118], [1.42, 0.118], [1.52, 0.138], [1.8, 0.138], [2.0, 0.1], [2.3, 0.06], [PI, 0.044]]),
    /** Over the ears. */
    cover: curve([[0, 0.184], [0.4, 0.18], [0.7, 0.165], [0.95, 0.14], [1.1, 0.1], [1.3, 0.06], [PI, 0.03]]),
};

interface Fall {
    /** The height of the tips above the chin. Below 0 it reaches the shoulders. */
    tips: number;
    /** How far it spreads on the way down. */
    flare: number;
    /** How many locks it's combed into. */
    locks: number;
    /** How far round toward the face it starts, in radians. */
    front: number;
    wave?: number;
}

interface HairStyle {
    line: keyof typeof HAIRLINES;
    /** How far the hair stands out at a point on the scalp. */
    thickness(point: Vec3): number;
    /** Which way it's combed: a lock for every π. */
    comb?(point: Vec3, angle: number): number;
    /** How deep the locks are. */
    lock?: number;
    /** How deep the curls are, for hair too curly to comb. */
    curls?: number;
    /** How ragged the hairline is. */
    ragged?: number;
    /** How far bangs come down the forehead. */
    bangs?: number;
    /** Rounds out all over and past the hairline. */
    round?: boolean;
    fall?: Fall;
    tail?: 'pony' | 'bun';
}

/** Combed back toward where a tail is tied. */
const towardTie = ([x, y]: Vec3): number => atan2(x, y - 0.1);

const TIED_BACK = {
    line: 'woman',
    thickness: ([, y]: Vec3) => 0.0065 + 0.004 * smoothstep(0.17, 0.215, y),
    comb: (point: Vec3) => towardTie(point) * 11,
    lock: 0.0028,
} as const;

const HAIRSTYLES: Record<Exclude<HairName, 'bald'>, HairStyle> = {
    buzz: { line: 'man', thickness: () => 0.0042 },
    crop: {
        line: 'man',
        thickness: ([, y]) => 0.008 + 0.012 * smoothstep(0.16, 0.22, y),
        comb: ([x, , z]) => x * 95 + 2 * sin(z * 40),
        lock: 0.0045,
    },
    quiff: {
        line: 'man',
        thickness: ([, y, z]) => 0.006 + 0.034 * smoothstep(0.165, 0.215, y) * smoothstep(-0.09, 0.07, z) + 0.008 * smoothstep(0.17, 0.22, y),
        comb: ([x, , z]) => x * 88 + 10 * z,
        lock: 0.006,
    },
    sidepart: {
        line: 'man',
        thickness: ([x, y]) => 0.0075 + 0.019 * smoothstep(0.16, 0.215, y) * (1 - 0.85 * bump(x, 0.034, 0.008)) * (x < 0.034 ? 1 : 0.6),
        comb: ([x, , z]) => z * 85 + (x - 0.034) * 38,
        lock: 0.005,
    },
    messy: {
        line: 'man',
        thickness: ([, y]) => 0.012 + 0.017 * smoothstep(0.14, 0.215, y),
        comb: (point) => towardTie(point) * 7 + 3 * sin(point[2] * 55) + point[1] * 40,
        lock: 0.011,
        ragged: 0.007,
    },
    curls: { line: 'man', thickness: ([, y]) => 0.018 + 0.014 * smoothstep(0.14, 0.215, y), curls: 0.012 },
    afro: { line: 'woman', thickness: ([, y]) => 0.05 + 0.012 * smoothstep(0.1, 0.2, y), curls: 0.008, round: true },
    pixie: {
        line: 'woman',
        thickness: ([, y]) => 0.01 + 0.017 * smoothstep(0.15, 0.215, y),
        comb: ([x, , z]) => z * 60 + x * 45,
        lock: 0.006,
        bangs: 0.022,
    },
    bob: {
        line: 'cover',
        thickness: ([, y]) => 0.013 + 0.007 * smoothstep(0.16, 0.215, y),
        comb: (_point, angle) => angle * 13,
        lock: 0.0045,
        bangs: 0.034,
        fall: { tips: 0.012, flare: 0.014, locks: 13, front: 0.92 },
    },
    long: {
        line: 'cover',
        thickness: ([x, y]) => 0.011 + 0.008 * smoothstep(0.16, 0.215, y) - 0.009 * bump(x, 0.012, 0.005) * smoothstep(0.17, 0.2, y),
        comb: (_point, angle) => angle * 12,
        lock: 0.004,
        fall: { tips: -0.2, flare: 0.004, locks: 12, front: 1.0 },
    },
    wavy: {
        line: 'cover',
        thickness: ([x, y]) => 0.015 + 0.01 * smoothstep(0.16, 0.215, y) - 0.009 * bump(x, -0.02, 0.006) * smoothstep(0.17, 0.2, y),
        comb: ([, y], angle) => angle * 10 + sin(y * 80),
        lock: 0.006,
        fall: { tips: -0.135, flare: 0.016, locks: 10, front: 0.95, wave: 0.011 },
    },
    ponytail: { ...TIED_BACK, tail: 'pony' },
    bun: { ...TIED_BACK, tail: 'bun' },
};

/** Whether the style hides the ears. */
export function coversEars(name: HairName): boolean {
    if (name === 'bald') { return false; }
    const { fall, round } = HAIRSTYLES[name];
    return Boolean(fall || round);
}

/** How far under the skin the shell runs where there's no hair. */
const UNDER_SKIN = -0.0045;

const hairUV = (angle: number, down: number): UV => inArea('hair', angle / TAU + 0.5, down);

export function addHair(mesh: PersonMesh, head: Head, name: HairName, detailed: boolean, hat: boolean): void {
    if (name === 'bald') { return; }
    const style = HAIRSTYLES[name];
    addShell(mesh, head, style, detailed, hat);
    if (style.fall) {
        addFall(mesh, head, style.fall, detailed, hat);
    }
    if (style.tail) {
        addTail(mesh, head, style.tail, detailed, hat);
    }
}

function addShell(mesh: PersonMesh, head: Head, style: HairStyle, detailed: boolean, hat: boolean): void {
    const columns = detailed ? 104 : 44;
    const rows = detailed ? 48 : 20;
    mesh.addGrid(Array.from({ length: rows + 1 }, (_, i) => {
        const ring = lerp(1.2, CROWN, i / rows);
        return Array.from({ length: columns + 1 }, (_column, j): GridPoint => {
            const angle = (j / columns * 2 - 1) * PI;
            const point = head.base(angle, ring);
            const rise = hairRise(style, point, angle, ring, hat);
            return {
                position: head.place(add(point, scalpNormal(head, point, angle, ring), rise)),
                uv: hairUV(angle, 1 - i / rows),
                weights: HEAD_WEIGHTS,
            };
        });
    }));
}

/** Straight out from the scalp. */
function scalpNormal(head: Head, point: Vec3, angle: number, ring: number): Vec3 {
    const above = head.base(angle, min(CROWN, ring + 0.3));
    const beside = head.base(angle + 0.05, ring);
    // the rings close up at the crown, so there it goes by the shape of the head instead
    const normal = ring > 12.4
        ? norm([point[0] * 4, 1, point[2] * 4])
        : norm(cross(add(beside, point, -1), add(above, point, -1)));
    return dot(normal, [point[0], point[1] - 0.1, point[2]]) < 0 ? scale(normal, -1) : normal;
}

/** How far the shell stands out from the scalp at a point. */
function hairRise(style: HairStyle, point: Vec3, angle: number, ring: number, hat: boolean): number {
    const fromFront = abs(angle);
    const height = point[1];
    let edge = HAIRLINES[style.line](fromFront) + (style.ragged ?? 0) * sin(angle * 17);
    if (style.bangs && !hat) {
        edge -= style.bangs * smoothstep(0.95, 0.55, fromFront) * (1 - 0.22 * clump(angle * 9 + 1));
    }
    if (style.round) {
        edge = lerp(edge, 0.1, smoothstep(0.9, 1.3, fromFront)) - (fromFront > 1.3 ? 0.02 : 0);
    }
    const aboveEdge = height - edge;
    if (aboveEdge <= -0.004) { return UNDER_SKIN; }

    let thickness = style.thickness(point);
    if (hat) {
        // pressed flat where a hat sits
        thickness = min(thickness, lerp(thickness, 0.006, smoothstep(0.135, 0.155, height + (fromFront > 1.2 ? 0.012 : 0))));
    }
    if (style.comb && style.lock && !hat) {
        thickness += style.lock * (clump(style.comb(point, angle)) - 0.6) * (ring > 12 ? CROWN - ring : 1);
    }
    if (style.curls) {
        thickness += curl(point, style.curls * (hat && height > 0.15 ? 0.2 : 1)) - style.curls * 0.5;
    }
    const fade = style.round ? smoothstep(-0.02, 0.06, aboveEdge) : 1;
    return lerp(UNDER_SKIN, thickness * fade, sqrt(clamp(aboveEdge / 0.03)));
}

/** Tight curls: small bumps in every direction. */
function curl([x, y, z]: Vec3, depth: number): number {
    const size = 105;
    return depth * (abs(sin(x * size + 1.3 * sin(z * 60))) ** 0.7 * 0.5
        + abs(sin(y * size * 0.9 + x * 40)) ** 0.7 * 0.5
        + abs(sin(z * size + y * 50)) ** 0.7 * 0.4);
}

/** Hair hanging from the crown past the jaw: an outer sheet and an inner one. */
function addFall(mesh: PersonMesh, head: Head, fall: Fall, detailed: boolean, hat: boolean): void {
    const columns = detailed ? 72 : 30;
    const rows = detailed ? 26 : 11;
    const top = 0.165;
    const long = fall.tips < 0;

    const pointAt = (s: number, down: number, inner: number): GridPoint => {
        const fromBack = s * (PI - fall.front);
        const angle = PI + fromBack;
        const back = 1 - abs(s) ** 2.2; // 1 at the back, 0 at the front edges
        const tip = fall.tips - 0.012 * clump(s * fall.locks * 1.3) * (long ? 1.6 : 0.7) + 0.02 * abs(s) ** 3 * (long ? 1 : -0.6);
        const y = lerp(top, tip, down);
        // follows the head as far as the ears, then hangs
        const ring = 8 + (max(y, 0.125) - 0.115) / 0.021;
        const scalp = head.base(angle > PI ? angle - TAU : angle, clamp(ring, 5, 10.6));
        const under = smoothstep(0.12, 0, y);
        let radius = hypot(scalp[0], scalp[2]) + 0.012 + (hat ? -0.004 : 0.003)
            + fall.flare * smoothstep(0.14, 0.02, y) * (y < 0.02 ? smoothstep(-0.12, 0.02, y) * 0.4 + 0.6 : 1)
            + 0.0055 * (clump(s * fall.locks * 2) - 0.5) * smoothstep(0, 0.25, down)
            - 0.01 * under * back;
        if (fall.wave) {
            radius += fall.wave * sin(y * 78 + s * 6) * smoothstep(0.12, 0.03, y);
        }
        radius -= inner * 0.012;
        if (down > 0.97) {
            radius -= 0.005;
        }
        radius -= 0.016 * smoothstep(0.1, 0, down);

        let x = radius * sin(angle);
        let z = radius * cos(angle);
        const low = smoothstep(0, -0.1, y);
        if (low > 0) {
            // gathers behind the shoulders instead of going through them
            x *= 1 - 0.3 * low;
            z = lerp(z, min(z, -0.088 - 0.012 * back) - 0.004, smoothstep(-0.02, -0.075, y));
        }
        const onChest = smoothstep(0.01, -0.12, y) * 0.75;
        return {
            position: head.place([x, y, z]),
            uv: hairUV(fromBack, down),
            weights: weigh({ head: 1 - onChest, chest: onChest }),
        };
    };
    for (const inner of [0, 1]) {
        mesh.addGrid(
            Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: columns + 1 }, (_column, j) => pointAt(j / columns * 2 - 1, i / rows, inner))),
            { flip: !inner },
        );
    }
}

/** [height, depth, radius] along each tail, from where it's tied. */
const TAILS: Record<'pony' | 'bun', [number, number, number][]> = {
    pony: [[0.186, -0.088, 0.012], [0.2, -0.115, 0.017], [0.197, -0.147, 0.026], [0.165, -0.172, 0.031], [0.115, -0.178, 0.031], [0.06, -0.17, 0.026], [0.015, -0.157, 0.016], [-0.012, -0.148, 0.003]],
    bun: [[0.2, -0.07, 0.012], [0.212, -0.085, 0.028], [0.224, -0.1, 0.036], [0.235, -0.113, 0.034], [0.243, -0.123, 0.022], [0.246, -0.127, 0.002]],
};

function addTail(mesh: PersonMesh, head: Head, kind: 'pony' | 'bun', detailed: boolean, hat: boolean): void {
    const stops = TAILS[kind];
    const path = curves(stops.map((stop, i) => [i / (stops.length - 1), stop] as const));
    const columns = detailed ? 28 : 12;
    const rows = detailed ? 24 : 10;
    mesh.addGrid(Array.from({ length: rows + 1 }, (_, i) => {
        const along = i / rows;
        const [y, z, thick] = path(along);
        const [nextY, nextZ] = path(min(1, along + 0.04));
        const [lastY, lastZ] = path(max(0, along - 0.04));
        const up = cross([1, 0, 0], norm([0, nextY - lastY, nextZ - lastZ]));
        return Array.from({ length: columns }, (_column, j): GridPoint => {
            const angle = j / columns * TAU;
            const locks = clump(angle * 2.5 + (kind === 'bun' ? along * 5 : along));
            const radius = thick * (1 + 0.16 * (locks - 0.5)) * (hat ? 0.9 : 1);
            return {
                position: head.place([cos(angle) * radius, y + up[1] * sin(angle) * radius, z + up[2] * sin(angle) * radius]),
                uv: hairUV(angle - PI, along),
                weights: HEAD_WEIGHTS,
            };
        });
    }), { wrap: true });

    // the band it's tied with
    const [tieY, tieZ, tieRadius] = stops[0];
    mesh.addGrid([-1, 0, 1].map((k) => Array.from({ length: 14 }, (_, j): GridPoint => {
        const angle = j / 14 * TAU;
        const radius = tieRadius + 0.0055 - abs(k) * 0.003;
        return {
            position: head.place([cos(angle) * radius, tieY + sin(angle) * radius * 0.8 + k * 0.003, tieZ - 0.008 - k * 0.005]),
            uv: swatch('accent'),
            weights: HEAD_WEIGHTS,
        };
    })), { wrap: true, flip: true });
}
