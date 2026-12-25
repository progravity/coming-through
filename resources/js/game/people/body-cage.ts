// Cages for the torso, arms and legs. The arms grow out of ten-sided armholes and the legs out of the split lowest row of
// the torso. Skin and clothes are both built from these; clothes add room, and shapes of their own.
import { bump, clamp, lerp, smoothstep, TAU } from '../shared/math.ts';
import { add, mix, type Vec3 } from '../shared/vectors.ts';
import type { UV } from './atlas.ts';
import { armWeights, legWeights, LIMB_POINTS, TORSO_POINTS, torsoWeights, type Body, type SideSign, type Silhouette } from './body.ts';
import type { Cage, Four } from './cage.ts';
import { weigh, type Side } from './skeleton.ts';

const { cos, abs, min } = Math;

/** The numbers of the points round an opening or along a row. */
export type Ring = number[];

/** Room between cloth and body, by height or by distance along a limb. */
type Ease = (at: number) => number;

/** How far a neckline dips below the base of the neck, going from the front (0) round to the back (8). */
export interface Neckline {
    depth: readonly number[];
    /** Draws in the points next to the front one, to make a V. */
    pinch?: number;
}

export interface TorsoOptions {
    /** The heights of the rows from the hem up to the armholes. */
    heights: number[];
    ease?: Ease;
    silhouette?: Silhouette;
    /** Half the angle it hangs open at the front, in radians. */
    open?: number;
    neckline?: Neckline;
    shoulderEase?: number;
    collarEase?: number;
    /** Skin goes on up the neck. Clothes stop at the collar. */
    neck?: boolean;
}

/** Dips smaller than this are left out. */
const LEAST_DIP = 0.012;
const COLLAR_HEIGHT = 1.462;

/** The lowest row of the armholes, and the two rows between them and the shoulder. */
const ARMPIT = 1.225;
const CHEST_ROWS = [{ height: 1.31, drop: 0.1 }, { height: 1.38, drop: 0.062 }];
const ARMHOLES = [3, 4, 11, 12];

