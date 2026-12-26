// Weight passes from foot to foot, and the hips ride over whichever leg carries it, giving at the knee.
import type { Bone } from 'three';
import { clamp, curve, lerp, smoothstep } from '../../shared/math.ts';
import type { Random } from '../../shared/seeded-random.ts';
import { BONE_INDEX } from '../skeleton.ts';
import { type Foot, fromBody, type Motion } from './motion.ts';
import { hipHeightAt, loadAt, surgeAt, legAhead } from './running.ts';
import { easing, type Feel, springRunning, springTo } from './spring.ts';
import { HIPS_LEAN } from './running-feet.ts';
import { drivenDown, drivenLean, ROLLED } from './swerving.ts';
import { type Ankle, tiltAnkle } from './tilt.ts';
import { joltPitch, joltRoll, joltTwist } from './travel.ts';
import type { Walker } from './walker.ts';

const { abs, cos, max, min, sin, sqrt } = Math;

/** How each thing follows while standing, which is slow and soft, and while walking. */
interface Feels {
    standing: Feel;
    walking: Feel;
}

const LOAD: Feels = { standing: { frequency: 3.2, damping: 1 }, walking: { frequency: 34, damping: 1 } };
const HEIGHT: Feels = { standing: { frequency: 9, damping: 0.85 }, walking: { frequency: 21, damping: 0.85 } };
const ASIDE: Feels = { standing: { frequency: 4, damping: 0.8 }, walking: { frequency: 10, damping: 0.8 } };
const DROP: Feels = { standing: { frequency: 4, damping: 0.62 }, walking: { frequency: 13, damping: 0.62 } };
const TWIST: Feels = { standing: { frequency: 3, damping: 0.8 }, walking: { frequency: 19, damping: 0.8 } };

/** How far the loaded knee gives, through a stance, in radians. */
const kneeGive = curve([[0, 0.07], [0.06, 0.2], [0.14, 0.32], [0.26, 0.2], [0.4, 0.1], [0.5, 0.13], [0.62, 0.5], [0.75, 0.6]]);
const STANDING_KNEE = 0.05;

/** What the hips do in a run: how far they drop on the side of the leg in the air, in radians, and move over the other foot, in meters. */
const RUNNING = { drop: 0.055, aside: 0.012 };

/** How much of their weight someone standing rests on one leg, from 0 for evenly to 1. */
const RESTING_LOAD = 0.72;

// Kept between calls only to save making a new one every frame.
const ankle: Ankle = { y: 0, z: 0 };

/** How far the line from the hips to the neck leans for each radian of `lean`. */
const LEANS_IN_ALL = 0.8;

/** Coming to rest: once both feet are down and under the body, they stop stepping. */
export function comeToRest(motion: Motion, random: Random): void {
    const { L, R } = motion.feet;
    if (motion.standing || motion.now.speed >= 0.1 || motion.shuffling || !L.planted || !R.planted) { return; }
    if (abs(fromBody(motion, L.plant, L.local).z) < 0.1 && abs(fromBody(motion, R.plant, R.local).z) < 0.1) {
        motion.standing = true;
        motion.restingOn = motion.load.x > 0 ? 1 : -1;
        motion.shiftIn = 3 + random() * 6;
    }
}

/** Passes the weight on, and notes where both feet have ended up. */
export function shiftWeight(motion: Motion, random: Random): void {
    const { feet, load, now, standing } = motion;
    springTo(load, standing ? restingLoad(motion, random) : walkingLoad(motion), standing ? LOAD.standing : LOAD.walking, now.dt);
    now.onLeft = clamp(0.5 + load.x / 2);
    now.onRight = 1 - now.onLeft;
    now.walking = smoothstep(0, 0.35, now.speed);
    now.breath = sin(now.time * 1.5);
    for (const foot of [feet.L, feet.R]) {
        fromBody(motion, foot.planted ? foot.plant : foot.air, foot.local);
    }
}

/** People standing shift from one leg to the other now and then, and sometimes stand on both. */
function restingLoad(motion: Motion, random: Random): number {
    motion.shiftIn -= motion.now.dt;
    if (motion.shiftIn < 0) {
        motion.shiftIn = 4 + random() * 8;
        motion.restingOn = random() < 0.8 ? -motion.restingOn : motion.restingOn * 0.15;
    }
    return RESTING_LOAD * motion.restingOn;
}

function walkingLoad({ feet, now, stride }: Motion): number {
    const { phase } = feet.L;
    const { running } = now;
    // only someone walking passes their weight straight from one foot to the other
    const duty = running > 0 ? max(now.duty, 0.55) : now.duty;
    const onLeft = phase < duty ? smoothstep(0, duty - 0.5, phase) * (1 - smoothstep(0.5, duty, phase)) : 0;
    return lerp(onLeft * 2 - 1, loadAt(stride, phase), running);
}

