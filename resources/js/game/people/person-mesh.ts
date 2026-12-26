// One set of buffers for a whole person. Every part, from the skin to the glasses, is added to it, so that a person is
// drawn in one go.
import { clamp } from '../shared/math.ts';
import { add, cross, mix, negate, norm, type Vec3 } from '../shared/vectors.ts';
import type { UV } from './atlas.ts';
import { edgeKey, POINT_LENGTH, subdivide, type Cage, type CageFace } from './cage.ts';
import { BONES, type Weights } from './skeleton.ts';

export interface GridPoint {
    position: Vec3;
    uv: UV;
    weights: Weights;
}

export interface CageOptions {
    /** Folds: how far to push a point out from the surface. */
    displace?(uv: UV, region: string): number;
    /** How thick the cloth looks at its open edges. 0 leaves them bare. */
    rim?: number;
    /** From the common figure to this person's height and build. */
    place(point: Vec3): Vec3;
    /** From a place on the garment to one on the texture. */
    uv(uv: UV, region: string): UV;
}

/** A finished person's triangles, as plain lists that can be sent from one thread to another. */
export interface PersonShape {
    positions: Float32Array<ArrayBuffer>;
    normals: Float32Array<ArrayBuffer>;
    uvs: Float32Array<ArrayBuffer>;
    /** Four bones for each vertex, and how hard each one pulls it. */
    boneIndices: Uint16Array<ArrayBuffer>;
    boneWeights: Float32Array<ArrayBuffer>;
    /** Three vertices for each triangle. */
    indices: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
}

/** How far the cloth's edge turns inside. */
const RIM_DEPTH = 0.018;

/** Weights too slight to matter are dropped. */
const LEAST_WEIGHT = 0.004;

/** Room for this many vertices to begin with. */
const ROOM = 1 << 14;

/** Places on a garment this far apart are never the same to four decimals. */
const APART = 1.1e-4;

/** Whether two numbers are the same to four decimals. Writing them out is slow, so only when it isn't clear. */
const sameTo4 = (a: number, b: number): boolean => a === b || (Math.abs(a - b) < APART && a.toFixed(4) === b.toFixed(4));

export class PersonMesh {
    private positions = new Float32Array(ROOM * 3);
    private normals = new Float32Array(ROOM * 3);
    private uvs = new Float32Array(ROOM * 2);
    private boneIndices = new Uint16Array(ROOM * 4);
    private boneWeights = new Float32Array(ROOM * 4);
    private room = ROOM;
    private readonly indices: number[] = [];
    private count = 0;
    /** The last weights given, whose bones are those of the last vertex. Often the next vertex has the same ones. */
    private lastWeights: Weights | null = null;
    private readonly bones = [0, 0, 0, 0];
    private readonly strongest = [0, 0, 0, 0];

    private makeRoom(): void {
        const longer = <T extends Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>>(from: T, to: T): T => {
            to.set(from);
            return to;
        };
        this.room *= 2;
        this.positions = longer(this.positions, new Float32Array(this.room * 3));
        this.normals = longer(this.normals, new Float32Array(this.room * 3));
        this.uvs = longer(this.uvs, new Float32Array(this.room * 2));
        this.boneIndices = longer(this.boneIndices, new Uint16Array(this.room * 4));
        this.boneWeights = longer(this.boneWeights, new Float32Array(this.room * 4));
    }

    private addVertex(position: Vec3, normal: Vec3, uv: UV, weights: Weights): number {
        if (this.count === this.room) { this.makeRoom(); }
        const { bones, boneIndices, boneWeights, count, normals, positions, strongest, uvs } = this;
        for (let k = 0; k < 3; k++) {
            positions[count * 3 + k] = position[k];
            normals[count * 3 + k] = normal[k];
        }
        uvs[count * 2] = uv[0];
        uvs[count * 2 + 1] = uv[1];
        if (weights !== this.lastWeights) {
            this.lastWeights = weights;
            this.findStrongest(weights);
        }
        const total = strongest[0] + strongest[1] + strongest[2] + strongest[3] || 1;
        for (let k = 0; k < 4; k++) {
            boneIndices[count * 4 + k] = bones[k];
            boneWeights[count * 4 + k] = strongest[k] / total;
        }
        return this.count++;
    }

