// Arms are two-part pendulums. The opposite leg gives the push; weight and momentum do the rest.
import { Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math.ts';
import { BONE_INDEX, type Side } from '../skeleton.ts';
import type { Motion } from './motion.ts';
import { legAhead } from './running.ts';
import { type Feel, moveSpring, springTo } from './spring.ts';
import { joltPitch } from './travel.ts';
import type { Walker } from './walker.ts';
import { wobble } from './wobble.ts';

const { abs, ceil, max, min, sin } = Math;

/** Arms are light and quick, so they're moved in steps this short. */
const STEPS_PER_SECOND = 120;

const ELBOW: Feel = { frequency: 12, damping: 0.5 };
const WRIST: Feel = { frequency: 13, damping: 0.45 };
const OUT: Feel = { frequency: 8, damping: 0.7 };
/** How much further the player's arms swing at a brisk walk than at a normal one, and those speeds in meters a second. */
const BRISK = { further: 0.18, from: 1.4, to: 2 };
/** Someone who runs brings their arms down as they come to rest, rather than letting them swing out in front of them. */
const COMES_DOWN = { frequency: 13, damping: 0.95, elbow: 14 };
/** The straightest an elbow gets. */
const LEAST_BEND = 0.07;

/** Arms in a run. Angles are in radians: above 0 is forward for the shoulder, and more bent for the elbow. */
const RUNNING = {
    /** What the arm swings around, and how bent the elbow is there. */
    rest: -0.2,
    elbow: 1.6,
    /** How much later the elbow is than the shoulder, as a share of a stride. */
    elbowLate: 0.04,
    /** How far in the upper arms hang, and how far in the hands point: in the middle of the swing, and more in front. */
    inward: 0.03,
    across: 0.08,
    acrossInFront: 0.1,
    /** How far the hands turn so that the thumbs are on top. */
    thumbsUp: 0.5,
    fist: 2.1,
    stiffer: 60,
};

/** How far out from the body the arms are built, in radians. Arms swing as if they had been built hanging straight down. */
const BUILT_OUT = 0.5;

// Kept between calls only to save making new ones every frame.
const FORWARD = new Vector3(0, 0, 1);
const hangDown = new Quaternion();
const hangBack = new Quaternion();

export function swingArm(walker: Walker, motion: Motion, name: Side): void {
    const { bones, brisk, grip, style } = walker;
    const { armsRun: running, now } = motion;
    const { breath, chestPitch, dt, effort, speed, stepLength, time, walking } = now;
    const arm = motion.arms[name];
    const { phase, side } = motion.feet[name];
    const opposite = motion.feet[name === 'L' ? 'R' : 'L'].local;
    const standing = 1 - walking;

    const vary = 1 + 0.22 * wobble(time, 0.8, side * 3) * 0.6 + 0.12 * wobble(time, 0.29, side * 7);
    const far = min(0.52, 0.43 * style.arm * (1 + side * style.armBias * 1.6)) * vary * min(1.1, effort)
        * (brisk ? 1 + BRISK.further * smoothstep(BRISK.from, BRISK.to, speed) : 1);
    const strolls = -(0.03 + 0.26 * style.elbow) * walking + 0.02 * standing + 0.035 * wobble(time, 0.43, 6 + side) * standing;
    let goal = strolls + far * clamp(opposite.z / max(0.34, stepLength) + 0.1, -0.8, 0.62) * walking;
    // someone running swings theirs from the shoulder with the elbows bent, in time with the legs: each goes back as its own leg comes forward
    const { stride } = motion;
    const rest = lerp(strolls, RUNNING.rest, running);
    const back = legAhead(stride, phase);
    const own = 1 + 0.2 * (clamp(style.arm, 0.4, 1.4) - 0.9) + side * style.armBias * 0.5;
    goal = lerp(goal, RUNNING.rest - stride.armSwing * own * back, running);
    const runningBend = RUNNING.elbow + (style.elbow - 0.4) * 0.12 - stride.elbowSwing * legAhead(stride, phase - RUNNING.elbowLate);
    const comesDown = walker.runs && walker.vTo === 0;
    const swings = comesDown ? COMES_DOWN.frequency : 14 - 7 * standing;
    const sways = comesDown ? COMES_DOWN.damping : lerp(0.3, 0.55, walking);
    const thrown = comesDown ? 0 : -motion.speedingUp.x * 6;
    const steps = max(1, ceil(dt * STEPS_PER_SECOND));
    for (let i = 0; i < steps; i++) {
        const before = arm.swing.v;
        const step = dt / steps;
        moveSpring(arm.swing, goal, swings + RUNNING.stiffer * running, lerp(sways, 1, running), step, thrown);
        // the elbow bends as the arm comes forward, and lags behind it
        const forward = clamp((arm.swing.x - rest) / max(0.08, far), -1, 1.2);
        const bend = 0.13 + style.elbow * lerp(0.45, 0.6, walking)
            + far * (0.22 + 1.0 * max(0, forward) ** 1.4 + 0.22 * forward) * walking - 0.06 * walking;
        moveSpring(
            arm.elbow, lerp(bend, runningBend, running), (comesDown ? COMES_DOWN.elbow : ELBOW.frequency) + RUNNING.stiffer * running,
            lerp(comesDown ? COMES_DOWN.damping : ELBOW.damping, 1, running), step, -clamp((arm.swing.v - before) / step, -60, 60) * 0.22 * (1 - running),
        );
        if (arm.elbow.x < LEAST_BEND) {
            arm.elbow.x = LEAST_BEND;
            arm.elbow.v = max(0, arm.elbow.v);
        }
        springTo(arm.wrist, clamp(-(arm.swing.v + arm.elbow.v) * 0.055, -0.4, 0.4) * (1 - 0.6 * running), WRIST, step);
        springTo(arm.out, 0.035 * abs(arm.swing.v) * walking * (1 - 0.85 * running), OUT, step);
    }

    const collarbone = bones[BONE_INDEX[`clav${name}`]];
    const upperArm = bones[BONE_INDEX[`upperArm${name}`]];
    const forearm = bones[BONE_INDEX[`forearm${name}`]];
    const hand = bones[BONE_INDEX[`hand${name}`]];
    const swung = arm.swing.x - rest;
    const flail = motion.flailShown;
    collarbone.rotation.set(0, -side * lerp(0.3, 0.14, running) * swung, side * (0.05 * max(0, swung) * (1 - running)
        + 0.02 * wobble(time, 0.4, side)
        + clamp(motion.hipHeight.v, -0.5, 0.5) * 0.05 * walking * (1 - running)
        + 0.014 * breath * standing));
    // how far in toward the body it hangs, past what the hips and clothes need
    const inward = lerp(0.1, RUNNING.inward, running) - walker.armNeed - 0.35 * style.out * lerp(0.4, 1, walking) - arm.out.x * 0.5 - 0.1 * max(0, -swung)
        + 0.025 * wobble(time, 0.5, 8 + side) - flail * (0.62 + 0.2 * sin(time * 9 + side * 2));
    const chestRolled = motion.chestRoll.x - motion.hipDrop.x;
    upperArm.rotation.set(
        -(arm.swing.x - chestPitch * 0.8 + flail * 0.3 * sin(time * 8 + side) - joltPitch(motion) * 0.5),
        -side * lerp(0.02 + 0.32 * max(-0.12, swung), RUNNING.across + RUNNING.acrossInFront * swung, running),
        -side * inward - chestRolled * 0.1 - motion.chestRoll.x * 0.7,
    );
    forearm.rotation.set(-arm.elbow.x - flail * 0.55, side * (0.05 - 0.1 * max(0, swung)) * (1 - running), 0);
    hand.rotation.set(arm.wrist.x - 0.05, side * RUNNING.thumbsUp * running, -side * (0.05 + 0.22 * arm.wrist.x) + side * 0.03 * wobble(time, 0.9, side * 5));

    hangDown.setFromAxisAngle(FORWARD, -side * BUILT_OUT);
    hangBack.copy(hangDown).invert();
    upperArm.quaternion.multiply(hangDown);
    forearm.quaternion.premultiply(hangBack).multiply(hangDown);
    hand.quaternion.premultiply(hangBack).multiply(hangDown);
    const curl = 0.07 * wobble(time, 0.6, side * 6) + 0.12 * style.idleArm + 0.16 * max(0, swung) + 0.17 + RUNNING.fist * running;
    bones[BONE_INDEX[`fingers${name}`]].quaternion.setFromAxisAngle(grip[name], curl);
}
