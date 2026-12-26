// Measures how someone runs or walks at a steady speed, the way a runner on a treadmill is measured from the side.
import type { Vector3 } from 'three';
import type { Side } from '../../../resources/js/game/people/skeleton.ts';
import type { Mover } from './mover.ts';

const { atan2, max, min, PI } = Math;
const degrees = (radians: number) => radians * 180 / PI;

/** Angles in degrees and distances in centimeters. */
export interface Measured {
    stepsAMinute: number;
    /** Shares of a stride, in percent: one foot on the ground, and both off it after each step. */
    onGround: number;
    inAir: number;
    kneeSwinging: number;
    kneeLanding: number;
    kneeLoaded: number;
    kneeLeaving: number;
    thighInFront: number;
    thighBehind: number;
    lean: number;
    hipsRise: number;
    /** How far the ankle lands in front of the hips. */
    landsAhead: number;
    /** The tilt of the foot as it lands: below 0 the heel is first. Its most as it leaves. */
    footLanding: number;
    footLeaving: number;
    /** The hips' height above their lowest: as a foot lands, halfway through its time on the ground, and as it leaves. */
    hips: [landing: number, middle: number, leaving: number];
    elbow: [least: number, most: number];
    /** How far the upper arm swings behind straight down, and in front. */
    arm: [behind: number, front: number];
    /** The hand against the hips: its lowest and highest, and the nearest it gets to the middle of the body. */
    hand: [lowest: number, highest: number, nearest: number];
}

/** How far a joint is bent, from the three places along the limb. 0 is straight. */
export const bend = (a: Vector3, b: Vector3, c: Vector3): number => degrees(b.clone().sub(a).angleTo(c.clone().sub(b)));
/** How far a limb points in front of straight down. */
export const forwardOf = (top: Vector3, bottom: Vector3): number => degrees(atan2(bottom.z - top.z, top.y - bottom.y));

export function measure(mover: Mover, speed: number, seconds = 6): Measured {
    const { frame } = mover;
    mover.go(speed, 4);
    const frames = Math.round(seconds / frame);
    const landings: { knee: number; ahead: number; pitch: number; hips: number }[] = [];
    const leavings: { knee: number; pitch: number; hips: number }[] = [];
    const middles: number[] = [];
    const all = { swinging: 0, front: -99, behind: 99, highest: 0, lowest: 9, elbow: [999, 0], arm: [99, -99], hand: [9, -9, 9] };
    let [ground, air, leaning] = [0, 0, 0];
    const loaded: Record<Side, number> = { L: 0, R: 0 };
    const loads: number[] = [];
    const before: Record<Side, { planted: boolean; knee: number; pitch: number }> = { L: { planted: true, knee: 0, pitch: 0 }, R: { planted: true, knee: 0, pitch: 0 } };
    for (let i = 0; i < frames; i++) {
        const { feet } = mover.step(speed);
        const hips = mover.joint('hips');
        all.highest = max(all.highest, hips.y);
        all.lowest = min(all.lowest, hips.y);
        leaning -= degrees(atan2(hips.z - mover.joint('neck').z, mover.joint('neck').y - hips.y));
        if (!feet.L.planted && !feet.R.planted) { air++; }
        for (const side of ['L', 'R'] as const) {
            const foot = feet[side];
            const [hip, kneeAt, ankle] = [mover.joint(`thigh${side}`), mover.joint(`shin${side}`), mover.joint(`foot${side}`)];
            const knee = bend(hip, kneeAt, ankle);
            const was = before[side];
            if (foot.planted) {
                ground++;
                if (!was.planted) {
                    landings.push({ knee, ahead: ankle.z - hip.z, pitch: foot.pitch, hips: hips.y });
                    loaded[side] = 0;
                }
                if (foot.stance < 0.8) { loaded[side] = max(loaded[side], knee); }
                if (foot.stance > 0.45 && foot.stance < 0.55) { middles.push(hips.y); }
            } else {
                if (was.planted) {
                    leavings.push({ knee: was.knee, pitch: was.pitch, hips: hips.y });
                    if (loaded[side]) { loads.push(loaded[side]); }
                }
                all.swinging = max(all.swinging, knee);
            }
            all.front = max(all.front, forwardOf(hip, kneeAt));
            all.behind = min(all.behind, forwardOf(hip, kneeAt));
            before[side] = { planted: foot.planted, knee, pitch: foot.pitch };
            const [shoulder, elbow, hand] = [mover.joint(`upperArm${side}`), mover.joint(`forearm${side}`), mover.joint(`hand${side}`)];
            const elbowBend = bend(shoulder, elbow, hand);
            all.elbow = [min(all.elbow[0], elbowBend), max(all.elbow[1], elbowBend)];
            const swung = forwardOf(shoulder, elbow);
            all.arm = [min(all.arm[0], swung), max(all.arm[1], swung)];
            const out = (side === 'L' ? 1 : -1) * (hand.x - hips.x);
            all.hand = [min(all.hand[0], hand.y - hips.y), max(all.hand[1], hand.y - hips.y), min(all.hand[2], out)];
        }
    }
    const average = <T>(list: T[], of: (one: T) => number) => list.reduce((sum, one) => sum + of(one), 0) / (list.length || 1);
    const above = (height: number) => (height - all.lowest) * 100;
    return {
        stepsAMinute: landings.length / seconds * 60,
        onGround: ground / 2 / frames * 100,
        inAir: air / 2 / frames * 100,
        kneeSwinging: all.swinging,
        kneeLanding: average(landings, ({ knee }) => knee),
        kneeLoaded: average(loads, (knee) => knee),
        kneeLeaving: average(leavings, ({ knee }) => knee),
        thighInFront: all.front,
        thighBehind: all.behind,
        lean: leaning / frames,
        hipsRise: above(all.highest),
        landsAhead: average(landings, ({ ahead }) => ahead) * 100,
        footLanding: degrees(average(landings, ({ pitch }) => pitch)),
        footLeaving: degrees(average(leavings, ({ pitch }) => pitch)),
        hips: [above(average(landings, ({ hips }) => hips)), above(average(middles, (height) => height)), above(average(leavings, ({ hips }) => hips))],
        elbow: all.elbow as [number, number],
        arm: all.arm as [number, number],
        hand: all.hand.map((far) => far * 100) as [number, number, number],
    };
}
