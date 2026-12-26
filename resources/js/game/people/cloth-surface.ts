// Finding where a straight line meets what someone is wearing, for laying straps on it. It gives exactly what three.js's Raycaster
// gives, but can first be told which triangles are anywhere near, so that a strap needn't look through all of them at every stop.
import type { Vec3 } from '../shared/vectors.ts';

export interface Hit {
    distance: number;
    point: Vec3;
}

/** Triangles this close to a flat slice count as in it, in meters. Far more than rounding ever comes to. */
const SLICE = 1e-4;

export class ClothSurface {
    private readonly positions: Float32Array;
    private readonly indices: ArrayLike<number>;
    /** Where each triangle to look through begins in `indices`. */
    private readonly triangles: Int32Array;

    constructor(positions: Float32Array, indices: ArrayLike<number>, triangles = Int32Array.from({ length: indices.length / 3 }, (_, i) => i * 3)) {
        this.positions = positions;
        this.indices = indices;
        this.triangles = triangles;
    }

    /** Only the triangles that a flat slice passes through, given a point on it and the direction it faces. It serves any line in the slice. */
    slice([x, y, z]: Vec3, [facingX, facingY, facingZ]: Vec3): ClothSurface {
        const { indices, positions } = this;
        const offsets = new Float64Array(positions.length / 3);
        for (let i = 0; i < offsets.length; i++) {
            offsets[i] = (positions[i * 3] - x) * facingX + (positions[i * 3 + 1] - y) * facingY + (positions[i * 3 + 2] - z) * facingZ;
        }
        const crossed = this.triangles.filter((i) => {
            const a = offsets[indices[i]];
            const b = offsets[indices[i + 1]];
            const c = offsets[indices[i + 2]];
            return !(a > SLICE && b > SLICE && c > SLICE) && !(a < -SLICE && b < -SLICE && c < -SLICE);
        });
        return new ClothSurface(positions, indices, crossed);
    }

    /** Everywhere a line from a point meets the cloth, from either side, nearest first. */
    hits([fromX, fromY, fromZ]: Vec3, direction: Vec3): Hit[] {
        const { indices, positions, triangles } = this;
        const shrink = 1 / (Math.sqrt(direction[0] * direction[0] + direction[1] * direction[1] + direction[2] * direction[2]) || 1);
        const x = direction[0] * shrink;
        const y = direction[1] * shrink;
        const z = direction[2] * shrink;
        const found: Hit[] = [];
        for (let i = 0; i < triangles.length; i++) {
            const a = indices[triangles[i]] * 3;
            const b = indices[triangles[i] + 1] * 3;
            const c = indices[triangles[i] + 2] * 3;
            const aX = positions[a], aY = positions[a + 1], aZ = positions[a + 2];
            const abX = positions[b] - aX, abY = positions[b + 1] - aY, abZ = positions[b + 2] - aZ;
            const acX = positions[c] - aX, acY = positions[c + 1] - aY, acZ = positions[c + 2] - aZ;
            const normalX = abY * acZ - abZ * acY;
            const normalY = abZ * acX - abX * acZ;
            const normalZ = abX * acY - abY * acX;
            const facing = x * normalX + y * normalY + z * normalZ;
            if (!facing) { continue; }
            const sign = facing > 0 ? 1 : -1;
            const size = facing * sign;
            const offX = fromX - aX, offY = fromY - aY, offZ = fromZ - aZ;
            // how far along two sides of the triangle the line passes. It misses if that's outside of it, or behind the start
            const alongB = sign * (x * (offY * acZ - offZ * acY) + y * (offZ * acX - offX * acZ) + z * (offX * acY - offY * acX));
            if (alongB < 0) { continue; }
            const alongC = sign * (x * (abY * offZ - abZ * offY) + y * (abZ * offX - abX * offZ) + z * (abX * offY - abY * offX));
            if (alongC < 0 || alongB + alongC > size) { continue; }
            const ahead = -sign * (offX * normalX + offY * normalY + offZ * normalZ);
            if (ahead < 0) { continue; }
            const distance = ahead / size;
            const point: Vec3 = [fromX + x * distance, fromY + y * distance, fromZ + z * distance];
            const awayX = fromX - point[0], awayY = fromY - point[1], awayZ = fromZ - point[2];
            found.push({ distance: Math.sqrt(awayX * awayX + awayY * awayY + awayZ * awayZ), point });
        }
        return found.sort((one, other) => one.distance - other.distance);
    }
}
