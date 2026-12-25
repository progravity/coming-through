// One set of buffers for a whole person. Every part, from the skin to the glasses, is added to it, so that a person is
// drawn in one go.
import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute } from 'three';
import { clamp } from '../shared/math.ts';
import { add, cross, mix, negate, norm, type Vec3 } from '../shared/vectors.ts';
import type { UV } from './atlas.ts';
import { edgeKey, subdivide, type Cage, type CageFace } from './cage.ts';
import type { Weights } from './skeleton.ts';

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

/** How far the cloth's edge turns inside. */
const RIM_DEPTH = 0.018;

/** Weights too slight to matter are dropped. */
const LEAST_WEIGHT = 0.004;

export class PersonMesh {
    private readonly positions: number[] = [];
    private readonly normals: number[] = [];
    private readonly uvs: number[] = [];
    private readonly boneIndices: number[] = [];
    private readonly boneWeights: number[] = [];
    private readonly indices: number[] = [];
    private count = 0;

    private addVertex(position: Vec3, normal: Vec3, uv: UV, weights: Weights): number {
        this.positions.push(...position);
        this.normals.push(...normal);
        this.uvs.push(...uv);
        // the graphics chip takes four bones a point: the four that pull hardest, strongest first
        const bones = [0, 0, 0, 0];
        const strongest = [0, 0, 0, 0];
        for (let bone = 0; bone < weights.length; bone++) {
            const weight = weights[bone];
            if (weight < LEAST_WEIGHT) { continue; }
            const place = strongest.findIndex((other) => weight > other);
            if (place < 0) { continue; }
            strongest.splice(place, 0, weight);
            strongest.pop();
            bones.splice(place, 0, bone);
            bones.pop();
        }
        const total = strongest[0] + strongest[1] + strongest[2] + strongest[3] || 1;
        this.boneIndices.push(...bones);
        this.boneWeights.push(strongest[0] / total, strongest[1] / total, strongest[2] / total, strongest[3] / total);
        this.count += 1;
        return this.count - 1;
    }

    /** Adds a cage, smoothed `level` times. */
    addCage(cage: Cage, level: number, { displace, rim = 0, place, uv }: CageOptions): void {
        for (let i = 0; i < level; i++) {
            cage = subdivide(cage);
        }
        const { faces } = cage;
        let positions = cage.points.map(([x, y, z]): Vec3 => [x, y, z]);
        if (displace) {
            // a point shared by several faces goes by the first one's place on the garment
            const firstUse: { uv: UV; region: string }[] = [];
            for (const { corners, uvs, region } of faces) {
                corners.forEach((corner, i) => { firstUse[corner] ??= { uv: uvs[i], region }; });
            }
            const normals = pointNormals(faces, positions);
            positions = positions.map((position, i) => {
                const use = firstUse[i];
                return use ? add(position, normals[i], displace(use.uv, use.region)) : position;
            });
        }
        positions = positions.map(place);
        const normals = pointNormals(faces, positions);
        const weights = cage.points.map((point): Weights => point.slice(3));

        // where the texture has a seam, one point of the cage becomes several vertices
        const vertices = new Map<string, number>();
        const vertexFor = (point: number, at: UV, region: string): number => {
            const key = `${point}|${at[0].toFixed(4)}|${at[1].toFixed(4)}|${region}`;
            let vertex = vertices.get(key);
            if (vertex === undefined) {
                vertex = this.addVertex(positions[point], normals[point], uv(at, region), weights[point]);
                vertices.set(key, vertex);
            }
            return vertex;
        };
        for (const { corners, uvs, region } of faces) {
            const [a, b, c, d] = corners.map((corner, i) => vertexFor(corner, uvs[i], region));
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
                if (Math.hypot(...normal) < 1e-12) {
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

    toGeometry(): BufferGeometry {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
        geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
        geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
        geometry.setAttribute('skinIndex', new Uint16BufferAttribute(this.boneIndices, 4));
        geometry.setAttribute('skinWeight', new Float32BufferAttribute(this.boneWeights, 4));
        geometry.setIndex(this.indices);
        return geometry;
    }
}

/** Which way the surface faces at each point, from the faces around it. Larger faces count for more. */
function pointNormals(faces: CageFace[], positions: Vec3[]): Vec3[] {
    const sums = positions.map((): Vec3 => [0, 0, 0]);
    for (const { corners } of faces) {
        const [a, b, c, d] = corners.map((corner) => positions[corner]);
        const facing = cross(add(c, a, -1), add(d, b, -1));
        for (const corner of corners) {
            const sum = sums[corner];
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
