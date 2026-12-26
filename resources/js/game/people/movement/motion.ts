// Everything a walking body remembers from one moment to the next, and the numbers for the moment being posed. It's all made
// at once and then only changed, because everyone in view moves on every frame.
import { type Side, SIDES } from '../skeleton.ts';
import type { Random } from '../../shared/seeded-random.ts';
import { newStride, type Stride } from './running.ts';
import { newSpring, type Spring } from './spring.ts';
import type { Ahead, Walker } from './walker.ts';

/** A place on the ground. */
export interface Flat {
    x: number;
    z: number;
}

/** A foot leaving the ground: where its ankle was, and how it was moving. */
interface LiftOff extends Flat {
    y: number;
    pitch: number;
    yaw: number;
    forwardSpeed: number;
    upSpeed: number;
    pitchSpeed: number;
    /** How far up on the tips of its toes it was. */
    tip: number;
    /** How far in front of the body it was, how far to the body's left, and how it was turned from the way the body faced. */
    ahead: number;
    aside: number;
    turn: number;
}

export interface Foot {
    side: 1 | -1;
    /** Whether it's on the ground, bearing or ready to bear weight. */
    planted: boolean;
    /** Where it stands, or last stood. */
    plant: Flat;
    /** Which way it points, and which way the body faced when it landed. */
    yaw: number;
    base: number;
    /** How it's tilted: below 0 is up on the heel, above 0 up on the ball. */
    pitch: number;
    /** How far it's up on the tips of its toes too, for someone running. */
    tip: number;
    /** How the toes bend against that. */
    toe: number;
    /** Where it is in its step, 0 to 1 from landing to landing, and how far through its time on the ground. */
    phase: number;
    stance: number;
    /** The tilt it's easing toward while planted. */
    wantedPitch: number;
    /** How far its toes were up when it landed. */
    strike: number;
    /** It landed as a runner's does, nearer to the body, so it can't stay down for as long as a walker's. */
    ran: boolean;
    /** How much of its swing is a runner's, 0 to 1. Someone setting off at a run swings their first foot that way at once. */
    mix: number;
    /** While it's planted: how far in front of the body its ankle is, how high, and how fast both are changing. */
    ankle: { ahead: number; height: number; aheadSpeed: number; upSpeed: number };

    /** A runner's foot that let go early: how far behind the swing it still is, and its height and turn. */
    catching: { ahead: Spring; aside: Spring; height: Spring; turn: Spring };

    // ---- in the air
    /** The phase it left the ground at. */
    leftAt: number;
    from: LiftOff;
    /** How far through the swing it is, 0 to 1. Infinite before its first. */
    swing: number;
    /** A little randomness in where it lands, to either side. */
    stray: number;
    /** Where it's going to land, and how. */
    aim: Flat;
    aimYaw: number;
    aimBase: number;
    aimStrike: number;
    /** The way its owner will face when it lands, if they know where they're going. */
    landing: number;
    /** `aimBase` a moment ago in this swing. undefined when it has just begun. */
    lastBase: number | undefined;
    /** For someone who runs: how far it turns in this swing, which can be more than half way round. */
    turnsBy: number;
    /** Where its ankle is now, and which way it points. */
    air: Flat;
    airHeight: number;
    airYaw: number;
    /** How far it has been moved aside to clear the standing leg. */
    clear: Flat;

    /** Where it is from the body: to the left, and forward. */
    local: Flat;
}

export interface Arm {
    /** The angles of the shoulder's swing, the elbow's bend and the wrist's flick. */
    swing: Spring;
    elbow: Spring;
    wrist: Spring;
    /** How far a hard swing throws it out from the body. */
    out: Spring;
}

/** The numbers worked out for the moment being posed, each by one part of the movement for the parts after it. */
export interface Moment {
    dt: number;
    /** The time, with a start of their own for everything that wobbles. */
    time: number;

    // ---- from travel.ts. Speeds and distances are for a person of size 1.
    speed: number;
    speedX: number;
    speedZ: number;
    /** How fast someone who runs is gaining speed, in meters a second each second. */
    gaining: number;
    /** How fast they turned just now, in radians a second. */
    turned: number;
    /** 0 to 1: how big a turn they have still to make, and how much they're moving sideways. */
    turningFar: number;
    sideways: number;

    // ---- from running.ts
    /** 0 walking to 1 running. */
    running: number;

