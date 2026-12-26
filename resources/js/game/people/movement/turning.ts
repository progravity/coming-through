// Turning. `head` is where the person wants to face. The eyes and shoulders go there first; the hips can only turn as far as
// the standing leg lets them, so a big turn is made of steps, each foot landing already pointed further round.
import { clamp, smoothstep, wrapAngle } from '../../shared/math.ts';
import { type Foot, fromBody, type Flat, type Motion } from './motion.ts';
import { easing, moveSpring, newSpring } from './spring.ts';
import type { Walker } from './walker.ts';

const { abs, max, min, sign } = Math;

/** How far the hips turn over a standing foot, toward that foot's side and away from it. */
const TURN_IN = 0.42;
const TURN_OUT = 0.8;
/** How much further they turn over a foot that bears little weight, by its share. */
const LIGHT_FOOT_SLACK = 0.8;
const LIGHT_FOOT = { none: 0.6, all: 0.15 };

/** How quickly the hips follow a heading alone, and one that comes with where the turn will end. */
const FOLLOW = 10.5;
const FOLLOW_KNOWN = 26;
/** The fastest the hips turn, in radians a second. */
const FASTEST_TURN = 4.4;

/** How far a foot can point from the way the body faces before it pivots on its ball, and how quickly it does. */
const MOST_TWIST = 1.02;
const PIVOT_RATE = { crowd: 7, player: 26 };

// Kept between calls only to save making new ones every frame.
const step = newSpring();
const place: Flat = { x: 0, z: 0 };

/** As much of a turn as one standing foot allows. */
export function limitTurn(motion: Motion, foot: Foot, turn: number, slack = 0): number {
    const turned = wrapAngle(motion.facing - foot.base);
    const most = (foot.side > 0 ? TURN_IN : TURN_OUT) + slack - turned;
    const least = -((foot.side > 0 ? TURN_OUT : TURN_IN) + slack) - turned;
    return turn > 0 ? clamp(turn, 0, max(0, most)) : clamp(turn, min(0, least), 0);
}

/** Turns the hips toward where the person wants to face. */
export function turnHips(walker: Walker, motion: Motion, dt: number): void {
    const goal = walker.head ?? walker.mesh.rotation.y;
    let turn = wrapAngle(goal - motion.facing);
    turn = allowedBy(motion, motion.feet.L, turn);
    turn = allowedBy(motion, motion.feet.R, turn);

    const room = turn > 0 ? walker.room.left : walker.room.right;
    const most = FASTEST_TURN * dt * (0.25 + 0.75 * room);
    step.x = 0;
    step.v = motion.turnSpeed;
    moveSpring(step, turn, walker.headTo === undefined ? FOLLOW : FOLLOW_KNOWN, 1, dt);
    motion.turnSpeed = clamp(step.v, -FASTEST_TURN, FASTEST_TURN) * (room < 0.5 ? 0.8 : 1);
    motion.facing = wrapAngle(motion.facing + clamp(step.x, -most, most));
    motion.lead = wrapAngle(goal - motion.facing);
}

function allowedBy(motion: Motion, foot: Foot, turn: number): number {
    if (!foot.planted) { return turn; }
    const share = clamp(0.5 + foot.side * motion.load.x / 2);
    return limitTurn(motion, foot, turn, LIGHT_FOOT_SLACK * (1 - smoothstep(LIGHT_FOOT.all, LIGHT_FOOT.none, share)));
}

/** A planted foot can only twist so far, then it pivots on the ball. */
export function pivot({ brisk }: Walker, motion: Motion, foot: Foot, dt: number): void {
    if (!foot.planted) { return; }
    const twist = wrapAngle(foot.yaw - motion.facing - foot.side * 0.2);
    const over = abs(twist) - MOST_TWIST;
    if (over > 0) {
        const back = sign(twist) * over * easing(brisk ? PIVOT_RATE.player : PIVOT_RATE.crowd, dt);
        foot.yaw -= back;
        foot.base -= back;
    }
}

/**
 * Works out how much room there is to turn each way before the legs would cross, and returns how much the feet are in the
 * way of the turn being made, 0 to 1.
 */
export function findRoom({ room }: Walker, motion: Motion): number {
    room.left = 1;
    room.right = 1;
    if (motion.standing) { return 0; }
    return max(crowding(room, motion, motion.feet.L), crowding(room, motion, motion.feet.R));
}

function crowding(room: Walker['room'], motion: Motion, foot: Foot): number {
    if (!foot.planted) { return 0; }
    const { x, z } = fromBody(motion, foot.plant, place);
    const tight = smoothstep(0.075, -0.01, foot.side * x) * smoothstep(0, 0.1, abs(z));
    if (foot.side * z > 0) {
        room.left = min(room.left, 1 - tight);
    } else {
        room.right = min(room.right, 1 - tight);
    }
    return tight * smoothstep(0.15, 0.6, abs(motion.lead));
}
