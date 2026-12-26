// The rhythm of walking. People settle on a step length and a step rate together, take quick short steps to turn, and start
// stepping when they're left behind by their own feet.
import { clamp, lerp, smoothstep, wrapAngle } from '../../shared/math.ts';
import { type Foot, fromBody, type Flat, type Motion } from './motion.ts';
import { findStride } from './running.ts';
import { easing } from './spring.ts';
import { brakingOf, landsAhead } from './swerving.ts';
import { findRoom, pivot } from './turning.ts';
import type { Walker } from './walker.ts';
import { wobble } from './wobble.ts';

const { abs, hypot, max, min, sqrt } = Math;

/** The length of the common leg, in meters. */
const COMMON_LEG = 0.82;
/** Step length over step rate, for the common leg. It's nearly the same at any speed. */
const LENGTH_BY_RATE = 0.0066;
/** The player's steps are shorter and quicker by this, easing to the second at a hurry. */
const PLAYER_TEMPO = { walking: 0.75, hurrying: 0.95 };
/** The player's longest step, in the common leg's meters. Faster than that takes them, their steps come quicker instead. */
const PLAYER_LONGEST_STEP = 1.1;
/** Turning quickens the player's steps too, but not past this many a minute, which would be a blur. */
const PLAYER_MOST_STEPS = 318;
/** The fewest steps a minute, however slowly they go. */
const FEWEST_STEPS = 88;
const PLAYER_FEWEST_STEPS = 108;

/** The share of a step each foot spends on the ground, which falls with speed. */
const DUTY = { still: 0.695, perSpeed: 0.066, least: 0.57, most: 0.7 };

/** How far a foot may be from home before a standing person steps, in radians and meters, and how near ends it. */
/** A runner hurries the next step by this much when a foot had to let go early, and takes at least this many strides a second to come to a stop. */
const HURRIES = 1.5;
const HURRIES_IN = 25;
const STOPPING_RATE = 1.75;
/** Where a runner sets off from: the foot that pushes is this far through a step, and the other is already in the air. */
const PUSHES_FROM = 0.13;

const OFF_HOME = { angle: 0.5, distance: 0.15 };
const HOME_AGAIN = 0.62;

// Kept between calls only to save making a new one every frame.
const place: Flat = { x: 0, z: 0 };

export function keepRhythm(walker: Walker, motion: Motion): void {
    const { legs, style, brisk = false } = walker;
    const { now } = motion;
    const { dt, running, speed, time } = now;
    const legSize = legs.reach / COMMON_LEG;
    const tempo = brisk ? lerp(PLAYER_TEMPO.walking, PLAYER_TEMPO.hurrying, clamp((speed - 1.95) / 0.5)) : 1;
    const ratio = LENGTH_BY_RATE * legSize * style.stride ** 2 * tempo;
    const usualLength = sqrt(60 * max(speed, 0) * ratio);
    const shortened = brisk ? min(1, PLAYER_LONGEST_STEP * legSize / max(usualLength, 0.01)) : 1;
    const stepsAMinute = sqrt(60 * max(speed, 0.05) / ratio) / shortened * (1 + 0.025 * wobble(time, 0.7, 1));
    now.legSize = legSize;
    now.stepLength = usualLength * shortened * (1 + 0.03 * wobble(time, 1.1, 3));
    now.effort = clamp(speed / 1.15, 0, 1.25) ** 0.6;
    now.duty = clamp(DUTY.still - DUTY.perSpeed * speed, DUTY.least, DUTY.most);

    const { L, R } = motion.feet;
    const offHome = max(howFarFromHome(walker, motion, L), howFarFromHome(walker, motion, R));
    pivot(walker, motion, L, dt);
    pivot(walker, motion, R, dt);
    now.haste = hasten(walker, motion);
    if (brisk) { now.haste = min(now.haste, max(1, PLAYER_MOST_STEPS / stepsAMinute)); }
    motion.shuffling = offHome > 1 || (motion.shuffling && !motion.standing && offHome > HOME_AGAIN);
    if (motion.standing && (speed > 0.06 || motion.shuffling)) {
        setOff(motion);
    }
    const rate = motion.standing ? 0 : max(stepsAMinute, brisk ? PLAYER_FEWEST_STEPS : FEWEST_STEPS) / 120;
    now.rate = rate * now.haste;
    if (running > 0 || motion.runner) { runInRhythm(walker, motion); }
    if (walker.runs && !motion.standing && speed < 2 && (walker.vTo === 0 || brakingOf(motion) > 0.1)) { now.rate = max(now.rate, STOPPING_RATE); }
    motion.phase += now.rate * dt;

    now.strike = 0.34 * now.effort * lerp(0.25, 1, motion.forward);
    now.pushOff = 0.98 * min(1, now.effort) * style.push * lerp(0.5, 1, motion.forward);
}