    /** The graphics chip takes four bones a point: the four that pull hardest, strongest first. */
    private findStrongest(weights: Weights): void {
        const { bones, strongest } = this;
        bones.fill(0);
        strongest.fill(0);
        for (let bone = 0; bone < BONES.length; bone++) {
            const weight = weights[bone];
            if (weight < LEAST_WEIGHT || weight <= strongest[3]) { continue; }
            let place = 3;
            while (place && weight > strongest[place - 1]) {
                strongest[place] = strongest[place - 1];
                bones[place] = bones[place - 1];
                place--;
            }
            strongest[place] = weight;
            bones[place] = bone;
        }
    }

    /** Adds a cage, smoothed `level` times. */
    addCage(cage: Cage, level: number, { displace, rim = 0, place, uv }: CageOptions): void {
        for (let i = 0; i < level; i++) {
            cage = subdivide(cage);
        }
        const { faces, pointCount, points } = cage;
        let positions = Array.from({ length: pointCount }, (_, i): Vec3 => {
            const row = i * POINT_LENGTH;
            return [points[row], points[row + 1], points[row + 2]];
        });
        if (displace) {
            // a point shared by several faces goes by the first one's place on the garment
            const pushed: Vec3[] = [];
            const normals = pointNormals(faces, positions);
            for (const { corners, uvs, region } of faces) {
                for (let i = 0; i < 4; i++) {
                    const corner = corners[i];
                    pushed[corner] ??= add(positions[corner], normals[corner], displace(uvs[i], region));
                }
            }
            positions = positions.map((position, i) => pushed[i] ?? position);
        }
        positions = positions.map(place);
        const normals = pointNormals(faces, positions);
        const weights = positions.map((_, i): Weights => points.subarray(i * POINT_LENGTH + 3, (i + 1) * POINT_LENGTH));

        // where the texture has a seam, one point of the cage becomes several vertices: each point's last one, and the one before each
        const lastVertex = new Int32Array(pointCount).fill(-1);
        const before: number[] = [];
        const placesOnGarment: UV[] = [];
        const regions: string[] = [];
        const first = this.count;
        const vertexFor = (point: number, at: UV, region: string): number => {
            for (let i = lastVertex[point]; i >= 0; i = before[i]) {
                if (sameTo4(placesOnGarment[i][0], at[0]) && sameTo4(placesOnGarment[i][1], at[1]) && regions[i] === region) { return first + i; }
            }
            before.push(lastVertex[point]);
            placesOnGarment.push(at);
            regions.push(region);
            lastVertex[point] = before.length - 1;
            return this.addVertex(positions[point], normals[point], uv(at, region), weights[point]);
        };
        for (const { corners, uvs, region } of faces) {
            const a = vertexFor(corners[0], uvs[0], region);
            const b = vertexFor(corners[1], uvs[1], region);
            const c = vertexFor(corners[2], uvs[2], region);
            const d = vertexFor(corners[3], uvs[3], region);
            this.indices.push(a, b, c, a, c, d);
        }
        if (rim) {
            this.addRim(faces, positions, normals, weights, uv, rim);
        }
    }

    /** Gives cloth a visible edge at its openings: a lip, then a short strip turned inside. */
    private addRim(faces: CageFace[], positions: Vec3[], normals: Vec3[], weights: Weights[], uv: CageOptions['uv'], thick: number): void {
        const open = openEdges(faces);
        const inward: Vec3[] = [];
        for (const { a, b, face } of open) {
            const faceMiddle = mix(positions[face.corners[0]], positions[face.corners[2]], 0.5);
            const edgeMiddle = mix(positions[a], positions[b], 0.5);
            const direction = norm(add(faceMiddle, edgeMiddle, -1));
            for (const point of [a, b]) {
                inward[point] = inward[point] ? add(inward[point], direction) : direction;
            }
        }
        for (const { a, b, face, side } of open) {
            const strip = (point: number, at: UV): number[] => {
                const direction = norm(inward[point]);
                const outer = positions[point];
                const lip = add(outer, normals[point], -thick);
                const inside = add(add(outer, normals[point], -thick * 1.4), direction, RIM_DEPTH);
                const onTexture = uv(at, face.region);
                const outward = negate(direction);
                const back = negate(normals[point]);
                return [
                    this.addVertex(outer, outward, onTexture, weights[point]),
                    this.addVertex(lip, outward, onTexture, weights[point]),
                    this.addVertex(lip, back, onTexture, weights[point]),
                    this.addVertex(inside, back, onTexture, weights[point]),
                ];
            };
            const from = strip(a, face.uvs[side]);
            const to = strip(b, face.uvs[(side + 1) % 4]);
            this.indices.push(from[0], from[1], to[1], from[0], to[1], to[0], from[2], from[3], to[3], from[2], to[3], to[2]);
        }
    }

