// Finds objects in the park that touch, from the triangles they are drawn with.
import { Matrix4, Object3D } from 'three';
import { CARTS, RIDES } from '../../../resources/js/game/places/catalog.ts';
import { CART_SPOTS, CARTS_OUT, FAR_RIDES, NEAR_RIDES, type RideSpot } from '../../../resources/js/game/places/park/layout.ts';
import { facingPath, FAR_STRETCH, STRETCH } from '../../../resources/js/game/places/park/stretch.ts';
import { ShapeKit } from '../../../resources/js/game/places/shape-kit.ts';
import { tileNumber } from '../../../resources/js/game/places/tiles/tiles.ts';
import { rng } from '../../../resources/js/game/shared/seeded-random.ts';
import { makePark } from './park.ts';

/** An object where it stands. */
export interface Thing {
    /** Its name, side and place along the path, such as "Pine, left 28.6 m, 97 m along". */
    label: string;
    name: string;
    /** Three corners of three numbers for each triangle. */
    triangles: Float64Array;
    /** Which of them are leaves or flowers. */
    foliage: Uint8Array;
    /** The path repeats this thing after this many meters. */
    repeat: number;
    box: Box;
}

interface Box {
    min: number[];
    max: number[];
}

/** Times to look at whatever moves: often enough that nothing gets far between them. */
const MOMENTS = Array.from({ length: 24 }, (_, i) => i * 1.03);

const FOLIAGE = [tileNumber('leaf'), tileNumber('bloom')];

function makeThing(name: string, x: number, z: number, repeat: number, pieces: { kit: ShapeKit; at: Matrix4 }[]): Thing {
    const triangles: number[] = [];
    const foliage: number[] = [];
    const box: Box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const { kit, at } of pieces) {
        const geometry = kit.toGeometry().applyMatrix4(at);
        const { position, layer } = geometry.attributes;
        const corners = geometry.index!.array;
        for (let i = 0; i < corners.length; i++) {
            const corner = [position.getX(corners[i]), position.getY(corners[i]), position.getZ(corners[i])];
            corner.forEach((value, axis) => {
                triangles.push(value);
                box.min[axis] = Math.min(box.min[axis], value);
                box.max[axis] = Math.max(box.max[axis], value);
            });
            if (i % 3 === 0) { foliage.push(FOLIAGE.includes(Math.floor(layer.getX(corners[i]) + 0.1)) ? 1 : 0); }
        }
    }
    const label = `${name}, ${x > 0 ? 'right' : 'left'} ${Math.abs(x).toFixed(1)} m, ${(-z).toFixed(1)} m along`;
    return { label, name, triangles: Float64Array.from(triangles), foliage: Uint8Array.from(foliage), repeat, box };
}

const standing = (x: number, y: number, z: number, turn: number): Matrix4 => new Matrix4().makeRotationY(turn).setPosition(x, y, z);

function rideThing({ side, along, out, ride: name, turn = 0, up = 0 }: RideSpot, repeat: number): Thing {
    const ride = RIDES[name];
    const at = standing(side * out, up, -along, turn);
    const kit = new ShapeKit();
    ride.build(kit, rng(3));
    const pieces = [{ kit, at }];
    for (const part of 'moving' in ride ? ride.moving ?? [] : []) {
        const partKit = new ShapeKit(true);
        part.build(partKit);
        for (const time of MOMENTS) {
            for (let i = 0; i < part.copies; i++) {
                const copy = new Object3D();
                part.place(i, time, copy);
                copy.updateMatrix();
                pieces.push({ kit: partKit, at: at.clone().multiply(copy.matrix) });
            }
        }
    }
    return makeThing(ride.name, side * out, -along, repeat, pieces);
}

