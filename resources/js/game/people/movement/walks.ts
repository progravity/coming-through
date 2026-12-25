// Twelve ways of walking. Each person has one, colored by their body type and a little chance.
import { BODY_TYPES } from '../body-types.ts';
import type { Recipe, WalkName } from '../recipe.ts';
import type { Random } from '../../shared/seeded-random.ts';

interface Walk {
    /** How fast they like to go, in meters a second. */
    pace: number;
    /** How long their steps are, against the common step. */
    stride: number;
    /** How far their arms swing. */
    arm: number;
    /** How bent they carry their elbows. */
    elbow: number;
    /** How far the shoulders turn against the hips. */
    yaw: number;
    /** How far the hip drops on the side of the foot in the air. */
    list: number;
    /** How far the chest leans over the standing leg. */
    roll: number;
    /** How much they rise and fall. */
    bob: number;
    /** How high the foot swings, in meters. */
    lift: number;
    /** How bent the knees stay. */
    low: number;
    /** How far the feet turn out. */
    toe: number;
    /** Half the gap between the feet, in meters. */
    track: number;
    /** How far they lean forward. */
    lean: number;
    /** How far the head hangs forward. */
    head: number;
    /** How far out they hold their arms. */
    out: number;
    /** How hard they push off with the back foot. */
    push: number;
}

const COMMON: Walk = {
    pace: 1.2, stride: 1, arm: 0.9, elbow: 0.25, yaw: 0.085, list: 0.045, roll: 0.01, bob: 0.9,
    lift: 0.03, low: 0, toe: 0.12, track: 0.06, lean: 0.03, head: 0.03, out: 0, push: 1,
};

/** What sets each walk apart from the common one. */
export const WALKS: Record<WalkName, Partial<Walk> & { name: string }> = {
    bouncy: { name: 'Bouncy', pace: 1.3, stride: 0.95, arm: 1.15, elbow: 0.42, bob: 1.65, lift: 0.055, push: 1.2, out: 0.1, lean: 0.0, head: -0.03 },
    brisk: { name: 'Brisk', pace: 1.55, stride: 1.1, arm: 1.2, elbow: 0.8, yaw: 0.12, bob: 0.8, track: 0.035, lean: 0.075, head: 0.0, push: 1.15, out: 0.09 },
    stroll: { name: 'Slow stroll', pace: 0.86, stride: 0.88, arm: 0.5, elbow: 0.15, yaw: 0.05, bob: 0.6, lift: 0.018, toe: 0.24, track: 0.075, lean: -0.03, head: 0.02, push: 0.75 },
    sway: { name: 'Swaying', pace: 1.12, stride: 1.0, arm: 0.85, elbow: 0.2, yaw: 0.14, list: 0.115, track: 0.018, toe: 0.08, lean: -0.015 },
    amble: { name: 'Ambling', pace: 1.0, stride: 1.0, arm: 0.85, elbow: 0.22, yaw: 0.095, list: 0.04, roll: 0.006, bob: 0.75, toe: 0.17, track: 0.062, lean: -0.012, head: 0.01, push: 0.9 },
    easy: { name: 'Easy', pace: 1.05, stride: 0.98, arm: 0.8, elbow: 0.2, bob: 0.8 },
    swagger: { name: 'Swagger', pace: 1.08, stride: 1.1, arm: 1.1, elbow: 0.35, yaw: 0.15, roll: 0.028, bob: 1.1, toe: 0.22, track: 0.07, out: 0.1, lean: -0.045, head: -0.04 },
    light: { name: 'Light', pace: 1.28, stride: 0.86, arm: 0.6, elbow: 0.45, yaw: 0.06, bob: 1.25, lift: 0.04, track: 0.025, toe: 0.04, lean: 0.0, head: -0.03 },
    loose: { name: 'Loose-limbed', pace: 1.22, stride: 1.12, arm: 1.5, elbow: 0.1, yaw: 0.12, bob: 1.35, low: 0.012, toe: 0.2, lean: 0.045, head: 0.08 },
    bustle: { name: 'Bustling', pace: 1.32, stride: 0.76, arm: 0.9, elbow: 0.85, yaw: 0.1, list: 0.07, roll: 0.012, bob: 0.7, lift: 0.024, lean: 0.06, out: 0.07 },
    march: { name: 'Upright', pace: 1.38, stride: 1.05, arm: 1.0, elbow: 0.12, yaw: 0.05, list: 0.025, bob: 0.95, toe: 0.05, lean: -0.035, head: -0.05 },
    drift: { name: 'Head-down', pace: 0.98, stride: 0.93, arm: 0.35, elbow: 0.35, yaw: 0.05, bob: 0.55, lift: 0.015, low: 0.008, lean: 0.1, head: 0.2, push: 0.8 },
};

/** One person's own way of walking. The names they share with Walk mean the same. */
export interface Style extends Omit<Walk, 'toe' | 'head'> {
    /** Swings one arm further than the other: above 0, the left. */
    armBias: number;
    /** How far the hips move over the standing foot. */
    sway: number;
    headDown: number;
    toeOut: number;
    /** How far the shoulders tilt to one side. */
    shoulders: number;
    /** The side they favor: 1 is left. */
    side: 1 | -1;
    /** Where their wobbles start, so that no two people move together. */
    seed: number;
    /** Nothing uses this. It's still rolled because every number after it depends on that. */
    lag: number;
    /** How curled their fingers rest, and which of two ways they do some things, 0 to 1. */
    idleArm: number;
}

/** Rolls someone's style. The order of the rolls decides what everyone is like, so it must stay. */
export function rollStyle(random: Random, { walk: name, type }: Pick<Recipe, 'walk' | 'type'>): Style {
    const between = (low: number, high: number) => low + (high - low) * random();
    const aLittle = () => between(0.93, 1.07);
    const walk: Walk = { ...COMMON, ...WALKS[name] };
    const { heavy: weight, sex } = BODY_TYPES[type];
    const female = sex === 'f';
    const heavy = Math.max(0, weight);
    const slim = Math.max(0, -weight);
    return {
        pace: walk.pace * aLittle() * (1 - heavy * 0.35),
        stride: walk.stride * between(0.97, 1.03) * (1 - heavy * 0.3 + slim * 0.2),
        arm: walk.arm * aLittle(),
        armBias: between(-0.14, 0.14),
        elbow: walk.elbow * aLittle(),
        yaw: walk.yaw * aLittle(),
        list: walk.list * aLittle() * (female ? 1.25 : 0.95),
        roll: walk.roll + heavy * 0.03,
        sway: 0.014 + walk.track * 0.1 + heavy * 0.015,
        bob: walk.bob * aLittle(),
        lift: walk.lift,
        low: walk.low,
        push: walk.push,
        lean: walk.lean + between(-0.01, 0.01),
        headDown: walk.head + between(-0.015, 0.015),
        toeOut: walk.toe * aLittle() + heavy * 0.12,
        track: walk.track * (female ? 0.85 : 1) + heavy * 0.07,
        out: walk.out * 0.5 + heavy * 0.1,
        shoulders: between(-0.03, 0.05),
        side: random() < 0.5 ? 1 : -1,
        seed: random() * 100,
        lag: between(0.2, 0.5),
        idleArm: random(),
    };
}
