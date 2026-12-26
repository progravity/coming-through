// The head keeps itself steady in the world, looks where it's about to go, and glances around.
import { clamp, wrapAngle } from '../../shared/math.ts';
import type { Random } from '../../shared/seeded-random.ts';
import { BONE_INDEX } from '../skeleton.ts';
import type { Motion } from './motion.ts';
import { easing, type Feel, springTo } from './spring.ts';
import { joltPitch, joltRoll, joltTwist } from './travel.ts';
import type { Walker } from './walker.ts';
import { wobble } from './wobble.ts';

const TURN: Feel = { frequency: 6.2, damping: 0.85 };
const ROLL: Feel = { frequency: 9, damping: 0.7 };

const { abs } = Math;

/** How long a blink lasts, in seconds. */
const BLINK = 0.13;

export function moveHead(walker: Walker, motion: Motion, random: Random): void {
    const { bones, gaze, style } = walker;
    const { chestRoll, chestTwist, headRoll, headTurn, now, turning } = motion;
    const { chestPitch, dt, lean, running, time, walking } = now;
    glance(walker, walking > 0.5, dt, random);

    springTo(headTurn, lookTo(walker, motion) + clamp(turning.x * 0.55, -0.5, 0.5), TURN, dt);
    walker.nodNow += ((gaze?.pitch ?? walker.nod) + (gaze?.nod || 0) - walker.nodNow) * easing(5, dt);
    springTo(headRoll, chestRoll.x * 0.25 - headTurn.x * 0.05 + 0.025 * wobble(time, 0.36, 11), ROLL, dt);

    // what the chest does is taken off again, and the rest shared between the neck and the head
    const yaw = headTurn.x - chestTwist.x - joltTwist(motion) * 0.8;
    const pitch = style.headDown * walking * (1 - 0.6 * running) + walker.nodNow - chestPitch * 0.85 - 0.035 * walking - joltPitch(motion) * 0.55
        - (lean * 0.25 + chestPitch * 0.15) * running;
    const roll = headRoll.x - chestRoll.x - joltRoll(motion) * 0.5 + motion.tip.x * 0.6;
    bones[BONE_INDEX.neck].rotation.set(pitch * 0.4, yaw * 0.4, roll * 0.5);
    bones[BONE_INDEX.head].rotation.set(pitch * 0.6, yaw * 0.6, roll * 0.5);
}

/** Picks somewhere new to look now and then. People walking look ahead more, and not as far round. */
function glance(walker: Walker, walking: boolean, dt: number, random: Random): void {
    walker.lookIn -= dt;
    if (walker.lookIn >= 0) { return; }
    const ahead = random() < (walking ? 0.5 : 0.25);
    walker.look = ahead ? 0 : (random() * 2 - 1) * (walking ? 0.45 : 0.68);
    walker.nod = (random() - 0.4) * 0.15;
    walker.lookIn = (walking ? 1.6 : 1) + random() * 3.4;
}

/** How far round to look: where they're told to, or else a glance, and round toward where they're turning. */
function lookTo({ gaze, headTo, look, tread }: Walker, motion: Motion): number {
    if (gaze && gaze.yaw != null) {
        const furthest = 1.15 + abs(gaze.shoulders ?? 0);
        return clamp(gaze.yaw, -furthest, furthest);
    }
    const turnEnds = headTo === undefined || tread ? 0 : clamp(wrapAngle(headTo - motion.facing), -0.9, 0.9) * 0.45;
    // someone running looks where they're going
    return look * (1 - 0.85 * motion.now.running) * (gaze?.pitch ? 0.25 : 1) * (1 - motion.now.turningFar) + clamp(motion.lead, -1.3, 1.3) * 0.8 + turnEnds;
}

export function blink(walker: Walker, dt: number, random: Random): void {
    walker.blink -= dt;
    if (walker.blink < -BLINK) {
        walker.blink = 1.5 + random() * 4;
    }
    walker.blinkU.value = walker.blink < 0 ? 1 : 0;
}
