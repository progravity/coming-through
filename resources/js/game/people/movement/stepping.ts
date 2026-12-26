// The feet. They're planted on the ground and stay there, and each step is aimed at where the body is going to be.
import { clamp, lerp, smoothstep, wrapAngle } from '../../shared/math.ts';
import type { Random } from '../../shared/seeded-random.ts';
import { type Flat, type Foot, fromBody, type Moment, type Motion } from './motion.ts';
import { footTilt, newSwing, swingThrough, type Swung, tipToes } from './running.ts';
import { easing } from './spring.ts';
import { type Ankle, tiltAnkle } from './tilt.ts';
import { limitTurn } from './turning.ts';
import type { Walker } from './walker.ts';

const { abs, atan2, cos, hypot, max, min, PI, sin } = Math;

/** How near the player's feet stay to where the body points right now, in meters and radians. */
const PLAYER_REACH = 0.06;
const PLAYER_TOE = 0.4;

/** Where the player's planted foot may be from the body: to its own side, behind and in front. A quick turn brings it along, this quickly. */
const PLAYER_KEEPS = { inside: 0.015, outside: 0.24, behind: 0.64, runningBehind: 0.85, ahead: 0.54, rate: 32 };
/** How far the player's body may go over one planted foot, for the common leg, up to the first speed and from the second. Past that the foot slips. */
const PLAYER_STANCE = { long: 1.25, short: 1, from: 3, to: 4 };

/** How fast a foot in the air can be sent somewhere else, in meters a second: at the end of its swing, and more before. */
const REDIRECT = { late: 1.2, early: 4, player: 1.5 };
/** How fast one can be turned while following a path, in radians a second. */
const REDIRECT_TURN = 11;

/** Runners' feet land nearer to the middle, and straighter: their share of what they'd be walking. */
const RUNNING_GAP = 0.65;
const RUNNING_TOE_OUT = 0.5;
/** How far leaning forward brings the hips forward, in meters for each radian. */
export const HIPS_LEAN = 0.12;

/** Someone slowing from a run to a walk picks a foot up once it's this far behind them, for the common leg. Any later and they'd sink into a lunge. */
const LEFT_BEHIND = 0.55;

/** How fast a runner's foot rolls as it leaves the ground, in radians a second. */
const LAST_ROLL = 14;

/** How much of the body's speed a foot still has when it lands. */
const LANDING_SPEED = 0.16;

// Kept between calls only to save making new ones every frame.
const ankle: Ankle = { y: 0, z: 0 };
const ankleBefore: Ankle = { y: 0, z: 0 };
const spot: Flat = { x: 0, z: 0 };
const place: Flat = { x: 0, z: 0 };
const run = newSwing();
const swung: Swung = { forward: 0, height: 0, pitch: 0 };

/** Moves both feet. The left goes first, so the right already knows where it is. */
export function moveFeet(walker: Walker, motion: Motion, random: Random): void {
    moveFoot(walker, motion, motion.feet.L, motion.feet.R, random);
    moveFoot(walker, motion, motion.feet.R, motion.feet.L, random);
}

function moveFoot(walker: Walker, motion: Motion, foot: Foot, other: Foot, random: Random): void {
    const { duty, legSize, running } = motion.now;
    foot.phase = (((motion.phase + (foot.side > 0 ? 0 : 0.5)) % 1) + 1) % 1;
    // once it's up, a change of speed can't put it down early
    let grounded = foot.phase < (foot.planted ? duty : foot.leftAt);
    if (foot.planted && foot.ran && !motion.runner && fromBody(motion, foot.plant, place).z < -LEFT_BEHIND * legSize) { grounded = false; }
    if (motion.standing || grounded) {
        if (!foot.planted) {
            land(foot);
            foot.ran = running > 0;
        }
        if (walker.brisk) { bringAlong(motion, foot); }
        stand(motion, foot);
        return;
    }
    if (foot.planted) {
        foot.leftAt = foot.phase;
        foot.lastBase = undefined;
        liftOff(walker, motion, foot, random);
    }
    swing(walker, motion, foot, other);
}