    /** Adds a plain grid of points, rows[row][column]. `wrap` joins the last column to the first, and `flip` turns it inside out. */
    addGrid(rows: GridPoint[][], { wrap = false, flip = false } = {}): void {
        const rowCount = rows.length;
        const columns = rows[0].length;
        const first = this.count;
        const at = (row: number, column: number): Vec3 => {
            const inRow = wrap ? (column + columns) % columns : clamp(column, 0, columns - 1);
            return rows[clamp(row, 0, rowCount - 1)][inRow].position;
        };
        for (let row = 0; row < rowCount; row++) {
            for (let column = 0; column < columns; column++) {
                const across = add(at(row, column + 1), at(row, column - 1), -1);
                const down = add(at(row + 1, column), at(row - 1, column), -1);
                let normal = cross(across, down);
                if (Math.hypot(normal[0], normal[1], normal[2]) < 1e-12) {
                    normal = [0, 1, 0]; // where the grid closes to a point
                }
                normal = norm(normal);
                const { position, uv, weights } = rows[row][column];
                this.addVertex(position, flip ? negate(normal) : normal, uv, weights);
            }
        }
        for (let row = 0; row + 1 < rowCount; row++) {
            for (let column = 0; column + (wrap ? 0 : 1) < columns; column++) {
                const a = first + row * columns + column;
                const b = first + row * columns + (column + 1) % columns;
                const c = a + columns;
                const d = b + columns;
                if (flip) {
                    this.indices.push(a, c, d, a, d, b);
                } else {
                    this.indices.push(a, b, d, a, d, c);
                }
            }
        }
    }

    /** Everything added so far. */
    toShape(): PersonShape {
        const { count, indices } = this;
        return {
            positions: this.positions.slice(0, count * 3),
            normals: this.normals.slice(0, count * 3),
            uvs: this.uvs.slice(0, count * 2),
            boneIndices: this.boneIndices.slice(0, count * 4),
            boneWeights: this.boneWeights.slice(0, count * 4),
            indices: count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
        };
    }
}

/** Which way the surface faces at each point, from the faces around it. Larger faces count for more. */
function pointNormals(faces: CageFace[], positions: Vec3[]): Vec3[] {
    const sums = positions.map((): Vec3 => [0, 0, 0]);
    for (const { corners } of faces) {
        const a = positions[corners[0]];
        const b = positions[corners[1]];
        const facing = cross(add(positions[corners[2]], a, -1), add(positions[corners[3]], b, -1));
        for (let i = 0; i < 4; i++) {
            const sum = sums[corners[i]];
            sum[0] += facing[0];
            sum[1] += facing[1];
            sum[2] += facing[2];
        }
    }
    return sums.map(norm);
}

interface OpenEdge {
    a: number;
    b: number;
    face: CageFace;
    /** Which of the face's four sides it is. */
    side: number;
}

/** The edges with a face on one side only. */
function openEdges(faces: CageFace[]): OpenEdge[] {
    const edges = new Map<number, OpenEdge | null>();
    for (const face of faces) {
        face.corners.forEach((a, side) => {
            const b = face.corners[(side + 1) % 4];
            const key = edgeKey(a, b);
            edges.set(key, edges.has(key) ? null : { a, b, face, side });
        });
    }
    return [...edges.values()].filter((edge) => edge !== null);
}
