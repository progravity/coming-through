// What a ride is, and what several of them share. They stand in the background, so the crowd never gets near them.
import type { Vec3 } from '../../shared/vectors.ts';
import { CREAM } from '../palette.ts';
import type { ParkObject } from '../park-object.ts';
import type { ShapeKit } from '../shape-kit.ts';

export interface Ride extends ParkObject {
    /** How much ground it takes up, so that trees keep clear of it. */
    radius: number;
    /** Drifts gently up and down in the air. */
    floats?: boolean;
}

/** A flag on a pole. It's a meter or so tall at a size of 1. */
export function flag(kit: ShapeKit, [x, y, z]: Vec3, color: string, size: number): void {
    kit.tube([[x, y, z], [x, y + 1.1 * size, z]], 0.035 * size, { color: CREAM, steps: 1, sides: 5 });
    kit.sheet((u, v) => [
        x + u * 0.9 * size,
        y + (1.05 - v * 0.45 * (1 - u * 0.7) - u * 0.1) * size,
        z + 0.1 * size * Math.sin(u * 5),
    ], 6, 2, { color });
}