function land(foot: Foot): void {
    foot.planted = true;
    foot.plant.x = foot.aim.x + foot.clear.x;
    foot.plant.z = foot.aim.z + foot.clear.z;
    foot.yaw = foot.aimYaw;
    foot.base = foot.aimBase;
    foot.strike = foot.aimStrike;
}

/** Brings the player's planted foot along: at high speed as far as their legs are too short for it, and in a quick turn to stay under the body. */
function bringAlong(motion: Motion, foot: Foot): void {
    const { dt, duty, legSize, rate, running, speed, speedX, speedZ } = motion.now;
    const { plant, side } = foot;
    const { inside, outside, ahead } = PLAYER_KEEPS;
    const behind = lerp(PLAYER_KEEPS.behind, PLAYER_KEEPS.runningBehind, running);
    const longest = lerp(PLAYER_STANCE.long, PLAYER_STANCE.short, smoothstep(PLAYER_STANCE.from, PLAYER_STANCE.to, speed)) * legSize;
    // someone breaking into a run is about to pick the foot up anyway
    const slip = motion.standing || motion.runner ? 0 : (1 - running) * max(0, 1 - longest / max(hypot(speedX, speedZ) * duty / max(rate, 0.1), 0.01));
    plant.x += speedX * dt * slip;
    plant.z += speedZ * dt * slip;

    const { x, z } = fromBody(motion, plant, place);
    const share = easing(PLAYER_KEEPS.rate, dt);
    const aside = (side * clamp(side * x, inside, outside) - x) * share;
    const forward = (clamp(z, -behind * legSize, ahead * legSize) - z) * share;
    if (!aside && !forward) { return; }
    const c = cos(motion.facing);
    const s = sin(motion.facing);
    plant.x += aside * c + forward * s;
    plant.z += forward * c - aside * s;
}

/** On the ground: the toes come down after landing, and the heel comes up to push off. */
function stand(motion: Motion, foot: Foot): void {
    const { duty, pushOff, running } = motion.now;
    foot.stance = motion.standing ? 0.4 : foot.phase / duty;
    foot.tip = 0;
    foot.wantedPitch = 0;
    if (motion.standing) { return; }
    if (foot.stance < 0.17) {
        foot.wantedPitch = -foot.strike * (1 - smoothstep(-0.05, 0.17, foot.stance));
    } else if (foot.stance > 0.5) {
        foot.wantedPitch = pushOff * ((foot.stance - 0.5) / 0.5) ** 2.1;
    }
    if (running > 0) {
        foot.wantedPitch = lerp(foot.wantedPitch, footTilt(motion.stride, foot.stance), running);
        foot.tip = tipToes(foot.stance) * running;
    }
}

/** Leaving the ground: remembers where from, and how it was moving. */
function liftOff({ legs }: Walker, motion: Motion, foot: Foot, random: Random): void {
    const { dt, duty, pushOff, rate, running } = motion.now;
    if (running > 0) {
        // it left partway through this frame, and went on rolling until then
        foot.tip = max(foot.tip, tipToes(1) * running);
        foot.pitch += clamp(footTilt(motion.stride, 1) - foot.pitch, 0, LAST_ROLL * running * dt);
    }
    const { from, pitch, plant, yaw } = foot;
    const now = tiltAnkle(pitch, legs.ankleHeight, ankle, foot.tip);
    const before = tiltAnkle(pitch - 0.02, legs.ankleHeight, ankleBefore, foot.tip);
    const perSecond = 2 * pushOff / (duty * 0.5) * rate / 0.02 * 0.8;
    foot.planted = false;
    from.x = plant.x + now.z * sin(yaw);
    from.z = plant.z + now.z * cos(yaw);
    from.y = now.y;
    from.pitch = pitch;
    from.tip = foot.tip;
    from.yaw = yaw;
    from.forwardSpeed = (now.z - before.z) * perSecond;
    from.upSpeed = (now.y - before.y) * perSecond;
    from.pitchSpeed = 0.02 * perSecond;
    foot.stray = (random() - 0.5) * 0.016;
    from.ahead = fromBody(motion, from, place).z;
    if (running > 0) {
        // the ankle goes on as it was going, or the knee would kick
        const { ahead, aheadSpeed, height, upSpeed } = foot.ankle;
        const further = (ahead + aheadSpeed * dt - from.ahead) * running;
        from.ahead += further;
        from.x += further * sin(motion.facing);
        from.z += further * cos(motion.facing);
        from.y = lerp(from.y, height + upSpeed * dt, running);
    }
}