    // ---- from rhythm.ts
    /** The length of their legs against the common leg. */
    legSize: number;
    /** How far one step takes them. */
    stepLength: number;
    /** How big their movements are: about 1 at an ordinary walk, 0 standing. */
    effort: number;
    /** The share of a step each foot spends on the ground. */
    duty: number;
    /** Steps a second, for each foot, and how much turning has quickened them. */
    rate: number;
    haste: number;
    /** How far the toes come up to land, and how far the foot tilts to push off. */
    strike: number;
    pushOff: number;

    // ---- from weight.ts
    /** 0 standing, 1 walking. */
    walking: number;
    /** The share of their weight on each foot. */
    onLeft: number;
    onRight: number;
    breath: number;
    /** How far they lean forward. */
    lean: number;
    /** That, as the chest follows it. */
    chestPitch: number;
}

export interface Motion {
    /** Where the body is on ground of its own, which starts at 0 and is measured for a person of size 1. */
    x: number;
    z: number;
    /** Which way the hips face, and how fast they're turning. */
    facing: number;
    turnSpeed: number;
    /** How much further round they want to face, and where that ends. */
    lead: number;
    facingNext: number;
    /** Where they were in the park at their last pose. */
    seenX: number;
    seenZ: number;

    /** Steps taken so far, for the left foot. The right is half a step behind. */
    phase: number;
    /** Not stepping. */
    standing: boolean;
    /** Stepping round to face another way, or to get the feet back underneath. */
    shuffling: boolean;
    /** The foot they rest on while standing: 1 is the left. */
    restingOn: number;
    /** Seconds until they shift their weight. */
    shiftIn: number;
    feet: Record<Side, Foot>;
    /** 0 to 1, for how much they're hurrying round a turn, and how much of their way is forward. */
    hurry: number;
    forward: number;

    /** Whether they're running, or about to be, and how far they've changed over to that: 0 to 1. */
    runner: boolean;
    changed: number;
    /** Seconds they've been slower than anyone runs, without having stopped running. */
    slowFor: number;
    /** Seconds since something last held them up, and whether it's the same thing again and again, as behind someone slower. */
    heldAgo: number;
    heldAgain: boolean;
    /** Seconds someone walking has been fast enough to run. */
    fastFor: number;
    stride: Stride;
    /** They set off from standing at a run, and haven't quite changed over to it. Their feet are a runner's already. */
    setsOff: boolean;
    /** Someone who runs is taking their first step out of standing, at a walk. */
    firstStep: boolean;
    /** How much their arms run, 0 to 1. A few quick steps at a walk don't bring them up. */
    armsRun: number;
    /** A runner's foot let go early, so the other one has to be quick, and how quick that has made it, 0 to 1. */
    hurries: boolean;
    hurried: number;
    /** How far a runner leans over to their left, in radians, and how hard they drive off, up to 1, or brake, down to -1. */
    roll: Spring;
    driving: Spring;
    /** How far in front of the body a braking foot lands, in meters, as against how far it usually would. */
    reaches: number;

    speed: number;
    speedingUp: Spring;
    turning: Spring;
    slide: Spring;
    tip: Spring;

    /** Where the weight is: 1 is all on the left foot, -1 all on the right. */
    load: Spring;
    /** The hips. Their height is only known once they've been posed. */
    hipsPlaced: boolean;
    hipHeight: Spring;
    hipMiddle: number;
    hipAside: Spring;
    hipDrop: Spring;
    hipTwist: Spring;
    chestTwist: Spring;
    chestRoll: Spring;
    chestPitch: Spring;
    headTurn: Spring;
    headRoll: Spring;
    arms: Record<Side, Arm>;

    /** What a shove has done to the upper body. */
    joltPitch: Spring;
    joltRoll: Spring;
    joltTwist: Spring;
    /** How much the arms fly out, and that as it shows. */
    flail: number;
    flailShown: number;

    now: Moment;
    /** For asking someone where they'll be. */
    ahead: Ahead;
}

const newArm = (): Arm => ({ swing: newSpring(), elbow: newSpring(0.2), wrist: newSpring(), out: newSpring() });

