// The player and what's in the way: walls they slide along, and solid things they go around but never through.
import { hypot } from '../core/dmath.ts';
import type { Walkable } from '../places/park/walkable.ts';
import { OBSTACLES } from './tuning.ts';

const { abs, max, min, sign, sqrt } = Math;

/** What the player needs to know about the park. */
export type Ground = Pick<Walkable, 'open' | 'solidsNear'>;

/** Solid things are looked for this far away, before going there and once there. */
const LOOK = 1;
const REACH = 0.6;

/**
 * Given where someone wants to go, the direction they really can: along a wall, or around a bench. Its length is how much of
 * the way is open, and close to 0 means they're going straight into it.
 */
export function wayFrom(x: number, z: number, toX: number, toZ: number, ground: Ground): [x: number, z: number, open: number] {
    const { radius, touch, wall, wallExtra } = OBSTACLES;
    let goX = toX;
    let goZ = toZ;
    if (goX && !ground.open(x + goX * wall + sign(goX) * wallExtra, z)) { goX = 0; }
    if (goZ && !ground.open(x, z + goZ * wall)) { goZ = 0; }
    if (goX && goZ && !ground.open(x + goX * wall, z + goZ * wall)) {
        // the corner of a patio
        if (abs(goX) > abs(goZ)) {
            goZ = 0;
        } else {
            goX = 0;
        }
    }
    // twice, for a gap between two things
    for (let i = 0; i < 2; i++) {
        ground.solidsNear(x, z, LOOK, (dx, dz, r) => {
            const distance = hypot(dx, dz) || 1;
            if (distance - r - radius > touch) { return; }
            const nx = dx / distance;
            const nz = dz / distance;
            const into = goX * nx + goZ * nz;
            if (into <= 0) { return; }
            goX -= nx * into;
            goZ -= nz * into;
        });
    }
    return [goX, goZ, hypot(goX, goZ)];
}

/** How finely walls ahead are felt for, in meters. */
const FEEL = 0.1;

/**
 * How much room there is to slow down in before something they'd walk straight into, rather than slide along, or null if there's
 * nothing within `far` meters of where they'd stop.
 */
export function roomAhead(x: number, z: number, toX: number, toZ: number, far: number, ground: Ground): number | null {
    const { blocked, radius, stopAway } = OBSTACLES;
    let room = far;
    ground.solidsNear(x, z, far + radius + stopAway.solid, (dx, dz, r) => {
        const ahead = dx * toX + dz * toZ;
        const aside = abs(dx * toZ - dz * toX);
        const reach = r + radius;
        if (ahead > 0 && aside < reach * blocked) {
            room = min(room, ahead - sqrt(reach * reach - aside * aside) - stopAway.solid);
        }
    });
    // a wall runs along the path or across it
    if (min(abs(toX), abs(toZ)) < blocked) {
        for (let felt = FEEL; felt < room + stopAway.wall; felt += FEEL) {
            if (!ground.open(x + toX * felt, z + toZ * felt)) {
                room = felt - FEEL - stopAway.wall;
                break;
            }
        }
    }
    return room < far ? max(0, room) : null;
}

/** How far someone standing here would overlap the nearest thing. */
function overlap(x: number, z: number, ground: Ground): number {
    let most = 0;
    ground.solidsNear(x, z, REACH, (dx, dz, r) => {
        most = max(most, r + OBSTACLES.radius - hypot(dx, dz));
    });
    return most;
}

/** Moves someone, but never through anything. */
export function advance(who: { x: number; z: number }, dx: number, dz: number, ground: Ground): void {
    const { x: fromX, z: fromZ } = who;
    const before = overlap(fromX, fromZ, ground);
    const x = fromX + dx;
    const z = fromZ + dz;
    if (ground.open(x, z)) {
        who.x = x;
        who.z = z;
    } else if (ground.open(x, fromZ)) {
        who.x = x;
    } else if (ground.open(fromX, z)) {
        who.z = z;
    }
    ground.solidsNear(who.x, who.z, REACH, (sx, sz, r) => {
        const distance = hypot(sx, sz);
        const over = r + OBSTACLES.radius - distance;
        if (over <= 0 || distance <= 1e-4) { return; }
        const outX = who.x - sx / distance * over;
        const outZ = who.z - sz / distance * over;
        if (ground.open(outX, outZ)) {
            who.x = outX;
            who.z = outZ;
        }
    });
    const now = overlap(who.x, who.z, ground);
    if (now > OBSTACLES.stuck && now >= before - 1e-4) {
        // no room to squeeze past
        who.x = fromX;
        who.z = fromZ;
        if (before > OBSTACLES.stuck) {
            who.x -= sign(who.x) * OBSTACLES.unstick;
        }
    }
}
