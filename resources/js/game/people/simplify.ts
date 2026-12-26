// Making a simpler version of a shape by merging points where that changes it least, using the well-known quadric error
// method: every point carries the planes it should stay on, and each merge costs the distance it moves off them.
//
// This is one of the slowest parts of loading, so everything is kept in flat lists of numbers, and nothing is made for each merge.
// The order of things matters: when two merges cost the same, the one that was offered first may go first.
const { abs, hypot, imul, max, round, sqrt } = Math;

export type Indices = Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;

/** What it needs to know about a shape. */
export interface Surface {
    /** Three numbers for each vertex. */
    positions: ArrayLike<number>;
    /** Two for each vertex. */
    uvs: ArrayLike<number>;
    /** Three vertices for each triangle. */
    indices: ArrayLike<number>;
}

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

/** A merge may not turn a triangle so far that less than this share of it still faces the way it did. */
const LEAST_FACING = 0.25;
/** Below this, relative, two numbers are too close to compare without working both out in full. */
const CLOSE = 1e-9;

/** Points this many to the meter or closer are the same place. */
const PLACES_PER_METER = 2e4;

/** How many numbers a quadric has: the upper half of a symmetric 4 by 4 matrix. */
const QUADRIC = 10;

/** The same list with room for more. */
function grown(list: Int32Array, length = list.length * 2): Int32Array<ArrayBuffer> {
    const longer = new Int32Array(length);
    longer.set(list);
    return longer;
}

/** The smallest power of 2 that leaves a hash table of this many things at least half empty. */
function tableSize(count: number): number {
    let size = 16;
    while (size < count * 2) { size *= 2; }
    return size;
}

const mixed = (a: number, b: number): number => {
    const hash = imul(a, 0x9E3779B1) ^ imul(b, 0x85EBCA6B);
    return hash ^ (hash >>> 15);
};

/** How many numbers a merge has: the place that moves, the place it moves onto, and the version each was when it was offered. */
const MERGE = 4;

/** Merges, the cheapest first. A merge is out of date once either place has changed since. */
class MergeQueue {
    length = 0;
    /** The merges themselves, in the order they were offered. */
    merges = new Int32Array(1 << 17);
    private made = 0;
    /** A heap: what each merge in it costs, and its number. */
    private costs = new Float64Array(1 << 15);
    private numbers = new Int32Array(1 << 15);

    push(cost: number, from: number, to: number, fromVersion: number, toVersion: number): void {
        const number = this.made++;
        const at = number * MERGE;
        if (at === this.merges.length) { this.merges = grown(this.merges); }
        const { merges } = this;
        merges[at] = from;
        merges[at + 1] = to;
        merges[at + 2] = fromVersion;
        merges[at + 3] = toVersion;

        let i = this.length++;
        if (i === this.costs.length) {
            const costs = new Float64Array(i * 2);
            costs.set(this.costs);
            this.costs = costs;
            this.numbers = grown(this.numbers);
        }
        const { costs, numbers } = this;
        while (i) {
            const parent = (i - 1) >> 1;
            if (costs[parent] <= cost) { break; }
            costs[i] = costs[parent];
            numbers[i] = numbers[parent];
            i = parent;
        }
        costs[i] = cost;
        numbers[i] = number;
    }

    /** Takes out the cheapest, and returns where it is in `merges`. */
    pop(): number {
        const { costs, numbers } = this;
        const first = numbers[0] * MERGE;
        const length = --this.length;
        const cost = costs[length];
        const number = numbers[length];
        let i = 0;
        for (;;) {
            let child = i * 2 + 1;
            if (child >= length) { break; }
            if (child + 1 < length && costs[child + 1] < costs[child]) {
                child++;
            }
            if (costs[child] >= cost) { break; }
            costs[i] = costs[child];
            numbers[i] = numbers[child];
            i = child;
        }
        costs[i] = cost;
        numbers[i] = number;
        return first;
    }
}

/**
 * Vertices that share a place, such as the two sides of a texture seam, are merged together. "Places" are what's merged;
 * "vertices" are the geometry's own, which are only ever picked from, never changed or added.
 */