/** Adds a torso and returns its armholes, for the sleeves to grow from. */
export function addTorso(cage: Cage, body: Body, options: TorsoOptions): Record<Side, Ring> {
    const { heights, ease = () => 0, silhouette = () => null, open = 0, neckline, neck = false } = options;
    const shoulderEase = options.shoulderEase ?? ease(1.42);
    const collarEase = options.collarEase ?? shoulderEase;
    // worn open, the first and last points of a row are the two front edges
    const columns = open ? TORSO_POINTS + 1 : TORSO_POINTS;
    const last = TORSO_POINTS;

    const angleAt = (k: number, height: number): number => {
        if (!open) { return k / TORSO_POINTS * TAU; }
        const gap = open * lerp(1, 0.62, smoothstep(1.0, 1.42, height));
        return gap + k / TORSO_POINTS * (TAU - 2 * gap);
    };
    const put = (point: Vec3, height: number) => cage.addPoint(point, torsoWeights(height, point[0]));
    const dipAt = (k: number): number => neckline?.depth[k > 8 ? 16 - k : k] ?? 0;
    /** Point k of the torso. In a row that isn't level, `rowHeight` is where the row as a whole is. */
    const torsoAt = (k: number, height: number, rowHeight = height) => (
        body.torso(angleAt(k, rowHeight), height, ease(height), silhouette(height))
    );
    const shoulderAt = (k: number): Vec3 => {
        const point = body.shoulder(k === last ? 0 : k, shoulderEase);
        return open && (k === 0 || k === last) ? [(k ? -1 : 1) * open * 0.055, point[1], point[2]] : point;
    };
    const collarAt = (k: number) => body.neckBase(angleAt(k, 1.44), collarEase);

    /** The point at some height on the way up from the chest, over the collarbone, to the neck. */
    const onNeckline = (k: number, height: number): Vec3 => {
        const line = [...[1.26, 1.3, 1.34, 1.38].map((y) => torsoAt(k, y)), shoulderAt(k), collarAt(k)];
        let i = 0;
        while (i < 4 && height > line[i + 1][1]) {
            i++;
        }
        const point = mix(line[i], line[i + 1], clamp((height - line[i][1]) / (line[i + 1][1] - line[i][1])));
        if (neckline?.pinch && (k === 1 || k === 15)) {
            point[0] *= neckline.pinch;
        }
        return point;
    };

    const rows: { height: number; points: Ring }[] = [];
    const addRow = (height: number, pointAt: (k: number) => number) => {
        rows.push({ height, points: Array.from({ length: columns }, (_, k) => pointAt(k)) });
    };
    const addTorsoRow = (height: number, drop = 0) => addRow(height, (k) => {
        // the armpit row rises under the arms
        const y = abs(height - ARMPIT) < 0.02 ? height + 0.06 * bump(k % 8, 4, 0.8) : height;
        const lowered = COLLAR_HEIGHT - dipAt(k) - drop;
        if (drop && dipAt(k) > LEAST_DIP && lowered < y) {
            return put(onNeckline(k, lowered), lowered);
        }
        return put(torsoAt(k, y, height), y);
    });

    heights.forEach((height) => addTorsoRow(height));
    CHEST_ROWS.forEach(({ height, drop }) => addTorsoRow(height, drop));
    addRow(1.44, (k) => put(dipAt(k) > LEAST_DIP ? onNeckline(k, COLLAR_HEIGHT - dipAt(k) - 0.028) : shoulderAt(k), 1.44));
    addRow(1.47, (k) => put(dipAt(k) > LEAST_DIP ? onNeckline(k, COLLAR_HEIGHT - dipAt(k)) : add(collarAt(k), [0, 1, 0], -dipAt(k)), 1.47));
    if (neck) {
        for (const [height, center, size] of [[1.505, -0.011, 1.0], [1.55, -0.004, 0.97], [1.6, 0, 0.95]]) {
            const weights = weigh({ neck: 1, chest: height < 1.51 ? 0.35 : 0, head: height > 1.52 ? 0.5 : 0 });
            addRow(height, (k) => cage.addPoint(body.neckRing(k / TORSO_POINTS * TAU, height, body.neckRadius * size, center, 0.008), weights));
        }
    }

    const armpitRow = heights.length - 1;
    for (let r = 0; r + 1 < rows.length; r++) {
        for (let k = 0; k < TORSO_POINTS; k++) {
            if (r >= armpitRow && r < armpitRow + 3 && ARMHOLES.includes(k)) { continue; }
            const below = rows[r];
            const above = rows[r + 1];
            const next = open ? k + 1 : (k + 1) % TORSO_POINTS;
            // The texture is centered on the front, so its seam runs down the back.
            const offset = 0.5 + (k >= 8 ? -1 : 0);
            const uvAt = (column: number, height: number, point: number): UV => {
                const onCollar = neckline && height > 1.3 && height < 1.5;
                return [column / TORSO_POINTS + offset, onCollar ? min(height, cage.points[point][1]) : height];
            };
            const corners: Four<number> = [below.points[k], below.points[next], above.points[next], above.points[k]];
            cage.addFace(corners, [
                uvAt(k, below.height, corners[0]),
                uvAt(k + 1, below.height, corners[1]),
                uvAt(k + 1, above.height, corners[2]),
                uvAt(k, above.height, corners[3]),
            ], below.height > 1.46 ? 'neck' : 'torso');
        }
    }

    const at = (r: number, k: number) => rows[armpitRow + r].points[k];
    return {
        L: [at(0, 4), at(0, 3), at(1, 3), at(2, 3), at(3, 3), at(3, 4), at(3, 5), at(2, 5), at(1, 5), at(0, 5)],
        R: [at(0, 12), at(0, 13), at(1, 13), at(2, 13), at(3, 13), at(3, 12), at(3, 11), at(2, 11), at(1, 11), at(0, 11)],
    };
}

