// Making up for time nobody saw, so that people are always already in the swing of what they're doing.
import type { Random } from '../../shared/seeded-random.ts';
import { startMotion } from './motion.ts';
import { posePerson } from './pose.ts';
import type { Walker } from './walker.ts';

/** How many moments a run-up has, near and far, and how long each is, in seconds. */
const RUN_UP = { near: 28, far: 13, moment: 0.05 };
/** The longest moment to catch up by. */
const CATCH_UP_MOMENT = 0.034;

/** A short run-up, out of sight, along the way they came, before someone is seen for the first time or after a long absence. */
export function runUp(walker: Walker, time: number, random: Random): void {
    const { position } = walker.mesh;
    const { x, z } = position;
    const { hit, headTo, kx, kz, pv, rx, rz } = walker;
    const count = walker.lod > 1 ? RUN_UP.far : RUN_UP.near;
    const walking = !walker.tread && walker.v > 0.02;
    if (walker.motion) {
        walker.phase = walker.motion.phase;
    }

    // the way they came was steady: no shoves, and no turn still to make
    walker.hit = null;
    walker.kx = 0;
    walker.kz = 0;
    walker.pv = undefined;
    if (headTo !== undefined) {
        walker.headTo = walker.head;
    }
    const speedX = walking ? walker.wx ?? Math.sin(walker.head!) * walker.v : 0;
    const speedZ = walking ? walker.wz ?? Math.cos(walker.head!) * walker.v : 0;
    if (walker.ahead) {
        walker.rx = speedX;
        walker.rz = speedZ;
    }

    for (let i = 0; i <= count; i++) {
        const before = (count - i) * RUN_UP.moment;
        position.set(x - speedX * before, position.y, z - speedZ * before);
        if (i === 0) {
            beginStanding(walker, random);
        } else {
            posePerson(walker, RUN_UP.moment, time - before, random);
        }
    }
    position.set(x, position.y, z);
    walker.hit = hit;
    walker.headTo = headTo;
    walker.kx = kx;
    walker.kz = kz;
    walker.pv = pv;
    walker.rx = rx;
    walker.rz = rz;
}

/** Starts afresh. Someone standing already has their weight on one leg. */
function beginStanding(walker: Walker, random: Random): void {
    const motion = startMotion(walker, random);
    if (walker.v < 0.1) {
        motion.load.x = 0.72 * motion.restingOn;
        motion.hipDrop.x = 0.06 * motion.restingOn;
    }
}

/** Out of view for a moment: goes through the steps that were missed, rather than leaping to the end of them. */
export function catchUp(walker: Walker, missed: number, time: number, random: Random): void {
    const { motion, tread } = walker;
    const { position } = walker.mesh;
    const { x, z } = position;
    const fromX = tread ? x : motion!.seenX;
    const fromZ = tread ? z : motion!.seenZ;
    const count = Math.ceil(missed / CATCH_UP_MOMENT);
    const dt = missed / count;
    for (let i = 1; i <= count; i++) {
        position.set(fromX + (x - fromX) * i / count, position.y, fromZ + (z - fromZ) * i / count);
        posePerson(walker, dt, time - (count - i) * dt, random);
    }
    position.set(x, position.y, z);
}