/** Everything that stands in the park. Paving is part of the ground, so it isn't here. */
export async function everythingInThePark(): Promise<Thing[]> {
    const things: Thing[] = [];
    await makePark().build(() => {}, { onPlaced: ({ name, shape, x, z, turn }) => {
        if (name !== 'paving') {
            things.push(makeThing(name, x, z, STRETCH, [{ kit: shape, at: standing(x, 0, z, turn) }]));
        }
    } });
    for (const { side, along, cart: name } of CART_SPOTS) {
        const { spinner } = CARTS[name];
        if (!spinner) { continue; }
        const kit = new ShapeKit();
        spinner.build(kit);
        const cart = things.find((thing) => thing.name === CARTS[name].name)!;
        const x = side * (CARTS_OUT - spinner.z);
        const turned = MOMENTS.map((time) => {
            const turn = new Matrix4().makeRotationZ(-time * spinner.speed);
            return { kit, at: standing(x, spinner.y, -along, facingPath(side)).multiply(turn) };
        });
        const spinning = makeThing(cart.name, x, -along, STRETCH, turned);
        things.push({ ...spinning, label: `${cart.label} (what spins on it)`, name: `${cart.name} spinner` });
    }
    things.push(
        ...NEAR_RIDES.map((spot) => rideThing(spot, STRETCH)),
        ...FAR_RIDES.map((spot) => rideThing(spot, FAR_STRETCH)),
    );
    return things;
}

export interface Touch {
    a: Thing;
    b: Thing;
    /** Only the leaves or flowers of both touch. */
    foliage: boolean;
}

/** Every pair of things that touch, wherever the park has repeated to. */
export function findTouching(things: Thing[]): Touch[] {
    const touches: Touch[] = [];
    things.forEach((a, i) => {
        // a thing can also touch the next one of itself
        for (const b of things.slice(i)) {
            for (const move of repeatsBetween(a, b)) {
                if (a === b && move === 0) { continue; }
                const kind = howTheyTouch(a, b, move);
                if (kind) { touches.push({ a, b, foliage: kind === 'foliage' }); }
            }
        }
    });
    return touches;
}

/** How far to move b along z to bring each repeat of it within reach of a. */
function repeatsBetween(a: Thing, b: Thing): number[] {
    const step = Math.min(a.repeat, b.repeat);
    const moves: number[] = [];
    for (let move = -2 * FAR_STRETCH; move <= 2 * FAR_STRETCH; move += step) {
        const apart = [0, 1, 2].some((axis) => {
            const along = axis === 2 ? move : 0;
            return a.box.min[axis] > b.box.max[axis] + along || a.box.max[axis] < b.box.min[axis] + along;
        });
        if (!apart) { moves.push(move); }
    }
    return moves;
}

/** Triangles near each other are looked up by which cube of this many meters they are in. */
const CUBE = 0.4;

function howTheyTouch(a: Thing, b: Thing, move: number): 'solid' | 'foliage' | null {
    const low = [0, 1, 2].map((axis) => Math.max(a.box.min[axis], b.box.min[axis] + (axis === 2 ? move : 0)));
    const high = [0, 1, 2].map((axis) => Math.min(a.box.max[axis], b.box.max[axis] + (axis === 2 ? move : 0)));
    const cubes = new Map<string, Corners[]>();
    for (const triangle of trianglesInside(a, 0, low, high)) {
        for (const key of cubesOf(triangle, low, high)) {
            const list = cubes.get(key);
            if (list) {
                list.push(triangle);
            } else {
                cubes.set(key, [triangle]);
            }
        }
    }
    let leavesTouch = false;
    for (const triangle of trianglesInside(b, move, low, high)) {
        for (const key of cubesOf(triangle, low, high)) {
            for (const other of cubes.get(key) ?? []) {
                const leaves = other.foliage && triangle.foliage;
                if (leaves && leavesTouch) { continue; }
                if (!trianglesCross(other.points, triangle.points)) { continue; }
                if (!leaves) { return 'solid'; }
                leavesTouch = true;
            }
        }
    }
    if (leavesTouch) { return 'foliage'; }
    return isInside(a, b, move) || isInside(b, a, -move) ? 'solid' : null;
}

/** Whether `inner` is shut inside `outer` without touching it, such as a bush in a building. Buildings have no floor. */
function isInside(outer: Thing, inner: Thing, move: number): boolean {
    const [x, y, z] = [inner.triangles[0], inner.triangles[1], inner.triangles[2] + move];
    const far = 1000;
    return [[far, 0, 0], [-far, 0, 0], [0, far, 0], [0, 0, far], [0, 0, -far]].every(([dx, dy, dz]) => {
        const line = [x, y, z, x + dx, y + dy, z + dz];
        for (let i = 0; i < outer.triangles.length; i += 9) {
            if (edgeCrosses(line, 0, 3, outer.triangles.subarray(i, i + 9))) { return true; }
        }
        return false;
    });
}