function swing(walker: Walker, motion: Motion, foot: Foot, other: Foot): void {
    const { rate } = motion.now;
    const done = clamp((foot.phase - foot.leftAt) / (1 - foot.leftAt));
    const secondsLeft = max(0, (1 - done) * (1 - foot.leftAt) / rate);
    const canTurn = 3.6 * secondsLeft + 0.06;
    const turn = clamp(other.planted ? limitTurn(motion, other, motion.lead) : motion.lead, -canTurn, canTurn);
    const facing = motion.facing + turn;

    if (walker.ahead) {
        aimAlongPath(walker, motion, foot, secondsLeft);
    } else {
        aimFromBody(walker, motion, foot, other, turn, secondsLeft);
    }
    moveAim(walker, motion, foot, done);
    faceAim(walker, motion, foot, facing);
    foot.aimStrike = lerp(motion.now.strike, motion.stride.strike, motion.now.running);
    fly(walker, motion, foot, done);
    if (motion.now.running > 0) { flyRunning(walker, motion, foot, done, secondsLeft); }
    clearStandingLeg(walker, motion, foot, other);
}

/** How far a foot lands to the side of where the body will be. Slow steps are wider. */
const halfGap = ({ style }: Walker, { running, speed }: Moment): number => style.track * lerp(1.7, 1, clamp(speed / 0.8)) * lerp(1, RUNNING_GAP, running);

/** How far to the side of the middle a foot lands, wider on a turn. */
const turningGap = ({ style }: Walker, { now, turning }: Motion): number => (
    style.track * (1 + 0.5 * abs(turning.x)) * lerp(1.7, 1, clamp(now.speed / 0.8)) * lerp(1, RUNNING_GAP, now.running)
);

/** How far in front of the body a foot lands. */
function stepForward({ now, stride }: Motion): number {
    const moving = hypot(now.speedX, now.speedZ);
    return lerp((now.stepLength * 0.5 / now.haste - 0.012) * smoothstep(0, 0.3, moving), stride.lands, now.running);
}

/** Aims at where the body will be when this foot lands, going round the bend rather than straight on. */
function aimFromBody(walker: Walker, motion: Motion, foot: Foot, other: Foot, turn: number, secondsLeft: number): void {
    const { duty, legSize, rate, sideways, speedX, speedZ } = motion.now;
    const { side } = foot;
    const halfTurn = turn * 0.5;
    const bodyX = motion.x + (speedX * cos(halfTurn) + speedZ * sin(halfTurn)) * secondsLeft;
    const bodyZ = motion.z + (speedZ * cos(halfTurn) - speedX * sin(halfTurn)) * secondsLeft;
    const c = cos(motion.facing + turn);
    const s = sin(motion.facing + turn);
    const gap = turningGap(walker, motion);
    const course = hypot(speedX, speedZ) > 0.02 ? wrapAngle(atan2(speedX, speedZ) - motion.facing) : 0;

    // in the body's own frame at landing
    let aside = side * gap + foot.stray + clamp(motion.slide.x * (duty - 0.08) / rate * 0.42, -0.22, 0.22);
    const forward = clamp(stepForward(motion) * cos(course), -0.26 * legSize, 0.5 * legSize);
    const standing = other.planted ? other.plant : other.air;
    const otherAside = (standing.x - bodyX) * c - (standing.z - bodyZ) * s;
    const otherForward = (standing.x - bodyX) * s + (standing.z - bodyZ) * c;

    // each foot keeps to its own side
    const between = (min(0.105, gap * 2) + 0.035 * sideways) * (1 - 0.35 * smoothstep(0.2, 0.45, abs(forward - otherForward)));
    aside = side * clamp(max(side * aside, min(side * otherAside, 0.16) + between), min(gap, 0.03), 0.25 * legSize);
    spot.x = bodyX + aside * c + forward * s;
    spot.z = bodyZ - aside * s + forward * c;
}