class Simplifier {
    private readonly uv: ArrayLike<number>;
    private readonly vertexCount: number;
    /** The place of each vertex. */
    private readonly placeOf: Int32Array;
    private readonly placeCount: number;
    /** Three numbers for each place. */
    private readonly places: Float64Array;
    /** Three vertices for each triangle, and their places. */
    private readonly corners: Int32Array;
    private readonly cornerPlaces: Int32Array;
    private readonly triangleCount: number;
    private readonly dropped: Uint8Array;
    /** The triangles at each place: where its list starts in `lists`, and how long it is. */
    private readonly listStart: Int32Array;
    private readonly listLength: Int32Array;
    private lists: Int32Array;
    private listsEnd: number;
    private readonly quadrics: Float64Array;
    private readonly versions: Int32Array;
    private readonly merged: Uint8Array;
    private readonly queue = new MergeQueue();
    /** The last place whose neighbors each place was counted among. */
    private readonly countedFor: Int32Array;
    private counting = 0;
    private left: number;
    /** For the merge being tried: which vertex takes over from which, and the triangles that move. */
    private readonly oldVertices: number[] = [];
    private readonly newVertices: number[] = [];
    private readonly moving: number[] = [];

    constructor({ positions, uvs, indices }: Surface, seen: Uint8Array | null) {
        this.uv = uvs;
        this.vertexCount = positions.length / 3;
        this.placeOf = new Int32Array(this.vertexCount);
        this.places = new Float64Array(positions.length);
        this.placeCount = this.findPlaces(positions);
        this.corners = new Int32Array(indices.length);
        this.cornerPlaces = new Int32Array(indices.length);
        this.triangleCount = this.takeTriangles(indices, seen);
        this.left = this.triangleCount;

        const count = this.placeCount;
        this.dropped = new Uint8Array(this.left);
        this.quadrics = new Float64Array(count * QUADRIC);
        this.versions = new Int32Array(count);
        this.merged = new Uint8Array(count);
        this.countedFor = new Int32Array(count).fill(-1);
        this.listStart = new Int32Array(count);
        this.listLength = new Int32Array(count);
        this.lists = new Int32Array(this.left * 9);
        this.listsEnd = this.left * 3;
        this.listTriangles();
        this.measure();
    }

    /** Merges until this many triangles are left, or nothing more can be merged. */
    reduceTo(target: number): Indices {
        const { queue, merged, versions } = this;
        while (this.left > target && queue.length) {
            const at = queue.pop();
            const { merges } = queue;
            const from = merges[at];
            const to = merges[at + 1];
            const outOfDate = merged[from] || merged[to] || merges[at + 2] !== versions[from] || merges[at + 3] !== versions[to];
            if (!outOfDate && !this.merge(from, to)) {
                this.merge(to, from);
            }
        }
        const { corners, dropped, left, triangleCount } = this;
        const indices = this.vertexCount > 65535 ? new Uint32Array(left * 3) : new Uint16Array(left * 3);
        let at = 0;
        for (let t = 0; t < triangleCount; t++) {
            if (dropped[t]) { continue; }
            indices[at++] = corners[t * 3];
            indices[at++] = corners[t * 3 + 1];
            indices[at++] = corners[t * 3 + 2];
        }
        return indices;
    }

    /** Gives every vertex a place, and returns how many there are. Places are numbered by their first vertex. */
    private findPlaces(positions: ArrayLike<number>): number {
        const { placeOf, places, vertexCount } = this;
        const size = tableSize(vertexCount);
        const table = new Int32Array(size).fill(-1);
        /** Each place in whole steps, to compare by. */
        const steps = new Int32Array(vertexCount * 3);
        let count = 0;
        for (let i = 0; i < vertexCount; i++) {
            const x = positions[i * 3];
            const y = positions[i * 3 + 1];
            const z = positions[i * 3 + 2];
            const stepX = round(x * PLACES_PER_METER);
            const stepY = round(y * PLACES_PER_METER);
            const stepZ = round(z * PLACES_PER_METER);
            let slot = mixed(mixed(stepX, stepY), stepZ) & (size - 1);
            let place = table[slot];
            while (place >= 0 && (steps[place * 3] !== stepX || steps[place * 3 + 1] !== stepY || steps[place * 3 + 2] !== stepZ)) {
                slot = (slot + 1) & (size - 1);
                place = table[slot];
            }
            if (place < 0) {
                place = count++;
                table[slot] = place;
                steps[place * 3] = stepX;
                steps[place * 3 + 1] = stepY;
                steps[place * 3 + 2] = stepZ;
                places[place * 3] = x;
                places[place * 3 + 1] = y;
                places[place * 3 + 2] = z;
            }
            placeOf[i] = place;
        }
        return count;
    }

