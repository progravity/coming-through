// Running, which is a motion of its own and not a quick walk. Someone walking always has a foot on the ground, and is highest as
// they pass over it. Someone running is thrown from one foot to the other: lowest with their weight on a leg, and highest in the air.
//
// Everything here follows from where they are in a stride, so it keeps step at any speed. The other parts of the movement mix it
// with the walk by `running`: 0 is walking, 1 is running, and in between is the stride or two it takes to change over. For someone
// who isn't running nothing here is used, which leaves the crowd's walk exactly as it is.
import { clamp, lerp, smoothstep, TAU } from '../../shared/math.ts';
import type { Legs } from './legs.ts';
import type { Motion } from './motion.ts';
import { easing } from './spring.ts';
import type { Walker } from './walker.ts';

const { abs, acos, atan2, cos, hypot, max, PI, sin, sqrt } = Math;

const DEGREES = PI / 180;

/** Faster than this they break into a run, and slower than this they go back to walking, in meters a second. */
export const BREAKS_INTO_RUN = 2.2;
export const BACK_TO_WALK = 1.9;
/** How long changing over takes, in seconds: usually, for someone already far too fast to walk, for someone who has all but stopped,
    for someone coming to rest, and for someone who sets off at once. */
const CHANGES_IN = { moving: 0.6, bolting: 0.4, stopping: 0.25, resting: 0.16, atOnce: 0.13 };
/** Gaining or losing more speed than this, in meters a second each second, is setting off or stopping at once. */
export const AT_ONCE = 5;
/** Someone who means to go on running can be slower than that for this many seconds, in a turn or after a bump, but not slower than this. */
const SLOWED = { seconds: 0.4, least: 0.7 };
/** Someone held up again within the first, in seconds, has to have been fast enough to run for the second before they do. */
const GETS_AWAY = { again: 0.5, fast: 0.12 };

/** Whirling round, faster than the first in radians a second and on the move, takes a few light running steps, even at a walk: a walker's
    foot stays down for too long, and would be dragged. They go on until the turn is slower than the second. */
const WHIRLS = { from: 5, until: 1, least: 0.3 };

/** The arms only come up for a real run: between these speeds, in meters a second, and this quickly. */
const ARMS = { from: 1.4, to: 2.1, ease: 14 };

/** The leg these numbers are for, in meters. Longer legs take longer, slower steps. */
const USUAL_LEG = 0.854;
/** The speeds they're for: the slowest jog, an easy jog, a fast run and running flat out. Past that only the steps change, which have to come quicker. */
const SPEEDS = [2.2, 3, 5.5, 6.5];
const [SLOWEST, JOG] = SPEEDS;
const FLAT_OUT = SPEEDS[SPEEDS.length - 1];

/** What each of these is at those speeds. Everything in between is in between. */
const STRIDE = {
    /** Steps a minute, for both feet. */
    steps: [159, 166, 188, 200],
    /** The share of a stride each foot is on the ground. */
    duty: [0.45, 0.37, 0.28, 0.25],
    /** How far in front of the hips the ankle lands, in meters. */
    lands: [0.19, 0.22, 0.292, 0.3],
    /** How bent the knee is when the body is at its lowest, and how far the hips rise from there. */
    kneeLow: [38 * DEGREES, 41.5 * DEGREES, 38 * DEGREES, 37 * DEGREES],
    rise: [0.05, 0.065, 0.054, 0.05],
    /** How far the toes are up as the foot lands, and the heel as it leaves. */
    strike: [9 * DEGREES, 9 * DEGREES, 6 * DEGREES, 4 * DEGREES],
    pushOff: [58 * DEGREES, 68 * DEGREES, 76 * DEGREES, 77 * DEGREES],
    /** The most the knee folds while the foot swings through, and the highest the thigh comes. */
    kneeFold: [68 * DEGREES, 86 * DEGREES, 106 * DEGREES, 112 * DEGREES],
    thighUp: [25 * DEGREES, 31 * DEGREES, 47 * DEGREES, 52 * DEGREES],
    /** How far the trunk leans forward. */
    lean: [3 * DEGREES, 4 * DEGREES, 7 * DEGREES, 8.5 * DEGREES],
    /** How far the hips turn with the legs. */
    hipTwist: [0.07, 0.08, 0.12, 0.13],
    /** How far an arm swings each way, and how much its elbow opens and closes with that. */
    armSwing: [0.32, 0.46, 0.8, 0.88],
    elbowSwing: [0.14, 0.18, 0.3, 0.33],
} as const;