/** Aims at the path, where the body will pass over it. */
function aimAlongPath(walker: Walker, motion: Motion, foot: Foot, secondsLeft: number): void {
    const { speed } = motion.now;
    const passing = speed > 0.15 ? min(0.36, stepForward(motion) / speed) : 0.2;
    const there = walker.ahead!(secondsLeft + passing, motion.ahead);
    const aside = foot.side * halfGap(walker, motion.now) + foot.stray;
    spot.x = motion.x + there.x / walker.size + aside * cos(there.h);
    spot.z = motion.z + there.z / walker.size - aside * sin(there.h);
    foot.landing = there.h;
    if (walker.brisk) {
        // the player's foot never strays far from where the body is facing right now
        const c = cos(motion.facing);
        const s = sin(motion.facing);
        const dx = spot.x - motion.x;
        const dz = spot.z - motion.z;
        const near = clamp(dx * c - dz * s, aside - PLAYER_REACH, aside + PLAYER_REACH);
        const forward = dx * s + dz * c;
        spot.x = motion.x + near * c + forward * s;
        spot.z = motion.z - near * s + forward * c;
        foot.landing = motion.facing + clamp(wrapAngle(there.h - motion.facing), -PLAYER_TOE, PLAYER_TOE);
    }
}

/** Sends the foot to the new spot, only as fast as a leg could. At the start of a swing it's free to go anywhere. */
function moveAim({ brisk }: Walker, { now }: Motion, foot: Foot, done: number): void {
    const { aim } = foot;
    const begun = done >= foot.swing;
    foot.swing = done;
    if (!begun) {
        aim.x = spot.x;
        aim.z = spot.z;
        return;
    }
    const dx = spot.x - aim.x;
    const dz = spot.z - aim.z;
    const far = hypot(dx, dz);
    const most = ((REDIRECT.late + REDIRECT.early * (1 - done)) * now.dt + now.speed * now.dt * 0.4) * (brisk ? REDIRECT.player : 1);
    const share = far > most ? most / far : 1;
    aim.x += dx * share;
    aim.z += dz * share;
}

/** Points the foot the way its owner will face when it lands, turned out a little. */
function faceAim(walker: Walker, motion: Motion, foot: Foot, facing: number): void {
    if (walker.ahead) {
        const most = REDIRECT_TURN * motion.now.dt;
        foot.aimBase = foot.lastBase === undefined
            ? foot.landing
            : foot.lastBase + clamp(wrapAngle(foot.landing - foot.lastBase), -most, most);
        foot.lastBase = foot.aimBase;
    } else {
        // already turned further round, if there is more of the turn to come
        const rest = wrapAngle((walker.tread ? 0 : motion.facingNext) - facing);
        foot.aimBase = facing + foot.side * clamp(foot.side * rest, -0.3, 0.85);
    }
    foot.aimYaw = foot.aimBase + foot.side * walker.style.toeOut * lerp(1, RUNNING_TOE_OUT, motion.now.running);
}

/** Leaves a at speed `leaving` and reaches b at speed `landing`, as t goes from 0 to 1, without a jerk at either end. */
function glide(t: number, a: number, b: number, leaving: number, landing: number): number {
    const d = b - a;
    const cubed = t * t * t;
    return a + leaving * t + cubed * ((10 * d - 6 * leaving - 4 * landing)
        + t * ((-15 * d + 8 * leaving + 7 * landing) + t * (6 * d - 3 * leaving - 3 * landing)));
}

