// Collects triangles into one mesh, so that a whole object, or a whole stretch of park, is a single draw.
import { BufferAttribute, BufferGeometry, Color, Euler, Float32BufferAttribute, Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../shared/vectors.ts';
import { tileNumber, type TileName } from './tiles/tiles.ts';

/** How a surface looks. */
export interface Look {
    /** One color, or a color for each point. The tile's white areas take it. White unless given. */
    color?: string | ((point: Vec3) => string);
    /** The painted tile it wears. Plain unless given. */
    tile?: TileName;
    /** Darkens points: 1 is as painted, 0 black. */
    shade?: (point: Vec3) => number;
    /** Catches light along its edge, as rounded things do. */
    rim?: boolean;
}

/** How something is turned in its frame. Angles are in radians. */
export interface Turned {
    /** Round to the left, seen from above. */
    turn?: number;
    /** Forward: the top comes toward +z. */
    tip?: number;
    /** Sideways: the top goes toward -x. */
    roll?: number;
    /** Its size, all over or along x, y and z. */
    scale?: number | Vec3;
}

export interface Triangles {
    points: Vec3[];
    normals: Vec3[];
    /** Where each point is on its tile. */
    onTile: [number, number][];
    /** Three points for each triangle. */
    corners: number[];
}

/** Colors as the graphics chip wants them. Few are used, over and over. */
const linear = new Map<string, Vec3>();

function toLinear(color: string): Vec3 {
    let parts = linear.get(color);
    if (!parts) {
        const { r, g, b } = new Color(color);
        parts = [r, g, b];
        linear.set(color, parts);
    }
    return parts;
}

/** A tile's number is a whole number, and this on top of it says the surface has a rim. The material takes them apart again. */
const RIM = 0.25;

/** A list of numbers that more are added to, many at a time. A whole park is millions of them, and an ordinary list takes much longer. */
class Numbers {
    length = 0;
    private room = new Float64Array(256);

    /** Everything so far. Adding more may move it. */
    get all(): Float64Array {
        return this.room.subarray(0, this.length);
    }

    /** Makes the list longer and gives back the new part, to fill in. */
    add(count: number): Float64Array {
        const from = this.length;
        this.length += count;
        if (this.length > this.room.length) {
            const more = new Float64Array(Math.max(this.length, this.room.length * 2));
            more.set(this.room.subarray(0, from));
            this.room = more;
        }
        return this.room.subarray(from, this.length);
    }
}

export class MeshBuilder {
    /** Makes the simpler version of whatever is built, for far away and for shadows. */
    readonly simple: boolean;
    private readonly positions = new Numbers();
    private readonly normals = new Numbers();
    private readonly onTile = new Numbers();
    private readonly colors = new Numbers();
    private readonly layers = new Numbers();
    private readonly corners = new Numbers();
    private frame = new Matrix4();
    private normalFrame = new Matrix3();

    constructor(simple = false) {
        this.simple = simple;
    }

    /** How many corners of triangles there are so far. */
    get cornerCount(): number {
        return this.corners.length;
    }

    get empty(): boolean {
        return !this.positions.length;
    }

    /** Draws inside a frame that has been moved, and perhaps turned. */
    at([x, y, z]: Vec3, draw: () => void, { turn = 0, tip = 0, roll = 0, scale = 1 }: Turned = {}): void {
        const { frame, normalFrame } = this;
        const size = Array.isArray(scale) ? new Vector3(...scale) : new Vector3(scale, scale, scale);
        const turned = new Quaternion().setFromEuler(new Euler(tip, turn, roll, 'YXZ'));
        this.frame = frame.clone().multiply(new Matrix4().compose(new Vector3(x, y, z), turned, size));
        this.normalFrame = new Matrix3().getNormalMatrix(this.frame);
        draw();
        this.frame = frame;
        this.normalFrame = normalFrame;
    }

    /** Adds triangles in the current frame. */
    put({ points, normals, onTile, corners }: Triangles, { color = '#ffffff', tile = 'plain', shade, rim }: Look): void {
        const first = this.positions.length / 3;
        const at = new Vector3();
        const layer = tileNumber(tile) + (rim ? RIM : 0);
        const positions = this.positions.add(points.length * 3);
        const facing = this.normals.add(points.length * 3);
        const tiles = this.onTile.add(points.length * 2);
        const colors = this.colors.add(points.length * 3);
        this.layers.add(points.length).fill(layer);
        points.forEach((point, i) => {
            const [r, g, b] = toLinear(typeof color === 'function' ? color(point) : color);
            const light = shade ? shade(point) : 1;
            at.set(...point).applyMatrix4(this.frame).toArray(positions, i * 3);
            at.set(...normals[i]).applyMatrix3(this.normalFrame).normalize().toArray(facing, i * 3);
            [tiles[i * 2], tiles[i * 2 + 1]] = onTile[i];
            colors[i * 3] = r * light;
            colors[i * 3 + 1] = g * light;
            // blue fades less than the rest, so shade is cool
            colors[i * 3 + 2] = b * (0.35 + 0.65 * light);
        });
        // a mirrored frame turns triangles inside out
        const mirrored = this.frame.determinant() < 0;
        const added = this.corners.add(corners.length);
        for (let i = 0; i < corners.length; i += 3) {
            added[i] = first + corners[i];
            added[i + 1] = first + corners[mirrored ? i + 2 : i + 1];
            added[i + 2] = first + corners[mirrored ? i + 1 : i + 2];
        }
    }

    /** Copies in everything from another builder, moved along the ground and turned. */
    append(other: MeshBuilder, x: number, z: number, turn = 0): void {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const first = this.positions.length / 3;
        const positions = other.positions.all;
        const normals = other.normals.all;
        const toPositions = this.positions.add(positions.length);
        const toNormals = this.normals.add(normals.length);
        for (let i = 0; i < positions.length; i += 3) {
            toPositions[i] = positions[i] * c + positions[i + 2] * s + x;
            toPositions[i + 1] = positions[i + 1];
            toPositions[i + 2] = -positions[i] * s + positions[i + 2] * c + z;
            toNormals[i] = normals[i] * c + normals[i + 2] * s;
            toNormals[i + 1] = normals[i + 1];
            toNormals[i + 2] = -normals[i] * s + normals[i + 2] * c;
        }
        this.onTile.add(other.onTile.length).set(other.onTile.all);
        this.colors.add(other.colors.length).set(other.colors.all);
        this.layers.add(other.layers.length).set(other.layers.all);
        const corners = other.corners.all;
        const toCorners = this.corners.add(corners.length);
        for (let i = 0; i < corners.length; i++) { toCorners[i] = first + corners[i]; }
    }

    /** The finished mesh. `auv` is where each point is on its tile, and `layer` which tile that is. */
    toGeometry(): BufferGeometry {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new Float32BufferAttribute(this.positions.all, 3));
        geometry.setAttribute('normal', new Float32BufferAttribute(this.normals.all, 3));
        geometry.setAttribute('auv', new Float32BufferAttribute(this.onTile.all, 2));
        geometry.setAttribute('color', new Float32BufferAttribute(this.colors.all, 3));
        geometry.setAttribute('layer', new Float32BufferAttribute(this.layers.all, 1));
        // short numbers do for a mesh without too many points
        const Corners = this.positions.length / 3 > 0xFFFF ? Uint32Array : Uint16Array;
        geometry.setIndex(new BufferAttribute(new Corners(this.corners.all), 1));
        geometry.computeBoundingSphere();
        geometry.computeBoundingBox();
        return geometry;
    }
}
