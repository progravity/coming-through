// A hand: a palm, a thumb that leaves its side, and four gently curled fingers.
import { lerp, smoothstep } from '../shared/math.ts';
import { add, cross, dot, norm, scale, type Vec3 } from '../shared/vectors.ts';
import type { UV } from './atlas.ts';
import { joinRings, type Ring } from './body-cage.ts';
import { LIMB_POINTS, type Body, type SideSign } from './body.ts';
import type { Cage, Four } from './cage.ts';
import { weigh, type Weights } from './skeleton.ts';

const { sin, cos, abs, max, min } = Math;

/** Hands are plain skin, so any small patch of texture will do. */
const PATCH: Four<UV> = [[0.5, 0.5], [0.51, 0.5], [0.51, 0.51], [0.5, 0.51]];

/** Along the thumb: meters from the wrist, toward the thumb's side and toward the palm, then its radius. */
const THUMB = [
    [0.047, 0.058, 0.013, 0.0155],
    [0.069, 0.07, 0.0185, 0.0138],
    [0.092, 0.077, 0.022, 0.0122],
    [0.106, 0.079, 0.0235, 0.0085],
] as const;

/** From the little finger to the first: how far toward the thumb it starts, its length and radius, and how much each joint curls. */
const FINGERS = [
    { across: -0.0345, length: 0.056, radius: 0.0089, curl: 0.3 },
    { across: -0.0118, length: 0.07, radius: 0.0101, curl: 0.22 },
    { across: 0.0114, length: 0.075, radius: 0.0105, curl: 0.17 },
    { across: 0.0345, length: 0.067, radius: 0.0101, curl: 0.13 },
];

/** The points of a palm row each finger starts from: neighbors on the palm side, and across from them on the back. */
const PALM_SIDE = [8, 9, 0, 1, 2];
const BACK_SIDE = [7, 6, 5, 4, 3];