interface Corners {
    points: number[];
    foliage: boolean;
}

function trianglesInside({ triangles, foliage }: Thing, move: number, low: number[], high: number[]): Corners[] {
    const inside: Corners[] = [];
    for (let i = 0; i < triangles.length; i += 9) {
        const points = Array.from(triangles.subarray(i, i + 9));
        points[2] += move;
        points[5] += move;
        points[8] += move;
        const outside = [0, 1, 2].some((axis) => Math.min(points[axis], points[axis + 3], points[axis + 6]) > high[axis]
            || Math.max(points[axis], points[axis + 3], points[axis + 6]) < low[axis]);
        if (!outside) { inside.push({ points, foliage: foliage[i / 9] === 1 }); }
    }
    return inside;
}

function cubesOf({ points }: Corners, low: number[], high: number[]): string[] {
    const from = [0, 1, 2].map((axis) => Math.floor(Math.max(low[axis], Math.min(points[axis], points[axis + 3], points[axis + 6])) / CUBE));
    const to = [0, 1, 2].map((axis) => Math.floor(Math.min(high[axis], Math.max(points[axis], points[axis + 3], points[axis + 6])) / CUBE));
    const keys: string[] = [];
    for (let x = from[0]; x <= to[0]; x++) {
        for (let y = from[1]; y <= to[1]; y++) {
            for (let z = from[2]; z <= to[2]; z++) { keys.push(`${x} ${y} ${z}`); }
        }
    }
    return keys;
}

/** Two triangles cross where an edge of one goes through the other. */
function trianglesCross(a: number[], b: number[]): boolean {
    for (let i = 0; i < 3; i++) {
        const next = (i + 1) % 3;
        if (edgeCrosses(a, i * 3, next * 3, b) || edgeCrosses(b, i * 3, next * 3, a)) { return true; }
    }
    return false;
}

/** Whether the edge between two corners of a goes through triangle t. */
function edgeCrosses(a: ArrayLike<number>, from: number, to: number, t: ArrayLike<number>): boolean {
    const [dx, dy, dz] = [a[to] - a[from], a[to + 1] - a[from + 1], a[to + 2] - a[from + 2]];
    const [ex, ey, ez] = [t[3] - t[0], t[4] - t[1], t[5] - t[2]];
    const [fx, fy, fz] = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
    const [px, py, pz] = [dy * fz - dz * fy, dz * fx - dx * fz, dx * fy - dy * fx];
    const determinant = ex * px + ey * py + ez * pz;
    if (Math.abs(determinant) < 1e-12) { return false; }
    const [sx, sy, sz] = [a[from] - t[0], a[from + 1] - t[1], a[from + 2] - t[2]];
    const u = (sx * px + sy * py + sz * pz) / determinant;
    if (u < 0 || u > 1) { return false; }
    const [qx, qy, qz] = [sy * ez - sz * ey, sz * ex - sx * ez, sx * ey - sy * ex];
    const v = (dx * qx + dy * qy + dz * qz) / determinant;
    if (v < 0 || u + v > 1) { return false; }
    const along = (fx * qx + fy * qy + fz * qz) / determinant;
    return along >= 0 && along <= 1;
}

/** Whether two railings meet at a post: where they overlap is no bigger than one. */
export function sharePost({ a, b }: Touch): boolean {
    if (a.name !== 'Railing' || b.name !== 'Railing') { return false; }
    const widest = 0.3;
    const across = Math.min(a.box.max[0], b.box.max[0]) - Math.max(a.box.min[0], b.box.min[0]);
    const overlaps = [-STRETCH, 0, STRETCH].map((move) => Math.min(a.box.max[2], b.box.max[2] + move) - Math.max(a.box.min[2], b.box.min[2] + move));
    return across < widest && Math.max(...overlaps) < widest;
}

/** The same thing somewhere else along the path. */
export function movedAlong(thing: Thing, meters: number): Thing {
    const triangles = thing.triangles.map((value, i) => (i % 3 === 2 ? value - meters : value));
    const { min: [left, bottom, back], max: [right, top, front] } = thing.box;
    return { ...thing, triangles, box: { min: [left, bottom, back - meters], max: [right, top, front - meters] } };
}
