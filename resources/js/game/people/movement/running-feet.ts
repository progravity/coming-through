// A runner's feet. A walker's feet go from one place on the ground to the next, but a runner's leg swings from the hip, so while
// it's in the air it goes wherever the body does, however sharply that turns. It lands in front of the body, wherever that is by
// then. A foot on the ground stays where it is, and lets go early when the body has turned or moved too far from it.
import { clamp, lerp, smoothstep, wrapAngle } from '../../shared/math.ts';
import { type Flat, type Foot, fromBody, type Motion } from './motion.ts';
import { newSwing, RUNNING_GAP, RUNNING_TOE_OUT, swingThrough, type Swung } from './running.ts';
import { type Feel, springTo } from './spring.ts';
import { ROLLED } from './swerving.ts';
import { type Ankle, tiltAnkle } from './tilt.ts';
import type { Walker } from './walker.ts';

const { abs, cos, max, sin } = Math;

/** A planted foot lets go once it's turned this far from the way the body faces, in radians, or is this far from it, in meters: past
    the middle, out to its own side, behind and in front. The last two are for the common leg. */
const LETS_GO = { twist: 0.62, across: 0.05, outside: 0.27, behind: 0.7, ahead: 0.5 };
/** How far leaning forward brings the hips forward, in meters for each radian. */
export const HIPS_LEAN = 0.12;

/** A foot that let go early still moves as the ground did, and turns as it did. This is how it catches up with the body. */
const CATCHES_UP: Feel = { frequency: 24, damping: 1 };
const TURNS_BACK: Feel = { frequency: 20, damping: 1 };
/** Letting go before this share of its time on the ground is early. How far through it was is known from the frame before, so what a frame
    adds counts too: at a sprint, that's a seventh of it. */
const EARLY = 0.9;
/** A foot lands turned toward where the body will face halfway through its time on the ground: for so many seconds of the turn, up to an angle. */
const TURNED_IN = { seconds: 0.05, most: 0.45 };
/** By this share of the swing a foot is over the line it lands on. */
const IN_LINE_BY = 0.75;
/** How soon a foot that set off as a runner's swings like a walker's again, if they don't run after all, in seconds. */
const WALKS_AGAIN_IN = 0.15;
/** For finding out how fast a swing sets off, as a share of it. */
const A_LITTLE = 0.02;

// Kept between calls only to save making new ones every frame.
const run = newSwing();
const swung: Swung = { forward: 0, height: 0, pitch: 0 };
const later: Swung = { forward: 0, height: 0, pitch: 0 };
const ankle: Ankle = { y: 0, z: 0 };
const place: Flat = { x: 0, z: 0 };

/** Whether a runner's planted foot can't stay where it is any longer. */
export function mustLetGo(motion: Motion, { plant, side, yaw }: Foot): boolean {
    const { legSize } = motion.now;
    const { x, z } = fromBody(motion, plant, place);
    return abs(wrapAngle(yaw - motion.facing)) > LETS_GO.twist
        || side * x < -LETS_GO.across || side * x > LETS_GO.outside
        || z < -LETS_GO.behind * legSize || z > LETS_GO.ahead * legSize;
}

/** Leaving the ground, notes where the foot is from the body, and what it has to make up for if it's early. */
export function leaveGround(walker: Walker, motion: Motion, foot: Foot): void {
    const { ankle: was, catching, from } = foot;
    const { dt, duty, rate, running, speedX, speedZ, turned } = motion.now;
    const { facing } = motion;
    const { x, z } = fromBody(motion, from, place);
    from.aside = x;
    from.ahead = z;
    from.turn = wrapAngle(from.yaw - facing);
    foot.mix = motion.setsOff ? 1 : running;
    for (const spring of [catching.ahead, catching.aside, catching.height, catching.turn]) {
        spring.x = 0;
        spring.v = 0;
    }
    if (!foot.mix) { return; }
    if (foot.stance + rate * dt / duty > EARLY) {
        // the ankle goes on as it was going, or the knee would kick
        from.ahead = was.ahead + was.aheadSpeed * dt;
        from.y = lerp(from.y, was.height + was.upSpeed * dt, foot.mix);
        return;
    }
    motion.hurries = !motion.setsOff;
    aimSwing(walker, motion, foot, 0);
    swingThrough(motion.stride, walker.legs, run, hipsForward(walker, motion), swung);
    run.done = A_LITTLE;
    run.phase = foot.leftAt + A_LITTLE * (1 - foot.leftAt);
    swingThrough(motion.stride, walker.legs, run, hipsForward(walker, motion), later);
    const perSecond = rate / (A_LITTLE * (1 - foot.leftAt));
    const s = sin(facing);
    const c = cos(facing);
    catching.ahead.v = -(speedX * s + speedZ * c) - (later.forward - swung.forward) * perSecond;
    catching.aside.v = -(speedX * c - speedZ * s);
    catching.height.v = (swung.height - later.height) * perSecond;
    catching.turn.v = -turned;
}

