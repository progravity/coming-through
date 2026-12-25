// Shapes that several things worn are made of.
import { signedPower, TAU } from '../shared/math.ts';
import { add, cross, norm, type Vec3 } from '../shared/vectors.ts';
import { swatch, type Swatch, type UV } from './atlas.ts';
import type { GridPoint, PersonMesh } from './person-mesh.ts';
import type { Weights } from './skeleton.ts';

const { sin, cos, abs, max, min, PI } = Math;

export interface TubeOptions {
    radius: number;
    color: Swatch;
    weights: Weights;
    /** How many sides it has. */
    sides: number;
    /** From the points given to places on the person. */
    place(point: Vec3): Vec3;
}

/** A thin tube along some points: a drawstring, or the frame of a pair of glasses. */
export function addTube(mesh: PersonMesh, points: Vec3[], { radius, color, weights, sides, place }: TubeOptions): void {
    const last = points.length - 1;
    mesh.addGrid(points.map((point, i) => {
        const along = norm(add(points[min(i + 1, last)], points[max(0, i - 1)], -1));
        const across = norm(cross(along, abs(along[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]));
        const over = cross(along, across);
        return Array.from({ length: sides }, (_, j): GridPoint => {
            const angle = j / sides * TAU;
            return {
                position: place(add(add(point, across, cos(angle) * radius), over, sin(angle) * radius)),
                uv: swatch(color),
                weights,
            };
        });
    }), { wrap: true, flip: true });
}

export interface SoftBoxOptions {
    center: Vec3;
    /** Half its width, height and depth. */
    size: Vec3;
    /** 2 is an egg, and higher is squarer. */
    square: number;
    uv(across: number, down: number): UV;
    weights: Weights;
    /** Turned about the vertical, in radians. */
    turn?: number;
    detailed: boolean;
}

/** A box with everything rounded off, like a full bag. */
export function addSoftBox(mesh: PersonMesh, { center, size, square, uv, weights, turn = 0, detailed }: SoftBoxOptions): void {
    const columns = detailed ? 40 : 18;
    const rows = detailed ? 20 : 10;
    const power = 2 / square;
    mesh.addGrid(Array.from({ length: rows + 1 }, (_, i) => {
        const up = (i / rows - 0.5) * PI;
        return Array.from({ length: columns + 1 }, (_column, j): GridPoint => {
            const around = j / columns * TAU - PI;
            const x = signedPower(cos(up), power) * signedPower(sin(around), power) * size[0];
            const y = signedPower(sin(up), power) * size[1];
            const z = signedPower(cos(up), power) * signedPower(cos(around), power) * size[2];
            return {
                position: [center[0] + x * cos(turn) + z * sin(turn), center[1] + y, center[2] - x * sin(turn) + z * cos(turn)],
                uv: uv(j / columns, 1 - i / rows),
                weights,
            };
        });
    }));
}
