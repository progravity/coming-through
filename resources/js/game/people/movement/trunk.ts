// The trunk is a loose spring on top of the hips: it untwists against them and settles over the standing leg.
import { clamp, lerp, smoothstep } from '../../shared/math.ts';
import { BONE_INDEX } from '../skeleton.ts';
import type { Motion } from './motion.ts';
import { POWER } from './power-walk.ts';
import { type Feel, springTo } from './spring.ts';
import { joltPitch, joltRoll, joltTwist } from './travel.ts';
import type { Walker } from './walker.ts';
import { follow } from './weight.ts';
import { wobble } from './wobble.ts';

const TWIST: Feel = { frequency: 12, damping: 0.6 };
const ROLL: Feel = { frequency: 11, damping: 0.65 };
const PITCH: Feel = { frequency: 9, damping: 0.55 };

export function moveTrunk({ bones, style }: Walker, motion: Motion): void {
    const { chestPitch, chestRoll, chestTwist, headTurn, hipDrop, hipHeight, hipTwist, now, turning } = motion;
    const { breath, dt, lean, time, walking } = now;
    const standing = 1 - walking;

    // turned by a head that's turned far, against the hips, into a turn, and a little by itself while standing
    const twist = headTurn.x * 0.22 * smoothstep(0.35, 0.9, Math.abs(headTurn.x))
        - hipTwist.x * (0.55 + 0.35 * style.arm)
        + turning.x * 0.06
        + clamp(motion.lead, -1, 1) * 0.38
        + 0.035 * wobble(time, 0.31, 2) * standing;
    follow(chestTwist, twist, TWIST, now);
    const roll = -motion.load.x * (0.01 + style.roll * 0.8 + POWER.shoulderRoll * now.power) * walking
        - standing * hipDrop.x * 0.3
        - turning.x * 0.03 * walking
        + style.shoulders * 0.4
        + 0.008 * wobble(time, 0.5, 4);
    follow(chestRoll, roll, ROLL, now);
    // the chest nods as the hips drop and rise under it
    springTo(chestPitch, lean, PITCH, dt, -clamp(hipHeight.v, -0.6, 0.6) * 1.6 * walking);
    now.chestPitch = chestPitch.x + 0.01 * breath * standing;

    // shared between the two bones
    const pitch = now.chestPitch * 0.5;
    const turned = chestTwist.x - hipTwist.x;
    const rolled = (chestRoll.x - hipDrop.x) * 0.5;
    const jolted = joltTwist(motion);
    const knocked = joltRoll(motion) * 0.35;
    const tip = motion.tip.x;
    bones[BONE_INDEX.spine].rotation.set(
        pitch - 0.03 * walking + joltPitch(motion) * 0.4,
        turned * 0.45 + jolted * 0.35,
        rolled + knocked - tip * 0.35,
    );
    bones[BONE_INDEX.chest].rotation.set(
        pitch + 0.012 * breath * lerp(1, 0.5, walking),
        turned * 0.55 + jolted * 0.45,
        rolled + knocked - tip * 0.1,
    );
}