    /** Takes the triangles that can be seen and any that touch them, leaving out those with no area. Returns how many. */
    private takeTriangles(indices: ArrayLike<number>, seen: Uint8Array | null): number {
        const { cornerPlaces, corners, placeOf } = this;
        const nearSeen = new Uint8Array(this.placeCount);
        if (seen) {
            for (let i = 0; i < indices.length; i += 3) {
                if (seen[i / 3]) {
                    nearSeen[placeOf[indices[i]]] = 1;
                    nearSeen[placeOf[indices[i + 1]]] = 1;
                    nearSeen[placeOf[indices[i + 2]]] = 1;
                }
            }
        }
        let end = 0;
        for (let i = 0; i < indices.length; i += 3) {
            const a = placeOf[indices[i]];
            const b = placeOf[indices[i + 1]];
            const c = placeOf[indices[i + 2]];
            const wanted = !seen || nearSeen[a] || nearSeen[b] || nearSeen[c];
            if (wanted && a !== b && b !== c && a !== c) {
                corners[end] = indices[i];
                corners[end + 1] = indices[i + 1];
                corners[end + 2] = indices[i + 2];
                cornerPlaces[end] = a;
                cornerPlaces[end + 1] = b;
                cornerPlaces[end + 2] = c;
                end += 3;
            }
        }
        return end / 3;
    }

    /** Lists the triangles at every place, in order. */
    private listTriangles(): void {
        const { cornerPlaces, listLength, listStart, lists, placeCount } = this;
        const end = this.triangleCount * 3;
        for (let i = 0; i < end; i++) { listLength[cornerPlaces[i]]++; }
        for (let place = 1; place < placeCount; place++) { listStart[place] = listStart[place - 1] + listLength[place - 1]; }
        listLength.fill(0);
        for (let i = 0; i < end; i++) {
            const place = cornerPlaces[i];
            lists[listStart[place] + listLength[place]++] = (i - i % 3) / 3;
        }
    }

    /** Works out the quadric of every place, and offers to merge every edge. */
    private measure(): void {
        const { cornerPlaces, corners, places, triangleCount } = this;
        const normals = new Float64Array(triangleCount * 3);
        // every edge, in the order they're first met: its two places, the vertices at its ends, its first triangle, how many it has,
        // and whether the triangles on its two sides use different vertices
        const most = triangleCount * 3;
        const ends = new Int32Array(most * 2);
        const vertices = new Int32Array(most * 2);
        const firstTriangle = new Int32Array(most);
        const triangles = new Uint8Array(most);
        const seam = new Uint8Array(most);
        const size = tableSize(most);
        const table = new Int32Array(size).fill(-1);
        let edgeCount = 0;

        for (let t = 0; t < triangleCount; t++) {
            const a = cornerPlaces[t * 3] * 3;
            const b = cornerPlaces[t * 3 + 1] * 3;
            const c = cornerPlaces[t * 3 + 2] * 3;
            const ux = places[b] - places[a];
            const uy = places[b + 1] - places[a + 1];
            const uz = places[b + 2] - places[a + 2];
            const vx = places[c] - places[a];
            const vy = places[c + 1] - places[a + 1];
            const vz = places[c + 2] - places[a + 2];
            const acrossX = uy * vz - uz * vy;
            const acrossY = uz * vx - ux * vz;
            const acrossZ = ux * vy - uy * vx;
            const length = hypot(acrossX, acrossY, acrossZ) || 1e-12;
            const offset = -(acrossX * places[a] + acrossY * places[a + 1] + acrossZ * places[a + 2]) / length;
            const normalX = acrossX / length;
            const normalY = acrossY / length;
            const normalZ = acrossZ / length;
            normals[t * 3] = normalX;
            normals[t * 3 + 1] = normalY;
            normals[t * 3 + 2] = normalZ;
            const cost = length * (places[a + 1] > HEAD_HEIGHT ? HEAD_COST : 1);
            for (let k = 0; k < 3; k++) {
                this.addPlane(cornerPlaces[t * 3 + k], normalX, normalY, normalZ, offset, cost);
            }
            for (let k = 0; k < 3; k++) {
                const i = t * 3 + k;
                const j = t * 3 + (k + 1) % 3;
                const inOrder = cornerPlaces[i] < cornerPlaces[j];
                const lowPlace = inOrder ? cornerPlaces[i] : cornerPlaces[j];
                const highPlace = inOrder ? cornerPlaces[j] : cornerPlaces[i];
                const lowVertex = inOrder ? corners[i] : corners[j];
                const highVertex = inOrder ? corners[j] : corners[i];
                let slot = mixed(lowPlace, highPlace) & (size - 1);
                let edge = table[slot];
                while (edge >= 0 && (ends[edge * 2] !== lowPlace || ends[edge * 2 + 1] !== highPlace)) {
                    slot = (slot + 1) & (size - 1);
                    edge = table[slot];
                }
                if (edge < 0) {
                    edge = edgeCount++;
                    table[slot] = edge;
                    ends[edge * 2] = lowPlace;
                    ends[edge * 2 + 1] = highPlace;
                    vertices[edge * 2] = lowVertex;
                    vertices[edge * 2 + 1] = highVertex;
                    firstTriangle[edge] = t;
                    triangles[edge] = 1;
                    continue;
                }
                // one is open, and any more than two are the same as two
                triangles[edge] = 2;
                if (vertices[edge * 2] !== lowVertex || vertices[edge * 2 + 1] !== highVertex) {
                    seam[edge] = 1;
                }
            }
        }
        for (let edge = 0; edge < edgeCount; edge++) {
            const open = triangles[edge] === 1;
            if (open || seam[edge]) {
                const normal = firstTriangle[edge] * 3;
                this.holdEdge(ends[edge * 2], ends[edge * 2 + 1], normals[normal], normals[normal + 1], normals[normal + 2], open ? OPEN_EDGE_COST : SEAM_COST);
            }
        }
        for (let edge = 0; edge < edgeCount; edge++) {
            this.offer(ends[edge * 2], ends[edge * 2 + 1]);
        }
    }

