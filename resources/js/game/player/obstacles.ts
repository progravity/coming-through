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

/** Whether someone is in between two solid things close by, rather than beside one or in front of a row of them. */
function isBetween(x: number, z: number, ground: Ground): boolean {
    const { radius, touch } = OBSTACLES;
    let between = false;
    let seen = 0;
    let firstX = 0;
    let firstZ = 0;
    ground.solidsNear(x, z, LOOK, (dx, dz, r) => {
        const distance = hypot(dx, dz) || 1;
        if (distance - r - radius > touch) { return; }
        if (seen === 0) {
            firstX = dx;
            firstZ = dz;
        } else if (firstX * dx + firstZ * dz < 0) {
            between = true;
        }
        seen++;
    });
    return between;
}

/**
 * Given where someone wants to go, the direction they really can: along a wall, or around a bench. Its length is how much of
 * the way is open, and close to 0 means they're going straight into it.
 */
export function wayFrom(x: number, z: number, toX: number, toZ: number, ground: Ground): [x: number, z: number, open: number] {
    const { sideways, wall, wallExtra } = OBSTACLES;
    // in between two things, keeping well away from both would leave nowhere to go: they turn sideways, and only mind what they touch
    const between = isBetween(x, z, ground);
    const radius = between ? sideways : OBSTACLES.radius;
    const touch = between ? OBSTACLES.stuck : OBSTACLES.touch;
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
function overlap(x: number, z: number, radius: number, ground: Ground): number {
    let most = 0;
    ground.solidsNear(x, z, REACH, (dx, dz, r) => {
        most = max(most, r + radius - hypot(dx, dz));
    });
    return most;
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Moves someone wedged against something a little, to whichever side they overlap it least. Never further in. */
function workFree(who: { x: number; z: number }, before: number, radius: number, ground: Ground): void {
    const { x, z } = who;
    let least = before;
    for (const [toX, toZ] of SIDES) {
        const nextX = x + toX * OBSTACLES.unstick;
        const nextZ = z + toZ * OBSTACLES.unstick;
        const over = overlap(nextX, nextZ, radius, ground);
        if (over < least && ground.open(nextX, nextZ)) {
            least = over;
            who.x = nextX;
            who.z = nextZ;
        }
    }
}

/** Moves someone, but never through anything. */
export function advance(who: { x: number; z: number }, dx: number, dz: number, ground: Ground): void {
    const { x: fromX, z: fromZ } = who;
    const radius = isBetween(fromX, fromZ, ground) ? OBSTACLES.sideways : OBSTACLES.radius;
    const before = overlap(fromX, fromZ, radius, ground);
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
        const over = r + radius - distance;
        if (over <= 0 || distance <= 1e-4) { return; }
        const outX = who.x - sx / distance * over;
        const outZ = who.z - sz / distance * over;
        if (ground.open(outX, outZ)) {
            who.x = outX;
            who.z = outZ;
        }
    });
    const now = overlap(who.x, who.z, radius, ground);
    if (now > OBSTACLES.stuck && now >= before - 1e-4) {
        // no room to squeeze past
        who.x = fromX;
        who.z = fromZ;
        if (before > OBSTACLES.stuck) {
            workFree(who, before, radius, ground);
        }
    }
}