/** Those numbers for the speed someone is going at now. */
export type Stride = Record<keyof typeof STRIDE, number> & {
    /** Their legs against the usual ones. */
    size: number;
    /** Strides a second. */
    rate: number;
    speed: number;
    /** How high the hips are at their lowest. */
    low: number;
};

const NAMES = Object.keys(STRIDE) as (keyof typeof STRIDE)[];

export const newStride = (): Stride => ({
    ...Object.fromEntries(NAMES.map((name) => [name, STRIDE[name][1]])) as Record<keyof typeof STRIDE, number>,
    size: 1,
    rate: 1,
    speed: JOG,
    low: 0,
});

/** Runners' feet land nearer to the middle, and straighter: their share of what they'd be walking. */
export const RUNNING_GAP = 0.65;
export const RUNNING_TOE_OUT = 0.5;

/** When the hips are lowest, as a share of the time a foot is on the ground. */
const LOWEST = 0.52;
/** Landing slows the body a little and pushing off speeds it up again: how far that moves the hips either way, in meters. */
const SURGE = 0.018;

/** Through the time on the ground: the foot is flat by the first share, and its heel comes up from the second. */
const FLAT_BY = 0.2;
const HEEL_UP_FROM = 0.46;
/** From this share on they also go up on the tips of the toes, by up to this much. */
const TIPS_FROM = 0.72;
const MOST_TIP = 34 * DEGREES;

/** Through the swing: when the knee is most folded and when the thigh is highest. */
const FOLDED_AT = 0.5;
const HIGHEST_AT = 0.72;
/** When the hips and arms have swung furthest, which is about as the other foot leaves the ground. */
const SWUNG_AT = 0.68;
/** The angle of the ankle in mid-swing. Below 0 the toes are held up a little, clear of the ground. */
const HELD_ANKLE = -8 * DEGREES;
/** How fast the thigh swings and the knee bends as the foot leaves and as it lands, in radians a swing. The leg is still on its way
    back when it leaves, and already on its way back again when it lands. */
const LEAVES = { thigh: -0.35, knee: 1.5 };
const LANDS = { thigh: -1.4, knee: 1 };

/** Walking or running, and how far they've changed over from one to the other. */
export function chooseGait(walker: Walker, motion: Motion): void {
    if (!walker.runs) { return; }
    const { dt, gaining, speed } = motion.now;
    motion.runner = runsOn(walker, motion);
    if (motion.runner || motion.changed > 0) {
        const { atOnce, bolting, moving, resting, stopping } = CHANGES_IN;
        const usual = lerp(lerp(walker.vTo === 0 ? resting : stopping, moving, smoothstep(0.6, 1.8, speed)), bolting, smoothstep(3.3, 5, speed));
        const seconds = motion.runner && speed < BREAKS_INTO_RUN * 1.3 && (gaining > AT_ONCE || abs(walker.spin) > WHIRLS.from) ? atOnce : usual;
        motion.changed = clamp(motion.changed + (motion.runner ? dt : -dt) / seconds);
    }
    motion.now.running = smoothstep(0, 1, motion.changed);
    motion.armsRun += (motion.now.running * smoothstep(ARMS.from, ARMS.to, speed) - motion.armsRun) * easing(ARMS.ease, dt);
}

function runsOn({ heldUp = false, size, spin = 0, vTo }: Walker, motion: Motion): boolean {
    const { dt, gaining, speed } = motion.now;
    if (heldUp) {
        motion.heldAgain ||= motion.heldAgo > 0 && motion.heldAgo < GETS_AWAY.again;
        motion.heldAgo = 0;
    } else {
        motion.heldAgo += dt;
        motion.heldAgain &&= motion.heldAgo < GETS_AWAY.again;
    }
    if (vTo !== 0 && speed > WHIRLS.least && abs(spin) > (motion.runner ? WHIRLS.until : WHIRLS.from)) { return true; }
    const goal = vTo === undefined ? speed : vTo / size;
    if (motion.runner) {
        motion.slowFor = speed < BACK_TO_WALK ? motion.slowFor + dt : 0;
        motion.fastFor = 0;
        return speed > BACK_TO_WALK || (!heldUp && goal > BACK_TO_WALK && (gaining > AT_ONCE || (speed > SLOWED.least && motion.slowFor < SLOWED.seconds)));
    }
    motion.slowFor = 0;
    motion.fastFor = speed > BREAKS_INTO_RUN ? motion.fastFor + dt : 0;
    if (motion.heldAgain) { return motion.fastFor > GETS_AWAY.fast; }
    return speed > BREAKS_INTO_RUN || (goal > BREAKS_INTO_RUN && gaining > AT_ONCE);
}

