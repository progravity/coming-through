// Shapes are drawn as a coarse mesh of four-sided faces, a cage, then smoothed (Catmull-Clark), the way a character
// artist works. Skin weights are smoothed along with the shape, so joints bend softly.
import type { Vec3 } from '../shared/vectors.ts';
import type { UV } from './atlas.ts';
import { BONES, type Weights } from './skeleton.ts';

/** A point is its position and then its weight for every bone, in one row of numbers so that they can be smoothed together. */
export const POINT_LENGTH = 3 + BONES.length;

export type Four<T> = [T, T, T, T];

export interface CageFace {
    /** The corners' places in the cage's points. */
    corners: Four<number>;
    /** Where each corner is on the garment. The garment turns these into places on the texture. */
    uvs: Four<UV>;
    /** Which part of the garment it belongs to. */
    region: string;
}

export class Cage {
    /** Every point, one after another, POINT_LENGTH numbers each. There may be room for more at the end. */
    points: Float64Array;
    pointCount = 0;
    readonly faces: CageFace[] = [];

    /** `room` is for this many points to begin with. */
    constructor(room = 256) {
        this.points = new Float64Array(room * POINT_LENGTH);
    }

    /** Adds a point and returns its number. */
    addPoint(position: Vec3, weights: Weights): number {
        const at = this.pointCount * POINT_LENGTH;
        if (at === this.points.length) {
            const more = new Float64Array(at * 2);
            more.set(this.points);
            this.points = more;
        }
        this.points.set(position, at);
        this.points.set(weights, at + 3);
        return this.pointCount++;
    }

    /** How high a point is. */
    heightOf(point: number): number {
        return this.points[point * POINT_LENGTH + 1];
    }

    addFace(corners: Four<number>, uvs: Four<UV>, region: string): void {
        this.faces.push({ corners, uvs, region });
    }
}

/** One number for an edge, whichever way round it's given. */
export const edgeKey = (a: number, b: number): number => (a < b ? a * 1e5 + b : b * 1e5 + a);

interface Edge {
    a: number;
    b: number;
    /** The points in the middle of the faces on it: two, or one at the rim of an opening. */
    beside: number[];
    /** The number of the new point in its middle. */
    middle: number;
}

const halfway = (a: UV, b: UV): UV => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Adds a share of one row of points to a row. */
function addShare(to: Float64Array, row: number, from: Float64Array, point: number, count: number): void {
    const at = point * POINT_LENGTH;
    for (let k = 0; k < POINT_LENGTH; k++) {
        to[row + k] += from[at + k] / count;
    }
}

/** Splits every face in four and rounds the result off. */
export function subdivide(cage: Cage): Cage {
    const { faces, pointCount: oldCount, points: old } = cage;
    const edges = new Map<number, Edge>();
    const edgesAt: Edge[][] = Array.from({ length: oldCount }, () => []);
    /** The points in the middle of the faces round each old point. */
    const middlesAt: number[][] = Array.from({ length: oldCount }, () => []);
    /** The four edges of each face, each from its corner to the next. */
    const edgesOf: Edge[] = [];

    // The new cage holds the old points, moved, then one point for each face, then one for each edge.
    faces.forEach(({ corners }, f) => {
        const middle = oldCount + f;
        for (let i = 0; i < 4; i++) {
            const a = corners[i];
            const b = corners[(i + 1) % 4];
            const key = edgeKey(a, b);
            let edge = edges.get(key);
            if (!edge) {
                edge = { a, b, beside: [], middle: oldCount + faces.length + edges.size };
                edges.set(key, edge);
                edgesAt[a].push(edge);
                edgesAt[b].push(edge);
            }
            edge.beside.push(middle);
            edgesOf.push(edge);
            middlesAt[a].push(middle);
        }
    });

    const count = oldCount + faces.length + edges.size;
    const smoother = new Cage(count);
    const { points } = smoother;
    smoother.pointCount = count;
    faces.forEach(({ corners }, f) => {
        const row = (oldCount + f) * POINT_LENGTH;
        for (const corner of corners) { addShare(points, row, old, corner, 4); }
    });
    for (const { a, b, beside, middle } of edges.values()) {
        const row = middle * POINT_LENGTH;
        const inside = beside.length === 2;
        const shares = inside ? 4 : 2;
        addShare(points, row, old, a, shares);
        addShare(points, row, old, b, shares);
        if (inside) {
            addShare(points, row, points, beside[0], shares);
            addShare(points, row, points, beside[1], shares);
        }
    }
    for (let i = 0; i < oldCount; i++) {
        smoothPoint(points, old, i, edgesAt[i], middlesAt[i]);
    }

    faces.forEach(({ corners, uvs, region }, f) => {
        const middleUV = halfway(halfway(uvs[0], uvs[2]), halfway(uvs[1], uvs[3]));
        for (let i = 0; i < 4; i++) {
            const next = (i + 1) % 4;
            const previous = (i + 3) % 4;
            smoother.addFace(
                [corners[i], edgesOf[f * 4 + i].middle, oldCount + f, edgesOf[f * 4 + previous].middle],
                [uvs[i], halfway(uvs[i], uvs[next]), middleUV, halfway(uvs[previous], uvs[i])],
                region,
            );
        }
    });
    return smoother;
}

const faceAverage = new Float64Array(POINT_LENGTH);
const edgeAverage = new Float64Array(POINT_LENGTH);

/** Works out where an old point moves to. */
function smoothPoint(points: Float64Array, old: Float64Array, i: number, edges: Edge[], middles: number[]): void {
    const row = i * POINT_LENGTH;
    const rim = edges.filter((edge) => edge.beside.length < 2);
    if (!edges.length || (rim.length && (middles.length < 2 || rim.length !== 2))) {
        // corners stay where they are
        for (let k = 0; k < POINT_LENGTH; k++) { points[row + k] = old[row + k]; }
        return;
    }
    if (rim.length) {
        // On the rim of an opening only its neighbors along the rim pull.
        const [before, after] = rim.map((edge) => (edge.a === i ? edge.b : edge.a) * POINT_LENGTH);
        for (let k = 0; k < POINT_LENGTH; k++) {
            points[row + k] = old[row + k] * 0.75 + (old[before + k] + old[after + k]) * 0.125;
        }
        return;
    }
    const count = edges.length;
    faceAverage.fill(0);
    for (const middle of middles) { addShare(faceAverage, 0, points, middle, middles.length); }
    edgeAverage.fill(0);
    for (const { a, b } of edges) {
        const first = a * POINT_LENGTH;
        const second = b * POINT_LENGTH;
        for (let k = 0; k < POINT_LENGTH; k++) {
            edgeAverage[k] += (old[first + k] / 2 + old[second + k] / 2) / count;
        }
    }
    for (let k = 0; k < POINT_LENGTH; k++) {
        points[row + k] = (faceAverage[k] + 2 * edgeAverage[k] + (count - 3) * old[row + k]) / count;
    }
}
