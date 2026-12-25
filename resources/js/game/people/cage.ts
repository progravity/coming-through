// Shapes are drawn as a coarse mesh of four-sided faces, a cage, then smoothed (Catmull-Clark), the way a character
// artist works. Skin weights are smoothed along with the shape, so joints bend softly.
import type { Vec3 } from '../shared/vectors.ts';
import type { UV } from './atlas.ts';
import { BONES, type Weights } from './skeleton.ts';

/** A point's position and then its weight for every bone, in one list so that they can be smoothed together. */
type CagePoint = number[];
const POINT_LENGTH = 3 + BONES.length;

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
    points: CagePoint[] = [];
    readonly faces: CageFace[] = [];

    /** Adds a point and returns its number. */
    addPoint(position: Vec3, weights: Weights): number {
        this.points.push([...position, ...weights]);
        return this.points.length - 1;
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
    /** The faces on it: two, or one at the rim of an opening. */
    faces: number[];
    /** The number of the new point in its middle. */
    middle: number;
}

function average(points: CagePoint[]): CagePoint {
    const sum: CagePoint = new Array(POINT_LENGTH).fill(0);
    for (const point of points) {
        for (let i = 0; i < POINT_LENGTH; i++) {
            sum[i] += point[i] / points.length;
        }
    }
    return sum;
}

const halfway = (a: UV, b: UV): UV => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Splits every face in four and rounds the result off. */
export function subdivide(cage: Cage): Cage {
    const old = cage.points;
    const edges = new Map<number, Edge>();
    const facesAt: number[][] = old.map(() => []);
    const edgesAt: Edge[][] = old.map(() => []);

    // The new cage holds the old points, moved, then one point for each face, then one for each edge.
    const points: CagePoint[] = [...old];
    const facePoints = cage.faces.map((face) => points.push(average(face.corners.map((corner) => old[corner]))) - 1);
    cage.faces.forEach((face, f) => {
        face.corners.forEach((a, i) => {
            const b = face.corners[(i + 1) % 4];
            let edge = edges.get(edgeKey(a, b));
            if (!edge) {
                edge = { a, b, faces: [], middle: -1 };
                edges.set(edgeKey(a, b), edge);
                edgesAt[a].push(edge);
                edgesAt[b].push(edge);
            }
            edge.faces.push(f);
            facesAt[a].push(f);
        });
    });
    for (const edge of edges.values()) {
        const ends = [old[edge.a], old[edge.b]];
        const beside = edge.faces.length === 2 ? edge.faces.map((f) => points[facePoints[f]]) : [];
        edge.middle = points.push(average([...ends, ...beside])) - 1;
    }
    for (let i = 0; i < old.length; i++) {
        points[i] = smoothPoint(old, i, edgesAt[i], facesAt[i].map((f) => points[facePoints[f]]));
    }

    const smoother = new Cage();
    smoother.points = points;
    cage.faces.forEach(({ corners, uvs, region }, f) => {
        const middleUV = halfway(halfway(uvs[0], uvs[2]), halfway(uvs[1], uvs[3]));
        const edgeMiddle = (a: number, b: number) => edges.get(edgeKey(a, b))!.middle;
        for (let i = 0; i < 4; i++) {
            const next = (i + 1) % 4;
            const previous = (i + 3) % 4;
            smoother.addFace(
                [corners[i], edgeMiddle(corners[i], corners[next]), facePoints[f], edgeMiddle(corners[previous], corners[i])],
                [uvs[i], halfway(uvs[i], uvs[next]), middleUV, halfway(uvs[previous], uvs[i])],
                region,
            );
        }
    });
    return smoother;
}

/** Where an old point moves to. */
function smoothPoint(old: CagePoint[], i: number, edges: Edge[], facePoints: CagePoint[]): CagePoint {
    const point = old[i];
    if (!edges.length) { return point; }
    const rim = edges.filter((edge) => edge.faces.length < 2);
    if (rim.length) {
        // On the rim of an opening only its neighbors along the rim pull. Corners stay where they are.
        if (facePoints.length < 2 || rim.length !== 2) { return point; }
        const [before, after] = rim.map((edge) => old[edge.a === i ? edge.b : edge.a]);
        return point.map((value, k) => value * 0.75 + (before[k] + after[k]) * 0.125);
    }
    const count = edges.length;
    const faceAverage = average(facePoints);
    const edgeAverage = average(edges.map((edge) => average([old[edge.a], old[edge.b]])));
    return point.map((value, k) => (faceAverage[k] + 2 * edgeAverage[k] + (count - 3) * value) / count);
}