/** Works out the stride for their speed. Someone smaller has to stretch or hurry more for the same speed. */
export function findStride(stride: Stride, legs: Legs, speed: number): void {
    const size = legs.reach / USUAL_LEG;
    const paced = speed / sqrt(size);
    let i = 0;
    while (i < SPEEDS.length - 2 && paced > SPEEDS[i + 1]) { i++; }
    const share = clamp((paced - SPEEDS[i]) / (SPEEDS[i + 1] - SPEEDS[i]));
    for (const name of NAMES) { stride[name] = lerp(STRIDE[name][i], STRIDE[name][i + 1], share); }
    // slower still, as in a turn or up against someone, they hardly leave the spot
    const little = clamp(paced / SLOWEST);
    stride.thighUp *= lerp(0.6, 1, little);
    stride.kneeFold *= lerp(0.7, 1, little);
    stride.lands *= lerp(0.2, 1, little);
    stride.size = size;
    stride.speed = speed;
    stride.rate = stride.steps / 120 / sqrt(size) * max(1, paced / FLAT_OUT);
    stride.lands *= size;
    stride.rise *= size;
    const under = stride.lands - speed * stride.duty * LOWEST / stride.rate;
    stride.low = legs.ankleHeight + sqrt(max(0.1, legLengthAt(legs, stride.kneeLow) ** 2 - under * under));
}

/** The length from hip to ankle with the knee bent this much. */
const legLengthAt = ({ thigh, shin }: Legs, knee: number): number => sqrt(thigh ** 2 + shin ** 2 + 2 * thigh * shin * cos(knee));

/** How high the tops of the legs are at this phase of either foot. */
export const hipHeightAt = ({ duty, low, rise }: Stride, phase: number): number => (
    low + rise * (0.5 - 0.5 * cos(2 * TAU * (phase - duty * LOWEST)))
);

/** How far the hips are in front of where a steady speed would have them. */
export const surgeAt = ({ duty, size }: Stride, phase: number): number => -SURGE * size * sin(2 * TAU * (phase - duty / 2));

/** Which foot has the weight, from 1 for the left to -1 for the right. `phase` is the left foot's. */
export const loadAt = ({ duty }: Stride, phase: number): number => cos(TAU * (phase - duty / 2));

/** The hips and the arms swing with the legs. This is 1 when the leg on this side is furthest forward, and -1 when it's furthest back. */
export const legAhead = ({ duty }: Stride, phase: number): number => cos(TAU * (phase - lerp(duty, 1, SWUNG_AT)));

/** The tilt of a foot on the ground, this far through its time there: it comes down flat, and peels off to the toes. */
export function footTilt({ pushOff, strike }: Stride, stance: number): number {
    if (stance < FLAT_BY) { return -strike * (1 - smoothstep(-0.1, FLAT_BY, stance)); }
    return pushOff * clamp((stance - HEEL_UP_FROM) / (1 - HEEL_UP_FROM)) ** 1.7;
}

/** How far up on the tips of the toes. */
export const tipToes = (stance: number): number => MOST_TIP * clamp((stance - TIPS_FROM) / (1 - TIPS_FROM)) ** 1.6;

/** A leg seen from the side: how far the thigh is in front of straight down, and how bent the knee is. */
interface Bent {
    thigh: number;
    knee: number;
}

