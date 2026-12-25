// Steering: one small step of someone going where they've been asked to. The same rule moves the player and looks ahead for
// their feet, so the feet always know where the body is going.
import { atan2, cos, exp, sin, wrapAngle } from '../core/dmath.ts';
import type { Movement } from '../crowd/person.ts';
import type { Ahead } from '../people/movement/walker.ts';
import { clamp, lerp, smoothstep, TAU } from '../shared/math.ts';
import { advance, type Ground, wayFrom } from './obstacles.ts';
import { HELD_UP, OBSTACLES, SPEED, TURN, TURN_ROUND } from './tuning.ts';

const { abs, ceil, max, min, sign } = Math;

/** Where someone has been asked to go. */
export interface Wish {
    /** The way to go, and the way the camera faces. */
    heading: number;
    view: number;
    going: boolean;
    /** How fast, in meters a second, and the limit while something holds them up. */
    speed: number;
    limit?: number;
    staggering: boolean;
}

/** What steering changes. */
interface Steered extends Pick<Movement, 'x' | 'z' | 'head' | 'spin'> {
    speed: number;
    slip: number;
}

/** Someone being steered, and where to. */
export interface Steering extends Movement, Steered {
    wish: Wish;
}

/** More than anyone's speed. */
const NO_LIMIT = 9;

export function steer(who: Steered, wish: Wish, dt: number, ground: Ground): void {
    let { heading } = wish;
    /** The share of their speed that what's in the way leaves them. */
    let open = 1;
    if (wish.going) {
        const [x, z, clear] = wayFrom(who.x, who.z, sin(heading), cos(heading), ground);
        if (clear < OBSTACLES.blocked) {
            open = 0;
        } else if (clear < OBSTACLES.clear) {
            heading = atan2(x, z);
            open = lerp(OBSTACLES.slideSpeed, 1, clear);
        }
    }
    const turn = wish.going ? turnTo(heading, who, wish) : 0;
    const far = abs(turn);

    const fastestMoving = lerp(TURN.small, TURN.big, smoothstep(TURN.smallAngle, TURN.bigAngle, far));
    const fastest = lerp(TURN.standing, fastestMoving, clamp(who.speed / TURN.fullSpeed));
    who.spin += clamp(clamp(turn * TURN.gain, -fastest, fastest) - who.spin, -TURN.snap * dt, TURN.snap * dt);
    if (wish.staggering) {
        who.spin *= exp(-dt * TURN.staggerEase);
    }
    who.head = wrapAngle(who.head + who.spin * dt);
    who.slip += (clamp(turn * TURN.slipShare, -TURN.slip, TURN.slip) - who.slip) * (1 - exp(-dt * TURN.slipEase));

    const slower = 1 - TURN.slowerBy * smoothstep(TURN.slowerFrom, TURN.slowerTo, far)
        - TURN.muchSlowerBy * smoothstep(TURN.muchSlowerFrom, TURN.muchSlowerTo, far);
    const wanted = wish.going ? min(wish.limit ?? NO_LIMIT, wish.speed * open) * slower : 0;
    const stopShort = !open || (wish.limit !== undefined && wish.limit < HELD_UP.stopsAt);
    who.speed += clamp(wanted - who.speed, -(stopShort ? SPEED.stopShort : SPEED.slowDown) * dt, SPEED.speedUp * dt);
    const path = who.head + who.slip;
    advance(who, sin(path) * who.speed * dt, cos(path) * who.speed * dt, ground);
}

/** How far to turn to face a heading, and which way round when it's nearly behind them. */
function turnTo(heading: number, { head, spin }: Steered, { view }: Wish): number {
    const { byView, goalWithin, keepOn, keepOnSpin, viewFrom, viewTo } = TURN_ROUND;
    const turn = wrapAngle(heading - head);
    const toView = wrapAngle(view - head);
    if (abs(turn) > byView && abs(toView) > viewFrom && abs(toView) < viewTo && abs(wrapAngle(heading - view)) < goalWithin) {
        // swapping sides turns through straight ahead
        const side = sign(toView);
        return side * (((side * turn) % TAU + TAU) % TAU);
    }
    return abs(turn) > keepOn && abs(spin) > keepOnSpin ? abs(turn) * sign(spin) : turn;
}

/** The longest a shove is still felt in where they'll be, and the steps to look ahead in, in seconds. */
const SHOVE_AHEAD = 0.25;
const LOOK_AHEAD_STEP = 0.03;

/** Where the player's body will be, and which way it will face, `seconds` from now: their feet land there. */
export function lookAhead(player: Steering, seconds: number, out: Ahead, ground: Ground): Ahead {
    const { head, spin, speed, slip, x, z } = player;
    const ghost: Steered = { head, spin, speed, slip, x, z };
    const count = max(1, ceil(seconds / LOOK_AHEAD_STEP));
    for (let i = 0; i < count; i++) { steer(ghost, player.wish, seconds / count, ground); }
    const shoved = min(seconds, SHOVE_AHEAD);
    out.x = ghost.x - x + player.kx * shoved;
    out.z = ghost.z - z + player.kz * shoved;
    out.h = ghost.head;
    return out;
}
