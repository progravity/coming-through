// Making a simpler version of a shape by merging points where that changes it least, using the well-known quadric error
// method: every point carries the planes it should stay on, and each merge costs the distance it moves off them.
import type { BufferGeometry } from 'three';
import { cross, dot, norm, type Vec3 } from '../shared/vectors.ts';

const { hypot, max, min, round } = Math;

type Three<T> = [T, T, T];
type Indices = Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;

/** Moving the head's surface costs this much more, because faces are what people look at. */
const HEAD_COST = 2.2;
const HEAD_HEIGHT = 1.4;

/** How firmly open edges, and seams in the texture, are held in place. */
const OPEN_EDGE_COST = 4;
const SEAM_COST = 1.2;

/** A small cost for distance, so that flat areas merge evenly. */
const DISTANCE_COST = 1.5e-7;

/** How far a point may move across the texture in a merge, squared. */
const MAX_TEXTURE_MOVE = 1e-4;

/** Points this many to the meter or closer are the same place. */
const PLACES_PER_METER = 2e4;

/** How many numbers a quadric has: the upper half of a symmetric 4 by 4 matrix. */
const QUADRIC = 10;

interface Edge {
    a: number;
    b: number;
    /** The vertices at its ends, to notice when the triangles on its two sides use different ones. */
    vertices: [number, number];
    normal: number[];
    triangles: number;
    seam: boolean;
}

/** Moving one place onto another. It's out of date once either has changed since. */
interface Merge {
    cost: number;
    from: number;
    to: number;
    fromVersion: number;
    toVersion: number;
}

/** The cheapest merge first. */
class MergeQueue {
    private readonly heap: Merge[] = [];

    get isEmpty(): boolean {
        return this.heap.length === 0;
    }

    push(merge: Merge): void {
        const { heap } = this;
        let i = heap.length;
        heap.push(merge);
        while (i) {
            const parent = (i - 1) >> 1;
            if (heap[parent].cost <= merge.cost) { break; }
            heap[i] = heap[parent];
            i = parent;
        }
        heap[i] = merge;
    }

    pop(): Merge {
        const { heap } = this;
        const first = heap[0];
        const last = heap.pop()!;
        if (heap.length) {
            let i = 0;
            for (;;) {
                let child = i * 2 + 1;
                if (child >= heap.length) { break; }
                if (child + 1 < heap.length && heap[child + 1].cost < heap[child].cost) {
                    child++;
                }
                if (heap[child].cost >= last.cost) { break; }
                heap[i] = heap[child];
                i = child;
            }
            heap[i] = last;
        }
        return first;
    }
}

/**
 * Vertices that share a place, such as the two sides of a texture seam, are merged together. "Places" are what's merged;
 * "vertices" are the geometry's own, which are only ever picked from, never changed or added.
 */
class Simplifier {
    private readonly uv: ArrayLike<number>;
    /** The place of each vertex. */
    private readonly placeOf: Int32Array;
    /** Three numbers for each place. */
    private readonly places: number[] = [];
    /** Three vertices for each triangle. */
    private readonly corners: number[] = [];
    private readonly dropped: Uint8Array;
    private readonly trianglesAt: number[][];
    private readonly quadrics: Float64Array;
    private readonly versions: Int32Array;
    private readonly merged: Uint8Array;
    private readonly queue = new MergeQueue();
    private readonly makeIndices: (length: number) => Indices;
    private left: number;

    constructor(geometry: BufferGeometry, seen: Uint8Array | null) {
        const positions = geometry.attributes.position.array;
        const vertexCount = positions.length / 3;
        this.uv = geometry.attributes.uv.array;
        this.makeIndices = (length) => (vertexCount > 65535 ? new Uint32Array(length) : new Uint16Array(length));
        this.placeOf = this.findPlaces(positions, vertexCount);
        this.takeTriangles(geometry.index!.array, seen);

        const count = this.places.length / 3;
        this.left = this.corners.length / 3;
        this.dropped = new Uint8Array(this.left);
        this.trianglesAt = Array.from({ length: count }, () => []);
        this.quadrics = new Float64Array(count * QUADRIC);
        this.versions = new Int32Array(count);
        this.merged = new Uint8Array(count);
        for (const { a, b } of this.measure()) {
            this.offer(a, b);
        }
    }

