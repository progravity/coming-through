// The player's power walk: an ordinary brisk walk that gets more and more ridiculous with speed, as of someone who would be running
// if that were allowed. Everything here is for walkers told to be `brisk`. For anyone else `power` is 0, which leaves them exactly as they are.
import { clamp, lerp } from '../../shared/math.ts';
import { type Foot, fromBody, type Flat, type Motion } from './motion.ts';
import { easing } from './spring.ts';
import type { Walker } from './walker.ts';

const { hypot, max, min, sqrt } = Math;

/** Steps a second for the common leg: standing, at the brisk walk they set off at, and at top speed. More than this is a blur. */
const STEPS = { least: 1.8, brisk: 2.9, top: 5, most: 5.3 };
/** Those two speeds, in meters a second. */
const PACE = { brisk: 2.5, top: 5.5 };
/** The share of a step each foot is on the ground, at each. Half is the least at which one always is. */
const DUTY = { brisk: 0.58, top: 0.51 };
/** How far the body gets over one planted foot, in legs' lengths. At high speed the foot slips along to keep to that, rather than overstretch. */
const LONGEST_STANCE = 0.97;
/** The furthest in front a foot lands. Further than this they'd have to sink to reach it. */
const LANDS_WITHIN = 0.4;

/** Where a planted foot may be from the body: to its own side, behind and in front. A quick turn brings it along. */
const KEEP_NEAR = { inside: 0.015, outside: 0.24, behind: 0.56, ahead: 0.46, rate: 32 };

/** How far from the hips a foot may be before they stop sinking to reach it. Past this the heel comes up instead, so nobody lunges. */
const SINKS_WITHIN = 0.36;

/** How quickly the exaggeration follows. */
const FOLLOW = 9;

/** What the exaggeration does at 1. Angles are in radians and distances in meters. */
export const POWER = {
    /** Springs follow a quicker beat by being this much stiffer, in radians a second. */
    stiffer: 45,
    hipDrop: 0.25,
    hipSway: 0.065,
    hipTwist: 0.32,
    /** The share of the knee's give that's left, and of the rise and fall. */
    kneeGive: 0.1,
    bob: 0.8,
    lean: 0.09,
    /** The arms: where they swing around, how far to each side of it, and how bent the elbow is. */
    armRest: -0.16,
    armSwing: 0.62,
    /** How far the elbows stick out to the sides, which is what shows from behind. */
    armOut: 0.22,
    elbow: 1.6,
    fist: 0.9,
    /** How much higher the toes are as the heel lands. */
    toesUp: 0.12,
    /** The share of its usual height a foot swings through at, so it skims over the ground rather than kicking up behind. */
    footLift: 0.45,
    /** How far the shoulders tip against the hips. */
    shoulderRoll: 0.07,
};

// Kept between calls only to save making a new one every frame.
const place: Flat = { x: 0, z: 0 };

export function followPower({ brisk, power = 0 }: Walker, motion: Motion): void {
    if (!brisk) { return; }
    motion.power += (power - motion.power) * easing(FOLLOW, motion.now.dt);
    motion.now.power = motion.power;
}

/** How far the legs have gone over to it. They get there sooner than the rest, because half straight just looks like bent knees. */
export const straightLegs = (power: number): number => min(1, 1.8 * power);

const towardTop = (speed: number): number => clamp((speed - PACE.brisk) / (PACE.top - PACE.brisk));

/** Steps a minute. */
export function powerSteps(speed: number, legSize: number): number {
    const steps = speed < PACE.brisk ? lerp(STEPS.least, STEPS.brisk, speed / PACE.brisk) : lerp(STEPS.brisk, STEPS.top, (speed - PACE.brisk) / (PACE.top - PACE.brisk));
    return 60 * min(STEPS.most, steps / sqrt(legSize));
}

/** Turning quickens the steps, but never into a blur. */
export const mostHaste = (stepsAMinute: number): number => max(1, 60 * STEPS.most / stepsAMinute);

export const powerDuty = (speed: number, usual: number): number => min(usual, lerp(DUTY.brisk, DUTY.top, towardTop(speed)));

export const landsWithin = (forward: number, legSize: number): number => min(forward, LANDS_WITHIN * legSize);

export const sinksWithin = (forward: number, legSize: number): number => clamp(forward, -SINKS_WITHIN * legSize, SINKS_WITHIN * legSize);

/** Brings a planted foot along: a little at high speed, and in a quick turn however far it takes to stay under the body. */
export function bringAlong(motion: Motion, foot: Foot): void {
    const { dt, duty, legSize, rate, speedX, speedZ } = motion.now;
    const { plant, side } = foot;
    const over = hypot(speedX, speedZ) * duty / max(rate, 0.1);
    const slip = motion.standing ? 0 : max(0, 1 - LONGEST_STANCE * legSize / max(over, 0.01));
    plant.x += speedX * dt * slip;
    plant.z += speedZ * dt * slip;

    const { x, z } = fromBody(motion, plant, place);
    const share = easing(KEEP_NEAR.rate, dt);
    const aside = (side * clamp(side * x, KEEP_NEAR.inside, KEEP_NEAR.outside) - x) * share;
    const forward = (clamp(z, -KEEP_NEAR.behind * legSize, KEEP_NEAR.ahead * legSize) - z) * share;
    if (!aside && !forward) { return; }
    const c = Math.cos(motion.facing);
    const s = Math.sin(motion.facing);
    plant.x += aside * c + forward * s;
    plant.z += forward * c - aside * s;
}
