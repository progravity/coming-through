// Where people can go: the solid things they walk around, and where the player may stand.
import { PATIO, WALKABLE } from './layout.ts';
import { shortest, type Side } from './stretch.ts';

/** Something solid, seen from above as a circle. */
export interface Solid {
    x: number;
    z: number;
    r: number;
}

/** The open space outside a restaurant. `width` is from its middle to each end. */
interface Patio {
    side: Side;
    z: number;
    width: number;
}

/** The player's shoulders stay this far inside the ends of a patio. */
const PATIO_MARGIN = 0.24;

export class Walkable {
    readonly solids: Solid[] = [];
    readonly patios: Patio[] = [];

    addSolid(x: number, along: number, r: number): void {
        this.solids.push({ x, z: -along, r });
    }

    addPatio(side: Side, along: number, width: number): void {
        this.patios.push({ side, z: -along, width });
    }

    /** Calls `hit` with the way to each solid thing near a spot, and its radius. */
    solidsNear(x: number, z: number, reach: number, hit: (dx: number, dz: number, r: number) => void): void {
        for (const solid of this.solids) {
            const dz = shortest(solid.z - z);
            if (Math.abs(dz) < reach + solid.r) {
                hit(solid.x - x, dz, solid.r);
            }
        }
    }

    /** Whether the player may stand here: on the path, or a patio. */
    open(x: number, z: number): boolean {
        if (Math.abs(x) <= WALKABLE) { return true; }
        if (Math.abs(x) > PATIO.walkable) { return false; }
        const side = Math.sign(x);
        return this.patios.some((patio) => patio.side === side && Math.abs(shortest(patio.z - z)) <= patio.width - PATIO_MARGIN);
    }
}
