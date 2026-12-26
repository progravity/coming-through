// Moving someone on by one moment. It works from cause to effect:
// 1. feet are planted on the ground and stay there; each step is aimed at where the body is going to be
// 2. weight passes from foot to foot, and the hips ride over whichever leg carries it, giving at the knee
// 3. spine, shoulders, arms and head are springs and pendulums pushed around by that motion
// Running has its own rules for all three, in running.ts, which are mixed in as someone breaks into a run.
// Starting, stopping, turning and sidestepping need no special animation: they fall out of the same rules.
import type { Random } from '../../shared/seeded-random.ts';
import { swingArm } from './arms.ts';
import { applyGestures } from './gesturing.ts';
import { blink, moveHead } from './head-pose.ts';
import { poseLeg } from './leg-pose.ts';
import { startMotion } from './motion.ts';
import { keepRhythm } from './rhythm.ts';
import { chooseGait } from './running.ts';
import { moveFeet } from './stepping.ts';
import { swerve } from './swerving.ts';
import { feelShoves, leanAside, travel } from './travel.ts';
import { moveTrunk } from './trunk.ts';
import type { Walker } from './walker.ts';
import { comeToRest, hipsBone, moveHips, shiftWeight } from './weight.ts';

/**
 * Moves someone's body on by `dt` seconds, to where their mesh is now. `time` is the clock everyone shares. The random numbers
 * are drawn in the order things happen below, and the crowd draws from the same ones, so that order must stay.
 */
export function posePerson(walker: Walker, dt: number, time: number, random: Random): void {
    if (dt <= 0) { return; }
    const motion = walker.motion ?? startMotion(walker, random);
    const hips = hipsBone(walker);
    motion.now.dt = dt;
    motion.now.time = time + walker.style.seed;

    travel(walker, motion, dt);
    leanAside(motion);
    feelShoves(walker, motion);
    chooseGait(walker, motion);
    swerve(walker, motion);
    keepRhythm(walker, motion);
    moveFeet(walker, motion, random);
    comeToRest(motion, random);
    shiftWeight(motion, random);
    moveHips(walker, motion, hips);
    poseLeg(walker, motion, hips, 'L');
    poseLeg(walker, motion, hips, 'R');
    moveTrunk(walker, motion);
    swingArm(walker, motion, 'L');
    swingArm(walker, motion, 'R');
    moveHead(walker, motion, random);
    blink(walker, dt, random);
    applyGestures(walker, dt, time);
}
