// What a runner's body does about quick turns, stops and starts: it leans into a turn, back to brake, and forward to drive off.
import { clamp, smoothstep } from '../../shared/math.ts';
import type { Motion } from './motion.ts';
import { AT_ONCE } from './running.ts';
import { easing, type Feel, springTo } from './spring.ts';
import type { Walker } from './walker.ts';

const { abs, max } = Math;
const DEGREES = Math.PI / 180;

/** The most they lean into a turn, and the turn that takes, as the speed times how fast they turn it. */
const MOST_ROLL = 12 * DEGREES;
const FULL_ROLL = 9;
const ROLL: Feel = { frequency: 13, damping: 1 };
/** Leaning over moves the hips into the turn and the feet out of it, in meters for each radian. */
export const ROLLED = { hips: 0.5, feet: 0.42 };

/** Gaining or losing speed this fast, in meters a second each second, is as hard as they can. */
const HARD = 14;
const DRIVE: Feel = { frequency: 24, damping: 1 };
/** Losing speed while turning faster than this, in radians a second, isn't stopping. */
const TURNING = 3;
/** How far they lean, in radians: back to brake, and forward to drive off. */
const LEANS = { back: 0.2, forward: 0.2 };
/** How much lower braking puts the hips, in meters. */
const SINKS = 0.03;
/** The furthest in front of the body a braking foot lands, for the common leg, and how far past where they'll stop, in meters. */
const BRAKING_FOOT = { ahead: 0.46, past: -0.01 };
/** How quickly that comes and goes. */
const REACHES = 30;

export function swerve({ runs, spin }: Walker, motion: Motion): void {
    if (!runs) { return; }
    const { driving, now, roll } = motion;
    const { dt, gaining, running, speed } = now;
    const most = MOST_ROLL * smoothstep(0.5, 5, speed) * running;
    springTo(roll, clamp(speed * spin / FULL_ROLL, -1, 1) * most, ROLL, dt);
    // a bump does its own knocking about
    const leaveIt = motion.flail > 0 || (gaining < 0 && abs(spin) > TURNING);
    const hard = leaveIt ? 0 : smoothstep(AT_ONCE, HARD, abs(gaining)) * Math.sign(gaining);
    springTo(driving, hard * (motion.runner ? 1 : running), DRIVE, dt);
}

/** How hard they're braking, 0 to 1. */
export const brakingOf = ({ driving }: Motion): number => max(0, -driving.x);

/** How far driving off or braking leans them forward, in radians, and how much it lowers their hips, in meters. */
export const drivenLean = ({ driving: { x } }: Motion): number => x * (x > 0 ? LEANS.forward : LEANS.back);
export const drivenDown = (motion: Motion): number => SINKS * brakingOf(motion);

/** Where the next foot lands in front of the body: a braking one goes to where they'll come to a stop. */
export function landsAhead(motion: Motion, usual: number): number {
    const brakes = brakingOf(motion);
    const { dt, gaining, legSize, speed } = motion.now;
    const stopsIn = speed * speed / (2 * max(AT_ONCE, -gaining));
    const further = brakes && (clamp(stopsIn + BRAKING_FOOT.past, 0, BRAKING_FOOT.ahead * legSize) - usual) * brakes;
    motion.reaches += (further - motion.reaches) * easing(REACHES, dt);
    return usual + motion.reaches;
}