    /** Merges until this many triangles are left, or nothing more can be merged. */
    reduceTo(target: number): Indices {
        while (this.left > target && !this.queue.isEmpty) {
            const { from, to, fromVersion, toVersion } = this.queue.pop();
            const outOfDate = this.merged[from] || this.merged[to] || fromVersion !== this.versions[from] || toVersion !== this.versions[to];
            if (!outOfDate && !this.merge(from, to)) {
                this.merge(to, from);
            }
        }
        const indices = this.makeIndices(this.left * 3);
        let at = 0;
        for (let t = 0; t < this.dropped.length; t++) {
            if (this.dropped[t]) { continue; }
            for (let k = 0; k < 3; k++) {
                indices[at++] = this.corners[t * 3 + k];
            }
        }
        return indices;
    }

    private findPlaces(positions: ArrayLike<number>, vertexCount: number): Int32Array {
        const placeOf = new Int32Array(vertexCount);
        const known = new Map<string, number>();
        for (let i = 0; i < vertexCount; i++) {
            const x = positions[i * 3];
            const y = positions[i * 3 + 1];
            const z = positions[i * 3 + 2];
            const key = `${round(x * PLACES_PER_METER)},${round(y * PLACES_PER_METER)},${round(z * PLACES_PER_METER)}`;
            let place = known.get(key);
            if (place === undefined) {
                place = this.places.length / 3;
                known.set(key, place);
                this.places.push(x, y, z);
            }
            placeOf[i] = place;
        }
        return placeOf;
    }

    /** Takes the triangles that can be seen and any that touch them, leaving out those with no area. */
    private takeTriangles(indices: ArrayLike<number>, seen: Uint8Array | null): void {
        const { placeOf } = this;
        const nearSeen = new Uint8Array(this.places.length / 3);
        if (seen) {
            for (let i = 0; i < indices.length; i++) {
                if (seen[(i - i % 3) / 3]) {
                    nearSeen[placeOf[indices[i]]] = 1;
                }
            }
        }
        for (let i = 0; i < indices.length; i += 3) {
            const corners = [indices[i], indices[i + 1], indices[i + 2]];
            const [a, b, c] = corners.map((vertex) => placeOf[vertex]);
            const wanted = !seen || nearSeen[a] || nearSeen[b] || nearSeen[c];
            if (wanted && a !== b && b !== c && a !== c) {
                this.corners.push(...corners);
            }
        }
    }

