// Steering: one small step of someone going where they've been asked to. The same rule moves the player and looks ahead for
// their feet, so the feet always know where the body is going.
import { atan2, cos, sin, wrapAngle } from '../core/dmath.ts';
import type { Movement } from '../crowd/person.ts';
import type { Ahead } from '../people/movement/walker.ts';
import { clamp, lerp, smoothstep, TAU } from '../shared/math.ts';
import { advance, type Ground, roomAhead, wayFrom } from './obstacles.ts';
import { HELD_UP, OBSTACLES, SPEED, TURN } from './tuning.ts';

const { abs, ceil, max, min, sign, sqrt } = Math;

/** Where someone has been asked to go. */
export interface Wish {
    /** The way to go, also as a direction of length 1, and the way the camera faces. */
    heading: number;
    toX: number;
    toZ: number;
    view: number;
    going: boolean;
    /** How fast, in meters a second, and the limit while something holds them up. */
    speed: number;
    limit?: number;
    /** The share of their turning that whatever affects them leaves. */
    turning: number;
}

/** What steering changes. */
interface Steered extends Pick<Movement, 'x' | 'z' | 'head' | 'spin'> {
    speed: number;
}

/** Someone being steered, and where to. */
export interface Steering extends Movement, Steered {
    wish: Wish;
}

export function steer(who: Steered, wish: Wish, dt: number, ground: Ground): void {
    let turn = 0;
    let wanted = 0;
    let slowDown = SPEED.slowDown;
    if (wish.going) {
        const { heading, toX, toZ } = wish;
        const [x, z, clear] = wayFrom(who.x, who.z, toX, toZ, ground);
        const slides = clear >= OBSTACLES.blocked && clear < OBSTACLES.clear;
        turn = turnTo(slides ? atan2(x, z) : heading, who, wish);
        if (clear >= OBSTACLES.blocked) {
            const inTurn = 1 - TURN.slowerBy * smoothstep(TURN.slowerFrom, TURN.slowerTo, abs(turn));
            const open = slides ? lerp(OBSTACLES.slideSpeed, 1, clear) : 1;
            wanted = min(wish.speed * open * inTurn, wish.limit ?? Infinity, fastestToward(who, toX, toZ, ground));
        }
        if (clear < OBSTACLES.blocked || (wish.limit !== undefined && wish.limit < HELD_UP.stopsAt)) { slowDown = SPEED.stopShort; }
    }
    who.spin = nextSpin(who.spin, turn, wish.turning, dt);
    who.head = wrapAngle(who.head + who.spin * dt);
    who.speed += clamp(wanted - who.speed, -slowDown * dt, SPEED.speedUp * dt);
    advance(who, sin(who.head) * who.speed * dt, cos(who.head) * who.speed * dt, ground);
}

/** How fast they turn next. It builds up in a moment, and ends without ever going past where they're turning to. */
function nextSpin(spin: number, turn: number, share: number, dt: number): number {
    const fastest = TURN.fastest * share;
    const wanted = clamp(turn * TURN.gain, -fastest, fastest);
    const already = spin * wanted > 0 ? abs(spin) : 0;
    return sign(wanted) * min(abs(wanted), already + TURN.snap * dt);
}

/** The fastest they can go and still stop in time for whatever is straight ahead. */
function fastestToward(who: Steered, toX: number, toZ: number, ground: Ground): number {
    const stopping = who.speed * who.speed / (2 * SPEED.slowDown);
    const room = roomAhead(who.x, who.z, toX, toZ, stopping, ground);
    return room === null ? Infinity : sqrt(2 * SPEED.slowDown * room);
}

/** How far to turn to face a heading, and which way round when it's nearly behind them. */
function turnTo(heading: number, { head, spin }: Steered, { view }: Wish): number {
    const turn = wrapAngle(heading - head);
    if (abs(turn) <= TURN.eitherWay) { return turn; }
    // swapping sides turns through straight ahead, where the camera is looking
    const side = sign(spin) || sign(wrapAngle(view - head)) || 1;
    return turn * side > 0 ? turn : turn + side * TAU;
}

/** The longest a shove is still felt in where they'll be, and the steps to look ahead in, in seconds. */
const SHOVE_AHEAD = 0.25;
const LOOK_AHEAD_STEP = 0.03;

/** Where the player's body will be, and which way it will face, `seconds` from now: their feet land there. */
export function lookAhead(player: Steering, seconds: number, out: Ahead, ground: Ground): Ahead {
    const { head, spin, speed, x, z } = player;
    const ghost: Steered = { head, spin, speed, x, z };
    const count = max(1, ceil(seconds / LOOK_AHEAD_STEP));
    for (let i = 0; i < count; i++) { steer(ghost, player.wish, seconds / count, ground); }
    const shoved = min(seconds, SHOVE_AHEAD);
    out.x = ghost.x - x + player.kx * shoved;
    out.z = ghost.z - z + player.kz * shoved;
    out.h = ghost.head;
    return out;
}