const hipsForward = ({ legs }: Walker, { now }: Motion): number => legs.hipsForward + HIPS_LEAN * now.lean;

/** How far to its own side of the middle a runner's foot lands. Leaning into a turn, both land further out. */
const landsAside = ({ style }: Walker, { roll }: Motion, { side, stray }: Foot): number => (
    side * style.track * RUNNING_GAP + stray + ROLLED.feet * roll.x
);

function aimSwing({ legs }: Walker, { stride }: Motion, { aimStrike, from, leftAt, phase }: Foot, done: number): void {
    const landing = tiltAnkle(-aimStrike, legs.ankleHeight, ankle);
    run.done = done;
    run.phase = done < 1 ? phase : 1;
    run.leftAt = leftAt;
    run.fromForward = from.ahead;
    run.fromHeight = from.y;
    run.fromPitch = from.pitch;
    run.toForward = stride.lands + landing.z;
    run.toHeight = landing.y;
}

/** Where the foot is this far through its swing, in the park, mixed into where a walker's would be. */
export function flyRunning(walker: Walker, motion: Motion, foot: Foot, done: number): void {
    const { facing, now, stride } = motion;
    const { turned } = now;
    const { air, catching, from, mix, side } = foot;
    aimSwing(walker, motion, foot, done);
    swingThrough(stride, walker.legs, run, hipsForward(walker, motion), swung);

    const inLine = smoothstep(0, IN_LINE_BY, done);
    const aside = lerp(from.aside, landsAside(walker, motion, foot), inLine) + catching.aside.x;
    const forward = swung.forward + catching.ahead.x;
    const turn = lerp(from.turn, side * walker.style.toeOut * RUNNING_TOE_OUT + clamp(turned * TURNED_IN.seconds, -TURNED_IN.most, TURNED_IN.most), inLine);
    const way = facing + catching.turn.x;
    const s = sin(way);
    const c = cos(way);
    air.x = lerp(air.x, motion.x + aside * c + forward * s, mix);
    air.z = lerp(air.z, motion.z - aside * s + forward * c, mix);
    foot.airHeight = lerp(foot.airHeight, swung.height + catching.height.x, mix);
    foot.airYaw += wrapAngle(way + turn - foot.airYaw) * mix;
    foot.pitch = lerp(foot.pitch, swung.pitch, mix);
    foot.toe = -(max(0, from.pitch) - from.tip) * (1 - smoothstep(0, 0.35, done));
}

/** Moves on what an early foot still has to make up for, and how much of a runner's it is. */
export function catchUpFoot({ now, setsOff }: Motion, foot: Foot): void {
    const { catching } = foot;
    if (!setsOff) { foot.mix = max(now.running, foot.mix - now.dt / WALKS_AGAIN_IN); }
    springTo(catching.ahead, 0, CATCHES_UP, now.dt);
    springTo(catching.aside, 0, CATCHES_UP, now.dt);
    springTo(catching.height, 0, CATCHES_UP, now.dt);
    springTo(catching.turn, 0, TURNS_BACK, now.dt);
}

/** Puts a runner's foot down in front of where the body is now, a moment after it landed. */
export function landRunning(walker: Walker, motion: Motion, foot: Foot): void {
    const { now } = motion;
    const { rate, speedX, speedZ } = now;
    const { aim, air, clear, mix, plant } = foot;
    air.x = aim.x;
    air.z = aim.z;
    flyRunning(walker, motion, foot, 1);
    const { z: heelFirst } = tiltAnkle(-foot.aimStrike, walker.legs.ankleHeight, ankle);
    const since = foot.phase / rate;
    plant.x = air.x + clear.x - (heelFirst * sin(foot.airYaw) + speedX * since) * mix;
    plant.z = air.z + clear.z - (heelFirst * cos(foot.airYaw) + speedZ * since) * mix;
    foot.yaw = foot.airYaw;
    foot.base = motion.facing;
}