/** Adds a hand to the end of an arm. */
export function addHand(cage: Cage, body: Body, side: SideSign, wrist: Ring): void {
    const name = side > 0 ? 'L' : 'R';
    const turn = body.twist(0.53);
    const along = body.armDir(side);
    const forward: Vec3 = [0, 0, 1];
    const towardPalm = add(scale(body.armIn(side), cos(turn)), forward, -sin(turn));
    const towardThumb = add(scale(forward, cos(turn)), body.armIn(side), sin(turn));
    const length = body.female ? 0.93 : 1.04;
    const thick = lerp(1, body.type.armSize, 0.35);
    const start = add(add(body.shoulderJoint(side), along, 0.525), forward, 0.014);

    /** A point on the hand: meters from the wrist, toward the thumb and toward the palm. */
    const at = (a: number, w: number, p: number): Vec3 => add(
        add(add(start, along, a * length), towardThumb, w * length * thick),
        towardPalm,
        p * length * thick,
    );
    const handWeights = weigh({ [`hand${name}`]: 1 });
    const fingerWeights = weigh({ [`fingers${name}`]: 1 });
    const knuckleWeights = weigh({ [`hand${name}`]: 1, [`fingers${name}`]: 1 });

    /** A row across the palm: five points on the palm side, five on the back. `arch` hollows the palm. */
    const palmRow = (a: number, halfWidth: number, deep: number, arch: number, offset: number): Ring => Array.from({ length: LIMB_POINTS }, (_, i) => {
        const palm = i < 3 || i > 7;
        const step = palm ? (i < 3 ? i : i - 10) : 5 - i;
        const w = step / 2; // -1 at the little finger to 1 at the thumb
        const lean = w < 0 ? 0.008 * -w * smoothstep(0.06, 0.1, a) : 0;
        const point = at(
            a + (palm ? 0 : -0.004) - abs(w) * 0.004 - lean,
            offset + w * halfWidth,
            palm ? deep - arch * (1 - w * w) * 0.5 + (w > 0.4 ? 0.004 : 0) : -deep * 0.82 - 0.006 * (1 - w * w),
        );
        return cage.addPoint(point, handWeights);
    });
    const rows = [
        palmRow(0.028, 0.034, 0.0165, 0.002, 0.001),
        palmRow(0.055, 0.045, 0.0185, 0.006, 0.003),
        palmRow(0.086, 0.0465, 0.0165, 0.005, 0.001),
    ];
    joinRings(cage, wrist, rows[0], side, 0.53, 0.55, 'hand');

    const addFace = ([a, b, c, d]: Four<number>) => {
        if (side < 0) {
            cage.addFace([a, b, c, d], PATCH, 'hand');
        } else {
            cage.addFace([d, c, b, a], [PATCH[3], PATCH[2], PATCH[1], PATCH[0]], 'hand');
        }
    };
    for (let r = 0; r < 2; r++) {
        for (let i = 0; i < LIMB_POINTS; i++) {
            if (r === 0 && i === 2) { continue; } // the thumb leaves from here
            const next = (i + 1) % LIMB_POINTS;
            addFace([rows[r][i], rows[r][next], rows[r + 1][next], rows[r + 1][i]]);
        }
    }

    /** Four-sided segments out from an opening, closed at the tip. */
    const addDigit = (opening: Four<number>, segments: Four<number>[]) => {
        let base = opening;
        for (const segment of segments) {
            for (let i = 0; i < 4; i++) {
                const next = (i + 1) % 4;
                addFace([base[i], base[next], segment[next], segment[i]]);
            }
            base = segment;
        }
        addFace(base);
    };
    /** The four corners of a segment, from the middle out along two directions. */
    const corners = (signs: number[][], corner: (x: number, y: number) => Vec3, weights: Weights) => (
        signs.map(([x, y]) => cage.addPoint(corner(x, y), weights)) as Four<number>
    );

    const thumb = THUMB.map(([a, w, p, radius], i) => {
        const [nextA, nextW, nextP] = THUMB[min(3, i + 1)];
        const [lastA, lastW, lastP] = THUMB[max(0, i - 1)];
        const axis = norm(add(at(nextA, nextW, nextP), at(lastA, lastW, lastP), -1));
        const pad = norm(add(towardPalm, towardThumb, -0.75));
        const up = norm(add(pad, axis, -dot(pad, axis)));
        const across = scale(norm(cross(up, axis)), side);
        const middle = at(a, w, p);
        const size = radius * length * thick;
        return corners([[-1, 1], [-1, -1], [1, -1], [1, 1]], (x, y) => add(add(middle, across, -x * size), up, y * size * 0.92), handWeights);
    });
    addDigit([rows[0][2], rows[0][3], rows[1][3], rows[1][2]], thumb);

    const lastRow = rows[2];
    FINGERS.forEach(({ across, length: fingerLength, radius, curl }, j) => {
        let angle = 0.05;
        let place: Vec3 = [0.093 - (j === 0 ? 0.007 : 0), across, 0.001];
        const segments = [
            { step: 0.012, size: 1.06, bend: 0 },
            { step: fingerLength * 0.42, size: 1, bend: 1 },
            { step: fingerLength * 0.3, size: 0.93, bend: 1.25 },
            { step: fingerLength * 0.2, size: 0.8, bend: 0.8 },
        ].map(({ step, size, bend }, i) => {
            angle += curl * bend;
            place = [place[0] + cos(angle) * step, place[1] + (j - 1.5) * 0.0016, place[2] + sin(angle) * step];
            const up = add(scale(towardPalm, cos(angle)), along, -sin(angle));
            const half = radius * size * length * thick;
            const middle = at(...place);
            return corners(
                [[-1, 1], [1, 1], [1, -1], [-1, -1]],
                (x, y) => add(add(middle, towardThumb, x * half * 1.02), up, y * half),
                i ? fingerWeights : knuckleWeights,
            );
        });
        const opening: Four<number> = [lastRow[PALM_SIDE[j]], lastRow[PALM_SIDE[j + 1]], lastRow[BACK_SIDE[j + 1]], lastRow[BACK_SIDE[j]]];
        addDigit(opening, segments);
    });
}