    /** Adds a wall along an edge, standing straight up from the surface, so that it stays where it is. */
    private holdEdge(a: number, b: number, normalX: number, normalY: number, normalZ: number, firmly: number): void {
        const { places } = this;
        const x = places[b * 3] - places[a * 3];
        const y = places[b * 3 + 1] - places[a * 3 + 1];
        const z = places[b * 3 + 2] - places[a * 3 + 2];
        const acrossX = y * normalZ - z * normalY;
        const acrossY = z * normalX - x * normalZ;
        const acrossZ = x * normalY - y * normalX;
        const length = hypot(acrossX, acrossY, acrossZ) || 1;
        const wallX = acrossX / length;
        const wallY = acrossY / length;
        const wallZ = acrossZ / length;
        const cost = (x * x + y * y + z * z) * firmly;
        const offset = -(wallX * places[a * 3] + wallY * places[a * 3 + 1] + wallZ * places[a * 3 + 2]);
        this.addPlane(a, wallX, wallY, wallZ, offset, cost);
        this.addPlane(b, wallX, wallY, wallZ, offset, cost);
    }

    private addPlane(place: number, a: number, b: number, c: number, d: number, cost: number): void {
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

    /**
     * Queues merging two places, whichever way round costs less. The cost is how far off its surfaces the shape goes if one place
     * moves onto the other.
     */
    private offer(a: number, b: number): void {
        const { places, quadrics, versions } = this;
        const p = a * QUADRIC;
        const q = b * QUADRIC;
        const xx = quadrics[p] + quadrics[q];
        const xy = quadrics[p + 1] + quadrics[q + 1];
        const xz = quadrics[p + 2] + quadrics[q + 2];
        const xw = quadrics[p + 3] + quadrics[q + 3];
        const yy = quadrics[p + 4] + quadrics[q + 4];
        const yz = quadrics[p + 5] + quadrics[q + 5];
        const yw = quadrics[p + 6] + quadrics[q + 6];
        const zz = quadrics[p + 7] + quadrics[q + 7];
        const zw = quadrics[p + 8] + quadrics[q + 8];
        const ww = quadrics[p + 9] + quadrics[q + 9];
        const aX = places[a * 3];
        const aY = places[a * 3 + 1];
        const aZ = places[a * 3 + 2];
        const bX = places[b * 3];
        const bY = places[b * 3 + 1];
        const bZ = places[b * 3 + 2];
        const distance = ((aX - bX) * (aX - bX) + (aY - bY) * (aY - bY) + (aZ - bZ) * (aZ - bZ)) * DISTANCE_COST;
        const aOntoB = bX * bX * xx + 2 * bX * bY * xy + 2 * bX * bZ * xz + 2 * bX * xw
            + bY * bY * yy + 2 * bY * bZ * yz + 2 * bY * yw
            + bZ * bZ * zz + 2 * bZ * zw
            + ww
            + distance;
        const bOntoA = aX * aX * xx + 2 * aX * aY * xy + 2 * aX * aZ * xz + 2 * aX * xw
            + aY * aY * yy + 2 * aY * aZ * yz + 2 * aY * yw
            + aZ * aZ * zz + 2 * aZ * zw
            + ww
            + distance;
        if (aOntoB <= bOntoA) {
            this.queue.push(aOntoB, a, b, versions[a], versions[b]);
        } else {
            this.queue.push(bOntoA, b, a, versions[b], versions[a]);
        }
    }

    /** Moves one place onto another. Returns false, changing nothing, if that would tear the texture or fold the surface. */
    private merge(from: number, to: number): boolean {
        if (!this.findReplacements(from, to)) { return false; }
        const { cornerPlaces, corners, dropped, listLength, listStart, newVertices, oldVertices, quadrics } = this;
        const mine = listStart[from];
        const mineEnd = mine + listLength[from];
        const theirs = listStart[to];
        const theirsEnd = theirs + listLength[to];
        const start = this.listsEnd;
        const most = start + listLength[from] + listLength[to];
        if (most > this.lists.length) { this.lists = grown(this.lists, max(most, this.lists.length * 2)); }
        const { lists } = this;

        // the triangles between them go
        for (let i = mine; i < mineEnd; i++) {
            const t = lists[i];
            if (dropped[t]) { continue; }
            if (cornerPlaces[t * 3] === to || cornerPlaces[t * 3 + 1] === to || cornerPlaces[t * 3 + 2] === to) {
                dropped[t] = 1;
                this.left--;
            }
        }
        // and the others move, after those that were already there
        let end = start;
        for (let i = theirs; i < theirsEnd; i++) {
            if (!dropped[lists[i]]) { lists[end++] = lists[i]; }
        }
        for (let i = mine; i < mineEnd; i++) {
            const t = lists[i];
            if (dropped[t]) { continue; }
            for (let corner = t * 3; corner < t * 3 + 3; corner++) {
                if (cornerPlaces[corner] === from) {
                    corners[corner] = newVertices[oldVertices.indexOf(corners[corner])];
                    cornerPlaces[corner] = to;
                }
            }
            lists[end++] = t;
        }
        listStart[to] = start;
        listLength[to] = end - start;
        listLength[from] = 0;
        this.listsEnd = end;
        this.merged[from] = 1;
        for (let i = 0; i < QUADRIC; i++) {
            quadrics[to * QUADRIC + i] += quadrics[from * QUADRIC + i];
        }
        this.versions[to]++;
        this.offerNeighbors(to, start, end);
        return true;
    }

    /** Offers to merge a place with each of its neighbors, in the order they come up in its triangles. */
    private offerNeighbors(place: number, start: number, end: number): void {
        const { cornerPlaces, countedFor, lists } = this;
        const counting = this.counting++;
        countedFor[place] = counting;
        for (let i = start; i < end; i++) {
            const corner = lists[i] * 3;
            for (let k = 0; k < 3; k++) {
                const neighbor = cornerPlaces[corner + k];
                if (countedFor[neighbor] !== counting) {
                    countedFor[neighbor] = counting;
                    this.offer(place, neighbor);
                }
            }
        }
    }

    /** Works out which vertex at `to` takes over from each vertex at `from`. False if they can't be merged. */
    private findReplacements(from: number, to: number): boolean {
        const { cornerPlaces, corners, dropped, listLength, listStart, lists, moving, newVertices, oldVertices, places } = this;
        oldVertices.length = 0;
        newVertices.length = 0;
        moving.length = 0;
        const start = listStart[from];
        const end = start + listLength[from];
        for (let i = start; i < end; i++) {
            const t = lists[i];
            if (dropped[t]) { continue; }
            let old = -1;
            let replacement = -1;
            for (let corner = t * 3; corner < t * 3 + 3; corner++) {
                if (cornerPlaces[corner] === from) {
                    old = corners[corner];
                } else if (cornerPlaces[corner] === to) {
                    replacement = corners[corner];
                }
            }
            if (replacement < 0) {
                moving.push(t);
                continue;
            }
            const known = oldVertices.indexOf(old);
            if (known < 0) {
                oldVertices.push(old);
                newVertices.push(replacement);
            } else {
                newVertices[known] = replacement;
            }
        }
        if (!oldVertices.length) { return false; }

        const toX = places[to * 3];
        const toY = places[to * 3 + 1];
        const toZ = places[to * 3 + 2];
        for (let i = 0; i < moving.length; i++) {
            const corner = moving[i] * 3;
            const k = cornerPlaces[corner] === from ? 0 : cornerPlaces[corner + 1] === from ? 1 : 2;
            const old = corners[corner + k];
            if (oldVertices.indexOf(old) < 0) {
                const nearest = this.nearestOnTexture(old);
                if (nearest < 0) { return false; }
                oldVertices.push(old);
                newVertices.push(nearest);
            }
            const a = cornerPlaces[corner] * 3;
            const b = cornerPlaces[corner + 1] * 3;
            const c = cornerPlaces[corner + 2] * 3;
            let aX = places[a], aY = places[a + 1], aZ = places[a + 2];
            let bX = places[b], bY = places[b + 1], bZ = places[b + 2];
            let cX = places[c], cY = places[c + 1], cZ = places[c + 2];
            // the way it faces now
            const nowX = (bY - aY) * (cZ - aZ) - (bZ - aZ) * (cY - aY);
            const nowY = (bZ - aZ) * (cX - aX) - (bX - aX) * (cZ - aZ);
            const nowZ = (bX - aX) * (cY - aY) - (bY - aY) * (cX - aX);
            if (k === 0) {
                aX = toX;
                aY = toY;
                aZ = toZ;
            } else if (k === 1) {
                bX = toX;
                bY = toY;
                bZ = toZ;
            } else {
                cX = toX;
                cY = toY;
                cZ = toZ;
            }
            // and the way it would face
            const thenX = (bY - aY) * (cZ - aZ) - (bZ - aZ) * (cY - aY);
            const thenY = (bZ - aZ) * (cX - aX) - (bX - aX) * (cZ - aZ);
            const thenZ = (bX - aX) * (cY - aY) - (bY - aY) * (cX - aX);
            const facing = nowX * thenX + nowY * thenY + nowZ * thenZ;
            // hypot is slow, and how it rounds only matters when it's close
            let least = LEAST_FACING * sqrt((nowX * nowX + nowY * nowY + nowZ * nowZ) * (thenX * thenX + thenY * thenY + thenZ * thenZ));
            if (abs(facing - least) <= CLOSE * least) {
                least = LEAST_FACING * hypot(nowX, nowY, nowZ) * hypot(thenX, thenY, thenZ);
            }
            if (facing < least) { return false; }
        }
        return true;
    }

    /** The replacement of whichever vertex is nearest on the texture, or -1 if none is near. */
    private nearestOnTexture(vertex: number): number {
        const { newVertices, oldVertices, uv } = this;
        const u = uv[vertex * 2];
        const v = uv[vertex * 2 + 1];
        let nearest = -1;
        let least = MAX_TEXTURE_MOVE;
        for (let i = 0; i < oldVertices.length; i++) {
            const other = oldVertices[i] * 2;
            const distance = (uv[other] - u) * (uv[other] - u) + (uv[other + 1] - v) * (uv[other + 1] - v);
            if (distance < least) {
                least = distance;
                nearest = newVertices[i];
            }
        }
        return nearest;
    }
}

/**
 * Lists of triangles for simpler versions of a shape, one for each number of triangles in `targets`, largest first. All of
 * them use the shape's own vertices. `seen` marks the triangles that can be seen; without it, they all count.
 */
export function simplify(surface: Surface, seen: Uint8Array | null, targets: readonly number[]): Indices[] {
    const simplifier = new Simplifier(surface, seen);
    return targets.map((target) => simplifier.reduceTo(target));
}