    /** Works out the quadric of every place, and returns the edges between them. */
    private measure(): Iterable<Edge> {
        const { corners, places, placeOf } = this;
        const edges = new Map<number, Edge>();
        for (let t = 0; t < this.left; t++) {
            const vertices: Three<number> = [corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]];
            const at = vertices.map((vertex) => placeOf[vertex]) as Three<number>;
            const across = this.normalOf(at);
            const length = hypot(...across) || 1e-12;
            const first = at[0] * 3;
            const offset = -(across[0] * places[first] + across[1] * places[first + 1] + across[2] * places[first + 2]) / length;
            const normal: Vec3 = [across[0] / length, across[1] / length, across[2] / length];
            const cost = length * (places[first + 1] > HEAD_HEIGHT ? HEAD_COST : 1);
            for (const place of at) {
                this.addPlane(place, normal, offset, cost);
                this.trianglesAt[place].push(t);
            }
            for (let k = 0; k < 3; k++) {
                const next = (k + 1) % 3;
                noteEdge(edges, at[k], at[next], vertices[k], vertices[next], normal);
            }
        }
        for (const edge of edges.values()) {
            if (edge.triangles === 1 || edge.seam) {
                this.holdEdge(edge);
            }
        }
        return edges.values();
    }

    /** Adds a wall along an edge, standing straight up from the surface, so that it stays where it is. */
    private holdEdge({ a, b, normal, triangles }: Edge): void {
        const { places } = this;
        const along: Vec3 = [places[b * 3] - places[a * 3], places[b * 3 + 1] - places[a * 3 + 1], places[b * 3 + 2] - places[a * 3 + 2]];
        const wall = norm(cross(along, normal as Vec3));
        const cost = dot(along, along) * (triangles === 1 ? OPEN_EDGE_COST : SEAM_COST);
        const offset = -(wall[0] * places[a * 3] + wall[1] * places[a * 3 + 1] + wall[2] * places[a * 3 + 2]);
        this.addPlane(a, wall, offset, cost);
        this.addPlane(b, wall, offset, cost);
    }

    private addPlane(place: number, [a, b, c]: Vec3, d: number, cost: number): void {
        const { quadrics } = this;
        const q = place * QUADRIC;
        quadrics[q] += cost * a * a;
        quadrics[q + 1] += cost * a * b;
        quadrics[q + 2] += cost * a * c;
        quadrics[q + 3] += cost * a * d;
        quadrics[q + 4] += cost * b * b;
        quadrics[q + 5] += cost * b * c;
        quadrics[q + 6] += cost * b * d;
        quadrics[q + 7] += cost * c * c;
        quadrics[q + 8] += cost * c * d;
        quadrics[q + 9] += cost * d * d;
    }

    /** At right angles to a triangle of three places, and twice its area long. */
    private normalOf([a, b, c]: Three<number>): Vec3 {
        const { places } = this;
        const ux = places[b * 3] - places[a * 3];
        const uy = places[b * 3 + 1] - places[a * 3 + 1];
        const uz = places[b * 3 + 2] - places[a * 3 + 2];
        const vx = places[c * 3] - places[a * 3];
        const vy = places[c * 3 + 1] - places[a * 3 + 1];
        const vz = places[c * 3 + 2] - places[a * 3 + 2];
        return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    }

    /** How far off its surfaces the shape goes if one place moves onto another. */
    private costOf(from: number, to: number): number {
        const { places, quadrics } = this;
        const x = places[to * 3];
        const y = places[to * 3 + 1];
        const z = places[to * 3 + 2];
        const p = from * QUADRIC;
        const q = to * QUADRIC;
        const sum = (i: number) => quadrics[p + i] + quadrics[q + i];
        const distance = (places[from * 3] - x) ** 2 + (places[from * 3 + 1] - y) ** 2 + (places[from * 3 + 2] - z) ** 2;
        return x * x * sum(0) + 2 * x * y * sum(1) + 2 * x * z * sum(2) + 2 * x * sum(3)
            + y * y * sum(4) + 2 * y * z * sum(5) + 2 * y * sum(6)
            + z * z * sum(7) + 2 * z * sum(8)
            + sum(9)
            + distance * DISTANCE_COST;
    }

    /** Queues merging two places, whichever way round costs less. */
    private offer(a: number, b: number): void {
        const aOntoB = this.costOf(a, b);
        const bOntoA = this.costOf(b, a);
        const [cost, from, to] = aOntoB <= bOntoA ? [aOntoB, a, b] : [bOntoA, b, a];
        this.queue.push({ cost, from, to, fromVersion: this.versions[from], toVersion: this.versions[to] });
    }

    /** Moves one place onto another. Returns false, changing nothing, if that would tear the texture or fold the surface. */
    private merge(from: number, to: number): boolean {
        const replacements = this.replacementsFor(from, to);
        if (!replacements) { return false; }
        const { corners, dropped, placeOf, quadrics, trianglesAt } = this;
        for (const t of trianglesAt[from]) {
            if (dropped[t]) { continue; }
            if (this.touches(t, to)) {
                dropped[t] = 1;
                this.left--;
                continue;
            }
            for (let i = t * 3; i < t * 3 + 3; i++) {
                if (placeOf[corners[i]] === from) {
                    corners[i] = replacements.get(corners[i])!;
                }
            }
            trianglesAt[to].push(t);
        }
        this.merged[from] = 1;
        trianglesAt[from] = [];
        for (let i = 0; i < QUADRIC; i++) {
            quadrics[to * QUADRIC + i] += quadrics[from * QUADRIC + i];
        }
        this.versions[to]++;
        trianglesAt[to] = trianglesAt[to].filter((t) => !dropped[t]);
        this.offerNeighbors(to);
        return true;
    }

    private offerNeighbors(place: number): void {
        const neighbors = new Set<number>();
        for (const t of this.trianglesAt[place]) {
            for (let i = t * 3; i < t * 3 + 3; i++) {
                neighbors.add(this.placeOf[this.corners[i]]);
            }
        }
        neighbors.delete(place);
        for (const neighbor of neighbors) {
            this.offer(place, neighbor);
        }
    }

    private touches(t: number, place: number): boolean {
        const { corners, placeOf } = this;
        return placeOf[corners[t * 3]] === place || placeOf[corners[t * 3 + 1]] === place || placeOf[corners[t * 3 + 2]] === place;
    }

    /** Which vertex at `to` takes over from each vertex at `from`. null if they can't be merged. */
    private replacementsFor(from: number, to: number): Map<number, number> | null {
        const { corners, dropped, placeOf } = this;
        const replacements = new Map<number, number>();
        const moving: number[] = [];
        for (const t of this.trianglesAt[from]) {
            if (dropped[t]) { continue; }
            let old = -1;
            let replacement = -1;
            for (let i = t * 3; i < t * 3 + 3; i++) {
                const vertex = corners[i];
                if (placeOf[vertex] === from) {
                    old = vertex;
                } else if (placeOf[vertex] === to) {
                    replacement = vertex;
                }
            }
            if (replacement >= 0) {
                replacements.set(old, replacement);
            } else {
                moving.push(t);
            }
        }
        if (!replacements.size) { return null; }

        for (const t of moving) {
            const at: Three<number> = [placeOf[corners[t * 3]], placeOf[corners[t * 3 + 1]], placeOf[corners[t * 3 + 2]]];
            const k = at.indexOf(from);
            const old = corners[t * 3 + k];
            if (!replacements.has(old)) {
                const nearest = this.nearestOnTexture(old, replacements);
                if (nearest < 0) { return null; }
                replacements.set(old, nearest);
            }
            const before = this.normalOf(at);
            at[k] = to;
            const after = this.normalOf(at);
            if (dot(before, after) < 0.25 * hypot(...before) * hypot(...after)) { return null; }
        }
        return replacements;
    }

    /** The replacement of whichever vertex is nearest on the texture, or -1 if none is near. */
    private nearestOnTexture(vertex: number, replacements: Map<number, number>): number {
        const { uv } = this;
        let nearest = -1;
        let least = MAX_TEXTURE_MOVE;
        for (const [other, replacement] of replacements) {
            const distance = (uv[other * 2] - uv[vertex * 2]) ** 2 + (uv[other * 2 + 1] - uv[vertex * 2 + 1]) ** 2;
            if (distance < least) {
                least = distance;
                nearest = replacement;
            }
        }
        return nearest;
    }
}

function noteEdge(edges: Map<number, Edge>, from: number, to: number, fromVertex: number, toVertex: number, normal: number[]): void {
    const a = min(from, to);
    const b = max(from, to);
    const vertices: [number, number] = from < to ? [fromVertex, toVertex] : [toVertex, fromVertex];
    const key = a * 1e6 + b;
    const edge = edges.get(key);
    if (!edge) {
        edges.set(key, { a, b, vertices, normal, triangles: 1, seam: false });
        return;
    }
    edge.triangles++;
    if (edge.vertices[0] !== vertices[0] || edge.vertices[1] !== vertices[1]) {
        edge.seam = true;
    }
}

/**
 * Lists of triangles for simpler versions of a shape, one for each number of triangles in `targets`, largest first. All of
 * them use the shape's own vertices. `seen` marks the triangles that can be seen; without it, they all count.
 */
export function simplify(geometry: BufferGeometry, seen: Uint8Array | null, targets: number[]): Indices[] {
    const simplifier = new Simplifier(geometry, seen);
    return targets.map((target) => simplifier.reduceTo(target));
}
