// Shoes: an upper that closes in from the sole to the ankle, and a sole under it.
import { curve, lerp, smoothstep, TAU } from '../shared/math.ts';
import type { Vec3 } from '../shared/vectors.ts';
import { inArea, swatch } from './atlas.ts';
import type { Ring } from './body-cage.ts';
import type { Body } from './body.ts';
import { Cage, type Four } from './cage.ts';
import type { PersonMesh } from './person-mesh.ts';
import { SIDES, weigh } from './skeleton.ts';
import type { ShoeName } from './wardrobe.ts';

const { sin, cos, max, min } = Math;

/** The outline of a left foot, seen from above: [out from its middle, forward from the ankle], starting at the toes. */
const FOOT: [number, number][] = [
    [0.006, 0.186], [0.03, 0.178], [0.047, 0.145], [0.05, 0.1], [0.043, 0.04], [0.036, -0.012], [0.032, -0.045], [0.02, -0.068],
    [0, -0.075], [-0.02, -0.068], [-0.031, -0.045], [-0.034, -0.012], [-0.034, 0.04], [-0.043, 0.1], [-0.041, 0.148], [-0.02, 0.18],
];
const COLUMNS = FOOT.length;

/** The height of the opening and the thickness of the sole, in meters. */
const SHAPES: Record<ShoeName, { top: number; sole: number }> = {
    sneaker: { top: 0.09, sole: 0.024 },
    hightop: { top: 0.135, sole: 0.024 },
    boot: { top: 0.16, sole: 0.03 },
    loafer: { top: 0.07, sole: 0.014 },
};

/** Whether a shoe covers the ankle. */
export const isHigh = (kind: ShoeName): boolean => kind === 'boot' || kind === 'hightop';

/** Shoes sit a little back from the foot's outline. */
const SET_BACK = 0.008;

export function addShoes(mesh: PersonMesh, body: Body, kind: ShoeName, level: number): void {
    const { top, sole } = SHAPES[kind];
    const size = body.female ? 0.92 : 1.02;
    /** The height of the top of the foot, from the heel to the toes. */
    const instep = curve([[-0.08, top], [0.02, top], [0.05, kind === 'loafer' ? 0.068 : 0.082], [0.09, 0.064], [0.13, 0.053], [0.16, 0.046], [0.19, 0.036]]);
    /** The opening round the ankle. */
    const opening = FOOT.map((_, i): [number, number] => {
        const angle = i / COLUMNS * TAU;
        return [sin(angle) * 0.041, -0.012 + cos(angle) * (cos(angle) > 0 ? 0.05 : 0.046)];
    });

    for (const [name, side] of SIDES) {
        const middle = body.legX(0.085) * side;
        /** A point on the foot's outline, drawn in toward `inward` when `out` is less than 1. */
        const onOutline = ([x, z]: [number, number], out: number, height: number, inward: number): Vec3 => [
            middle + side * lerp(0, x * size, out),
            height,
            lerp(inward, z * size, out) - SET_BACK,
        ];
        const onOpening = (i: number, out: number, height: number): Vec3 => [
            middle + side * opening[i][0] * size * out,
            height,
            opening[i][1] * size * out - SET_BACK,
        ];

        const upper: Vec3[][] = [
            FOOT.map((point) => onOutline(point, 0.985, sole - 0.006, -0.012)),
            ...[[1, 0.35], [0.965, 0.72], [0.8, 1]].map(([out, up]) => FOOT.map((point) => {
                const covered = max(sole + 0.02, min(instep(point[1] * out), 0.075));
                return onOutline(point, out, lerp(sole, covered, up), -0.012);
            })),
            FOOT.map(([footX, footZ], i): Vec3 => {
                const x = lerp(footX, opening[i][0], 0.5);
                const z = lerp(footZ, opening[i][1], 0.5);
                return [middle + side * x * size, min(instep(z), top) - 0.002, z * size - SET_BACK];
            }),
        ];
        if (isHigh(kind)) {
            upper.push(FOOT.map((_, i) => onOpening(i, 1.06, lerp(0.078, top, 0.35))));
        }
        upper.push(
            FOOT.map((_, i) => onOpening(i, 1, instep(opening[i][1]))),
            FOOT.map((_, i) => onOpening(i, 0.86, instep(opening[i][1]) - 0.012)),
        );

        const soleRow = (out: number, height: number) => FOOT.map((point) => {
            const toeLift = point[1] > 0.15 ? 0.006 * (point[1] - 0.15) / 0.036 : 0;
            return onOutline(point, out, height + toeLift, 0.04);
        });
        const under = [
            soleRow(0.02, 0.001), soleRow(0.9, 0), soleRow(1, 0.001), soleRow(1.055, 0.006),
            soleRow(1.055, sole - 0.004), soleRow(1.045, sole + 0.002), soleRow(0.93, sole + 0.003),
        ];

        const weightsAt = ([, y, z]: Vec3) => {
            const toe = smoothstep(0.065, 0.105, z);
            const shin = smoothstep(0.075, 0.13, y);
            return weigh({ [`foot${name}`]: (1 - toe) * (1 - shin), [`toe${name}`]: toe, [`shin${name}`]: shin });
        };
        const cageOf = (rows: Vec3[][]): Cage => {
            const cage = new Cage();
            joinShoeRows(cage, rows.map((row) => row.map((point) => cage.addPoint(point, weightsAt(point)))), side);
            return cage;
        };
        mesh.addCage(cageOf(upper), level, { place: body.place, uv: ([u, v]) => inArea('shoe', u, v) });
        const soleColor = swatch(kind === 'boot' || kind === 'loafer' ? 'dark' : 'sole');
        mesh.addCage(cageOf(under), level, { place: body.place, uv: () => soleColor });
    }
}

/** Joins rows of points round the foot. The texture is centered on the heel. */
function joinShoeRows(cage: Cage, rows: Ring[], side: 1 | -1): void {
    const last = rows.length - 1;
    for (let r = 1; r < rows.length; r++) {
        const lower = rows[r - 1];
        const upper = rows[r];
        const v0 = 1 - (r - 1) / last;
        const v1 = 1 - r / last;
        for (let i = 0; i < COLUMNS; i++) {
            const next = (i + 1) % COLUMNS;
            const offset = i >= 8 ? -0.5 : 0.5;
            const u0 = i / COLUMNS + offset;
            const u1 = (i + 1) / COLUMNS + offset;
            const corners: Four<number> = side > 0
                ? [lower[i], lower[next], upper[next], upper[i]]
                : [lower[next], lower[i], upper[i], upper[next]];
            cage.addFace(corners, side > 0
                ? [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
                : [[u1, v0], [u0, v0], [u0, v1], [u1, v1]], 'shoe');
        }
    }
}