/** Carries the ankle from where it left the ground to where it's going to land. */
function fly({ legs, style }: Walker, { now }: Motion, foot: Foot, done: number): void {
    const { effort, legSize, rate, speed } = now;
    const strike = foot.aimStrike;
    const { aim, aimYaw, air, from } = foot;
    const seconds = (1 - foot.leftAt) / rate;
    const end = tiltAnkle(-strike, legs.ankleHeight, ankle);
    const s = sin(aimYaw);
    const c = cos(aimYaw);
    const landing = LANDING_SPEED * speed * seconds;
    const lift = (style.lift * 0.8 + 0.004) * lerp(1.1, 1, min(1, effort));
    air.x = glide(done, from.x, aim.x + end.z * s, from.forwardSpeed * sin(from.yaw) * seconds, landing * s);
    air.z = glide(done, from.z, aim.z + end.z * c, from.forwardSpeed * cos(from.yaw) * seconds, landing * c);
    foot.airHeight = glide(done, from.y, end.y, from.upSpeed * seconds, -0.12 * seconds)
        + lift * (sin(PI * done ** 0.8) ** 2)
        + 0.042 * min(1, effort) * legSize * sin(PI * done ** 0.62) ** 2;
    foot.pitch = glide(done, from.pitch, -strike, from.pitchSpeed * seconds * 0.5, 0.3 * seconds);
    foot.airYaw = lerp(from.yaw, from.yaw + wrapAngle(aimYaw - from.yaw), smoothstep(0, 1, done));
    foot.toe = -(max(0, from.pitch) - from.tip) * (1 - smoothstep(0, 0.35, done));
}

/** Mixes in how a leg swings through in a run. */
function flyRunning({ legs }: Walker, motion: Motion, foot: Foot, done: number, secondsLeft: number): void {
    const { facing, now, stride } = motion;
    const { running, speed } = now;
    const { aim, air, from } = foot;
    const s = sin(facing);
    const c = cos(facing);
    // where it left the ground and where it lands, from where the body was and will be
    const landing = tiltAnkle(-foot.aimStrike, legs.ankleHeight, ankle);
    run.done = done;
    run.phase = foot.phase;
    run.leftAt = foot.leftAt;
    run.fromForward = from.ahead;
    run.fromHeight = from.y;
    run.fromPitch = from.pitch;
    run.toForward = (aim.x - motion.x) * s + (aim.z - motion.z) * c + landing.z - speed * secondsLeft;
    run.toHeight = landing.y;
    swingThrough(stride, legs, run, legs.hipsForward + HIPS_LEAN * now.lean, swung);

    const forward = (air.x - motion.x) * s + (air.z - motion.z) * c;
    const further = (swung.forward - forward) * running;
    air.x += further * s;
    air.z += further * c;
    foot.airHeight = lerp(foot.airHeight, swung.height, running);
    foot.pitch = lerp(foot.pitch, swung.pitch, running);
}

/** A swinging foot goes round the standing leg, not through it. */
function clearStandingLeg(walker: Walker, motion: Motion, foot: Foot, other: Foot): void {
    const { sideways, turningFar } = motion.now;
    const { air, clear, side } = foot;
    const c = cos(motion.facing);
    const s = sin(motion.facing);
    const standing = other.planted ? other.plant : other.air;
    const aside = (air.x - standing.x) * c - (air.z - standing.z) * s;
    const forward = (air.x - standing.x) * s + (air.z - standing.z) * c;
    const passing = 1 - smoothstep(0.12, 0.42, abs(forward));
    const needed = min(0.1, turningGap(walker, motion) * 2) * passing + 0.02 * turningFar + 0.045 * sideways * passing;
    const by = max(0, needed - side * aside) * smoothstep(0, 0.3, foot.swing) * side;
    air.x += by * c;
    air.z -= by * s;
    clear.x = by * c;
    clear.z = -by * s;
}