/** The bend that puts the ankle this far in front of the hip and below it, or as near as the leg reaches. */
function bendTo({ shin, thigh }: Legs, forward: number, down: number, out: Bent): Bent {
    const length = clamp(hypot(forward, down), 0.3 * (thigh + shin), 0.9985 * (thigh + shin));
    out.knee = acos(clamp((length ** 2 - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1));
    out.thigh = atan2(forward, down) + acos(clamp((thigh ** 2 + length ** 2 - shin ** 2) / (2 * thigh * length), -1, 1));
    return out;
}

/** What a swing starts from, and where it has to end, from the side and from the body. */
export interface Swing {
    /** How far through it is, 0 to 1. */
    done: number;
    /** The foot's phase now and when it left the ground, and its ankle then. */
    phase: number;
    leftAt: number;
    fromForward: number;
    fromHeight: number;
    fromPitch: number;
    /** Where the ankle lands. */
    toForward: number;
    toHeight: number;
}

/** Where a swinging ankle is from the body, how high it is, and how the foot is tilted. */
export interface Swung {
    forward: number;
    height: number;
    pitch: number;
}

export const newSwing = (): Swing => ({
    done: 0, phase: 0, leftAt: 0, fromForward: 0, fromHeight: 0, fromPitch: 0, toForward: 0, toHeight: 0,
});

// Kept between calls only to save making new ones every frame.
const first: Bent = { thigh: 0, knee: 0 };
const last: Bent = { thigh: 0, knee: 0 };

/** From a at speed `leaving` to b at speed `arriving`, as t goes from 0 to 1. */
function ease(t: number, a: number, b: number, leaving: number, arriving: number): number {
    const t2 = t * t;
    const t3 = t2 * t;
    return a * (2 * t3 - 3 * t2 + 1) + leaving * (t3 - 2 * t2 + t) + b * (3 * t2 - 2 * t3) + arriving * (t3 - t2);
}

/** An angle that sets off at one speed, is at its most at `at`, and arrives at another speed. */
function through(done: number, from: number, leaving: number, most: number, at: number, to: number, arriving: number): number {
    return done < at
        ? ease(done / at, from, most, leaving * at, 0)
        : ease((done - at) / (1 - at), most, to, 0, arriving * (1 - at));
}

/**
 * Swings the leg through from the hip: the thigh leads, the shin folds up behind it and then swings out. The foot goes wherever
 * that takes it. It leaves the ground and lands just as the foot on the ground does.
 */
export function swingThrough(stride: Stride, legs: Legs, swing: Swing, hipsForward: number, out: Swung): void {
    const { done, fromForward, fromHeight, fromPitch, leftAt, phase, toForward, toHeight } = swing;
    const hipForward = (at: number) => hipsForward + surgeAt(stride, at);
    bendTo(legs, fromForward - hipForward(leftAt), hipHeightAt(stride, leftAt) - fromHeight, first);
    bendTo(legs, toForward - hipForward(1), hipHeightAt(stride, 1) - toHeight, last);
    const thigh = through(done, first.thigh, LEAVES.thigh, stride.thighUp, HIGHEST_AT, last.thigh, LANDS.thigh);
    const knee = max(0.05, through(done, first.knee, LEAVES.knee, stride.kneeFold, FOLDED_AT, last.knee, LANDS.knee));

    // a leg that couldn't quite reach either end is brought there anyway
    const leaving = 1 - smoothstep(0, 0.4, done);
    const landing = smoothstep(0.6, 1, done);
    const { shin: shinLength, thigh: thighLength } = legs;
    const forwardOf = (bent: Bent) => thighLength * sin(bent.thigh) + shinLength * sin(bent.thigh - bent.knee);
    const downOf = (bent: Bent) => thighLength * cos(bent.thigh) + shinLength * cos(bent.thigh - bent.knee);
    const missedForward = leaving * (fromForward - hipForward(leftAt) - forwardOf(first)) + landing * (toForward - hipForward(1) - forwardOf(last));
    const missedHeight = leaving * (fromHeight - hipHeightAt(stride, leftAt) + downOf(first)) + landing * (toHeight - hipHeightAt(stride, 1) + downOf(last));
    out.forward = hipForward(phase) + thighLength * sin(thigh) + shinLength * sin(thigh - knee) + missedForward;
    out.height = hipHeightAt(stride, phase) - thighLength * cos(thigh) - shinLength * cos(thigh - knee) + missedHeight;

    // the foot goes with the shin
    const leftAnkle = fromPitch - (first.knee - first.thigh);
    const landingAnkle = -stride.strike - (last.knee - last.thigh);
    const ankle = done < 0.5
        ? lerp(leftAnkle, HELD_ANKLE, smoothstep(0, 0.45, done))
        : lerp(HELD_ANKLE, landingAnkle, smoothstep(0.55, 1, done));
    out.pitch = knee - thigh + ankle;
}