/** Joins two rings round a limb with faces. `from` and `to` are how far along each ring is, for the texture. */
export function joinRings(cage: Cage, first: Ring, second: Ring, side: SideSign, from: number, to: number, region: string): void {
    for (let i = 0; i < LIMB_POINTS; i++) {
        const next = (i + 1) % LIMB_POINTS;
        const u0 = i / LIMB_POINTS;
        const u1 = (i + 1) / LIMB_POINTS;
        if (side < 0) {
            cage.addFace([first[i], first[next], second[next], second[i]], [[u0, from], [u1, from], [u1, to], [u0, to]], region);
        } else {
            cage.addFace([second[i], second[next], first[next], first[i]], [[u0, to], [u1, to], [u1, from], [u0, from]], region);
        }
    }
}

const ringOf = (pointAt: (i: number) => number): Ring => Array.from({ length: LIMB_POINTS }, (_, i) => pointAt(i));

export interface ArmOptions {
    /** The armhole to grow from. Without one the arm starts at its first station. */
    from?: Ring;
    /** Where the rings go, in meters from the shoulder. */
    stations: number[];
    ease?: Ease;
    /** Radii to use instead of the arm's own. null leaves the arm's. */
    radius?(along: number): readonly [number, number] | null;
}

/** Adds an arm or a sleeve and returns its last ring. */
export function addArm(cage: Cage, body: Body, side: SideSign, { from, stations, ease = () => 0, radius = () => null }: ArmOptions): Ring {
    let previous = from;
    let along = 0;
    if (previous) {
        // the shoulder cap leans, so that the shoulder sits high and the armpit low
        const capEase = ease(0.03);
        const cap = ringOf((i) => {
            const t = 0.046 + 0.024 * cos(i / LIMB_POINTS * TAU);
            return cage.addPoint(body.armPoint(side, t, i, capEase, radius(t)), armWeights(side, t));
        });
        joinRings(cage, previous, cap, side, 0, 0.045, 'arm');
        previous = cap;
        along = 0.045;
    }
    for (const station of stations) {
        const ring = ringOf((i) => cage.addPoint(body.armPoint(side, station, i, ease(station), radius(station)), armWeights(side, station)));
        if (previous) {
            joinRings(cage, previous, ring, side, along, station, 'arm');
        }
        previous = ring;
        along = station;
    }
    return previous!;
}

export interface LegOptions {
    from?: Ring;
    /** The heights of the rings, from the top down. */
    heights: number[];
    ease?: Ease;
    radius?(height: number): readonly [number, number, number] | null;
    region?(height: number): string;
}

/** How close the legs may come to the middle, so that they never cross. */
const LEG_GAP = 0.003;

export function addLeg(cage: Cage, body: Body, side: SideSign, options: LegOptions): void {
    const { heights, ease = () => 0, radius = () => null, region = () => 'leg' } = options;
    let previous = options.from;
    let above = 0.86;
    for (const height of heights) {
        const ring = ringOf((i) => {
            const point = body.legPoint(side, height, i, ease(height), radius(height));
            if (side * point[0] < LEG_GAP) {
                point[0] = side * LEG_GAP;
            }
            return cage.addPoint(point, legWeights(side, height));
        });
        if (previous) {
            joinRings(cage, previous, ring, side, above, height, region(height));
        }
        previous = ring;
        above = height;
    }
}

/** Splits the lowest row of the torso into two rings for the legs, joined at a point `height` meters up. */
export function splitHips(cage: Cage, row: Ring, height: number): Record<Side, Ring> {
    const middle = cage.addPoint([0, height, -0.006], weigh({ hips: 2, thighL: 0.5, thighR: 0.5 }));
    return {
        L: [middle, ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => row[k])],
        R: [middle, ...[0, 15, 14, 13, 12, 11, 10, 9, 8].map((k) => row[k])],
    };
}