const newFoot = (side: 1 | -1): Foot => ({
    side,
    planted: true,
    plant: { x: 0, z: 0 },
    yaw: 0,
    base: 0,
    pitch: 0,
    tip: 0,
    toe: 0,
    phase: 0,
    stance: 0,
    wantedPitch: 0,
    strike: 0,
    ran: false,
    mix: 0,
    ankle: { ahead: 0, height: 0, aheadSpeed: 0, upSpeed: 0 },
    catching: { ahead: newSpring(), aside: newSpring(), height: newSpring(), turn: newSpring() },
    leftAt: 0,
    from: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, forwardSpeed: 0, upSpeed: 0, pitchSpeed: 0, tip: 0, ahead: 0, aside: 0, turn: 0 },
    swing: Infinity,
    stray: 0,
    aim: { x: 0, z: 0 },
    aimYaw: 0,
    aimBase: 0,
    aimStrike: 0,
    landing: 0,
    lastBase: undefined,
        turnsBy: 0,
    air: { x: 0, z: 0 },
    airHeight: 0,
    airYaw: 0,
    clear: { x: 0, z: 0 },
    local: { x: 0, z: 0 },
});

const newMoment = (): Moment => ({
    dt: 0,
    time: 0,
    speed: 0,
    speedX: 0,
    speedZ: 0,
    gaining: 0,
    turned: 0,
    turningFar: 0,
    sideways: 0,
    running: 0,
    legSize: 0,
    stepLength: 0,
    effort: 0,
    duty: 0,
    rate: 0,
    haste: 0,
    strike: 0,
    pushOff: 0,
    walking: 0,
    onLeft: 0,
    onRight: 0,
    breath: 0,
    lean: 0,
    chestPitch: 0,
});

/** Sets someone's body going from where they are, with their feet at home underneath. */
export function startMotion(walker: Walker, random: Random): Motion {
    const { position, rotation } = walker.mesh;
    const motion: Motion = {
        x: 0,
        z: 0,
        facing: rotation.y,
        turnSpeed: 0,
        lead: 0,
        facingNext: 0,
        seenX: position.x,
        seenZ: position.z,
        phase: walker.phase,
        standing: !(walker.v > 0.1),
        shuffling: false,
        restingOn: random() < 0.5 ? 1 : -1,
        shiftIn: 2 + random() * 6,
        feet: { L: newFoot(1), R: newFoot(-1) },
        hurry: 0,
        forward: 1,
        runner: false,
        changed: 0,
        slowFor: 0,
        heldAgo: Infinity,
        heldAgain: false,
        fastFor: 0,
        stride: newStride(),
        setsOff: false,
        firstStep: false,
        armsRun: 0,
        hurries: false,
        hurried: 0,
        roll: newSpring(),
        driving: newSpring(),
        reaches: 0,
        speed: walker.v,
        speedingUp: newSpring(),
        turning: newSpring(),
        slide: newSpring(),
        tip: newSpring(),
        load: newSpring(),
        hipsPlaced: false,
        hipHeight: newSpring(),
        hipMiddle: 0,
        hipAside: newSpring(),
        hipDrop: newSpring(),
        hipTwist: newSpring(),
        chestTwist: newSpring(),
        chestRoll: newSpring(),
        chestPitch: newSpring(),
        headTurn: newSpring(),
        headRoll: newSpring(),
        arms: { L: newArm(), R: newArm() },
        joltPitch: newSpring(),
        joltRoll: newSpring(),
        joltTwist: newSpring(),
        flail: 0,
        flailShown: 0,
        now: newMoment(),
        ahead: { x: 0, z: 0, h: 0 },
    };
    for (const [name] of SIDES) {
        plantAtHome(walker, motion, name);
    }
    walker.motion = motion;
    return motion;
}

/** Stands a foot under its hip, with the favored one a little in front and turned further out. */
function plantAtHome({ legs, style }: Walker, motion: Motion, name: Side): void {
    const foot = motion.feet[name];
    const favored = foot.side === style.side;
    const aside = legs[name].hipOffset.x + foot.side * 0.006;
    const forward = favored ? 0.045 : -0.035;
    const { x, z, facing } = motion;
    foot.plant.x = x + aside * Math.cos(facing) + forward * Math.sin(facing);
    foot.plant.z = z - aside * Math.sin(facing) + forward * Math.cos(facing);
    foot.yaw = facing + foot.side * (favored ? 0.3 : 0.14);
    foot.base = facing;
}

/** Where a place on the ground is from the body: x to its left, z forward. */
export function fromBody(motion: Motion, place: Flat, out: Flat): Flat {
    const dx = place.x - motion.x;
    const dz = place.z - motion.z;
    const cos = Math.cos(motion.facing);
    const sin = Math.sin(motion.facing);
    out.x = dx * cos - dz * sin;
    out.z = dx * sin + dz * cos;
    return out;
}
