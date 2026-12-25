// Collects triangles into one mesh, so that a whole object, or a whole stretch of park, is a single draw.
import { BufferGeometry, Color, Euler, Float32BufferAttribute, Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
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

export class MeshBuilder {
    /** Makes the simpler version of whatever is built, for far away and for shadows. */
    readonly simple: boolean;
    private positions: number[] = [];
    private normals: number[] = [];
    private onTile: number[] = [];
    private colors: number[] = [];
    private layers: number[] = [];
    private corners: number[] = [];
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
        points.forEach((point, i) => {
            const [r, g, b] = toLinear(typeof color === 'function' ? color(point) : color);
            const light = shade ? shade(point) : 1;
            at.set(...point).applyMatrix4(this.frame);
            this.positions.push(at.x, at.y, at.z);
            at.set(...normals[i]).applyMatrix3(this.normalFrame).normalize();
            this.normals.push(at.x, at.y, at.z);
            this.onTile.push(...onTile[i]);
            // blue fades less than the rest, so shade is cool
            this.colors.push(r * light, g * light, b * (0.35 + 0.65 * light));
            this.layers.push(layer);
        });
        // a mirrored frame turns triangles inside out
        const mirrored = this.frame.determinant() < 0;
        for (let i = 0; i < corners.length; i += 3) {
            const [a, b, c] = [first + corners[i], first + corners[i + 1], first + corners[i + 2]];
            if (mirrored) {
                this.corners.push(a, c, b);
            } else {
                this.corners.push(a, b, c);
            }
        }
    }

    /** Copies in everything from another builder, moved along the ground and turned. */
    append(other: MeshBuilder, x: number, z: number, turn = 0): void {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const first = this.positions.length / 3;
        const { positions, normals } = other;
        for (let i = 0; i < positions.length; i += 3) {
            this.positions.push(positions[i] * c + positions[i + 2] * s + x, positions[i + 1], -positions[i] * s + positions[i + 2] * c + z);
            this.normals.push(normals[i] * c + normals[i + 2] * s, normals[i + 1], -normals[i] * s + normals[i + 2] * c);
        }
        // one at a time: a whole building is too many to pass to push at once
        for (const value of other.onTile) { this.onTile.push(value); }
        for (const value of other.colors) { this.colors.push(value); }
        for (const value of other.layers) { this.layers.push(value); }
        for (const corner of other.corners) { this.corners.push(first + corner); }
    }

    /** The finished mesh. `auv` is where each point is on its tile, and `layer` which tile that is. */
    toGeometry(): BufferGeometry {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
        geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
        geometry.setAttribute('auv', new Float32BufferAttribute(this.onTile, 2));
        geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
        geometry.setAttribute('layer', new Float32BufferAttribute(this.layers, 1));
        geometry.setIndex(this.corners);
        geometry.computeBoundingSphere();
        geometry.computeBoundingBox();
        return geometry;
    }
}
