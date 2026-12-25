// Keeping people out of solid things. The player has rules of their own, in player/obstacles.ts.
import { hypot } from '../core/dmath.ts';
import { clamp } from '../shared/math.ts';
import type { Walkable } from '../places/park/walkable.ts';
import { PATH, RAILING_SIDE } from './tuning.ts';

const { abs, max, min, sign } = Math;

/** What the crowd needs to know about the park. */
export type Solids = Pick<Walkable, 'solidsNear'>;

/** Nothing solid is further than this from someone it touches. */
const REACH = 1.2;
/** Far enough for any overlap. */
const ANY_DISTANCE = 9;
const TRIES = 6;
/** How finely to look for somewhere clear, going in from the edge. */
const INWARD = 0.1;

/** Moves someone out of anything solid, by no more than `most`, and says how far they were into it. */
export function pushOut(who: { x: number; z: number }, radius: number, solids: Solids, most = ANY_DISTANCE): number {
    let deepest = 0;
    solids.solidsNear(who.x, who.z, REACH, (dx, dz, r) => {
        const distance = hypot(dx, dz);
        const overlap = min(most, r + radius - distance);
        if (overlap <= 0 || distance <= 1e-4) { return; }
        const behindIt = abs(who.x) > RAILING_SIDE.from && abs(who.x) > abs(who.x + dx) + RAILING_SIDE.further;
        if (behindIt) {
            // between it and the railings: back toward the path
            who.x -= sign(who.x) * min(overlap, RAILING_SIDE.step);
        } else {
            who.x -= dx / distance * overlap;
            who.z -= dz / distance * overlap;
        }
        deepest = max(deepest, overlap);
    });
    who.x = clamp(who.x, -PATH.edge, PATH.edge);
    return deepest;
}

/** The nearest place to stand with this much space around it. */
export function clearSpot(x: number, z: number, radius: number, solids: Solids): [x: number, z: number] {
    const spot = { x, z };
    for (let i = 0; i < TRIES; i++) {
        if (!pushOut(spot, radius, solids)) { break; }
    }
    return [clamp(spot.x, -PATH.standingEdge, PATH.standingEdge), spot.z];
}

const touches = (solids: Solids, x: number, z: number, radius: number): boolean => {
    let any = false;
    solids.solidsNear(x, z, radius, (dx, dz, r) => { any ||= hypot(dx, dz) < r + radius; });
    return any;
};

/** How far in toward the middle of the path to put people down so that all of them are clear. The middle always is. */
export function inwardFor(solids: Solids, places: readonly (readonly [x: number, z: number])[], radius: number, side: number): number {
    let inward = 0;
    while (inward < PATH.edge && places.some(([x, z]) => touches(solids, x - side * inward, z, radius))) { inward += INWARD; }
    return -side * inward;
}

/** Where to put someone down across the path, as near as can be to x with nothing solid in this much space around them. */
export const clearOf = (solids: Solids, x: number, z: number, radius: number): number => x + inwardFor(solids, [[x, z]], radius, sign(x));