/** Mixes in the rhythm of a run. */
function runInRhythm({ legs }: Walker, motion: Motion): void {
    const { now, stride } = motion;
    const { dt, running, time } = now;
    findStride(stride, legs, now.speed);
    stride.lands = landsAhead(motion, stride.lands);
    motion.setsOff &&= motion.runner && running < 1;
    now.duty = lerp(now.duty, stride.duty, motion.setsOff ? 1 : running);
    now.haste = lerp(now.haste, 1, running);
    motion.hurried += (Number(motion.hurries) - motion.hurried) * easing(HURRIES_IN, dt);
    if (motion.standing) { return; }
    const own = stride.rate * (1 + 0.012 * wobble(time, 0.7, 1)) * lerp(1, HURRIES, motion.hurried);
    now.rate = lerp(now.rate, own, motion.runner ? 1 : running);
}

/** How badly a foot needs moving: 1 is enough to start stepping. */
function howFarFromHome({ legs, tread }: Walker, motion: Motion, foot: Foot): number {
    const { x, z } = fromBody(motion, foot.plant, place);
    const hip = legs[foot.side > 0 ? 'L' : 'R'].hipOffset.x;
    const turned = abs(wrapAngle(foot.base - motion.facing - (tread ? 0 : motion.lead)));
    return max(turned / OFF_HOME.angle, hypot(x - hip, z) / OFF_HOME.distance);
}

/** How much quicker they step for a turn, or for feet that have ended up in awkward places. */
function hasten(walker: Walker, motion: Motion): number {
    const { dt, speed, turningFar } = motion.now;
    let strain = max(findRoom(walker, motion), strainOn(motion, motion.feet.L), strainOn(motion, motion.feet.R));
    if (walker.brisk) {
        strain *= 0.2;
    }
    motion.hurry += (max(turningFar, strain) - motion.hurry) * easing(14, dt);
    let turning = 0;
    if (walker.brisk) {
        turning = 0.3 * smoothstep(2.5, 3.4, abs(walker.spin)) * smoothstep(1.2, 0.5, speed);
    } else if (walker.ahead) {
        turning = 0.7 * smoothstep(1.25, 2.3, abs(walker.spin));
    }
    return 1 + 0.5 * motion.hurry + 0.55 * smoothstep(1, 2, abs(motion.lead)) + turning;
}

/** How strained a planted foot is, 0 to 1: across the middle, or too far from the body. */
function strainOn(motion: Motion, foot: Foot): number {
    if (motion.standing || !foot.planted) { return 0; }
    const { legSize, turningFar } = motion.now;
    const { x, z } = fromBody(motion, foot.plant, place);
    const across = smoothstep(0.03, -0.08, foot.side * x);
    const stretched = smoothstep(lerp(0.42, 0.3, turningFar), lerp(0.62, 0.5, turningFar), hypot(x * 1.5, z) / legSize);
    return max(across, stretched);
}

/** Pushes off with the foot that carries less, or the one on the side of the turn. */
function setOff(motion: Motion): void {
    const { duty } = motion.now;
    const { lead } = motion;
    const withLeft = abs(lead) > 0.25 ? lead > 0 : motion.load.x <= 0;
    motion.standing = false;
    if (motion.runner) {
        motion.setsOff = true;
        motion.phase = withLeft ? PUSHES_FROM + 0.5 : PUSHES_FROM;
        return;
    }
    motion.phase = withLeft ? duty - 0.07 : duty - 0.57;
}