export function moveHips(walker: Walker, motion: Motion, hips: Bone): void {
    const { legs, style } = walker;
    const { L, R } = motion.feet;
    const { hipAside, hipDrop, hipHeight, hipTwist, load, now, standing, stride } = motion;
    const { dt, effort, onLeft, onRight, running, stepLength, walking } = now;

    const wanted = onLeft * hipHeightOver(walker, motion, L) + onRight * hipHeightOver(walker, motion, R);
    if (!motion.hipsPlaced) {
        motion.hipsPlaced = true;
        hipHeight.x = wanted;
        motion.hipMiddle = wanted;
    }
    motion.hipMiddle += (wanted - motion.hipMiddle) * easing(1.6, dt);
    const bobbing = motion.hipMiddle + (wanted - motion.hipMiddle) * lerp(1, clamp(style.bob, 0.8, 1.22), walking);
    springTo(hipHeight, bobbing, standing ? HEIGHT.standing : HEIGHT.walking, dt);

    const overFeet = onLeft * L.local.x + onRight * R.local.x;
    const aside = lerp(overFeet * (standing ? 0.62 : 0.27 + style.sway * 2.6), load.x * RUNNING.aside, running);
    springRunning(hipAside, aside, standing ? ASIDE.standing : ASIDE.walking, dt, running);
    const drop = load.x * lerp(standing ? 0.085 : style.list * 1.15 * min(1, effort), RUNNING.drop * (0.7 + style.list * 5), running);
    springRunning(hipDrop, drop, standing ? DROP.standing : DROP.walking, dt, running);
    // the hips turn with whichever foot is in front
    const twist = standing
        ? 0.05 * motion.restingOn * style.side
        : -style.yaw * 1.25 * clamp((L.local.z - R.local.z) / max(0.3, stepLength), -1.3, 1.3) * min(1, effort);
    springRunning(hipTwist, lerp(twist, -stride.hipTwist * legAhead(stride, L.phase), running), standing ? TWIST.standing : TWIST.walking, dt, running);

    const feetForward = onLeft * L.local.z + onRight * R.local.z;
    let forward = legs.hipsForward + 0.012 * walking * feetForward / max(0.25, stepLength) * -1 - 0.008 * (1 - walking);
    now.lean = style.lean * walking + clamp(motion.speedingUp.x * 0.055, -0.07, 0.09);
    let height = hipHeight.x;
    if (running > 0) {
        now.lean = lerp(now.lean, (stride.lean + style.lean * 0.3) / LEANS_IN_ALL + clamp(motion.speedingUp.x * 0.02, -0.05, 0.03), running);
        height = lerp(height, hipHeightAt(stride, L.phase), running);
        forward = lerp(forward, legs.hipsForward + surgeAt(stride, L.phase), running);
    }
    if (walker.runs) {
        now.lean += drivenLean(motion);
        height -= drivenDown(motion);
    }
    const tip = motion.tip.x;
    const roll = motion.roll.x;
    hips.position.set(hipAside.x + tip * 0.62 + roll * ROLLED.hips, height + (legs.hipsHeight - legs.legTop), forward + now.lean * HIPS_LEAN);
    hips.rotation.set(
        0.035 * walking + now.lean * 0.25 + joltPitch(motion) * 0.3,
        hipTwist.x + joltTwist(motion) * 0.2,
        hipDrop.x + joltRoll(motion) * 0.3 - tip * 0.35 - roll,
        'YXZ',
    );
}

/** How high one leg would hold the hips. */
function hipHeightOver({ legs, style }: Walker, { now, standing }: Motion, foot: Foot): number {
    const { thigh, shin } = legs;
    const effort = min(1, now.effort);
    const bend = standing
        ? STANDING_KNEE
        : kneeGive(min(foot.phase, 0.75)) * (0.55 + 0.45 * effort) * style.push ** 0.5 + style.low * 9 + (1 - min(1, style.bob)) * 0.1;
    const lengthSquared = thigh ** 2 + shin ** 2 + 2 * thigh * shin * cos(bend);
    tiltAnkle(foot.planted ? foot.wantedPitch : 0, legs.ankleHeight, ankle);
    const forward = foot.planted ? foot.local.z + ankle.z : 0;
    return ankle.y + sqrt(max(0.2, lengthSquared - forward * forward - 0.0012));
}

export const hipsBone = ({ bones }: Walker): Bone => bones[BONE_INDEX.hips];
