// What someone does about being bumped, or about a bump beside them, once it has happened. player/bumps.ts decides how
// strongly.
import { exp, hypot } from '../core/dmath.ts';
import type { Gaze } from '../people/movement/walker.ts';
import type { Player } from '../player/player.ts';
import { clamp } from '../shared/math.ts';
import { turnTo } from './attention.ts';
import { type CrowdPerson, type Doing, habitGaze, type Mover } from './person.ts';
import { pushOut, type Solids } from './solids.ts';
import { isPausing } from './tasks.ts';
import { LOOK_AFTER, LOOK_ROUND, PATH, SHOVE, SOLID_BODY } from './tuning.ts';

const { abs, max } = Math;

export interface Reaction {
    /** Seconds since it began. */
    age: number;
    /** How long they look at the player, how long it all lasts, and how much longer they stand still. */
    lookFor: number;
    lasts: number;
    stopFor: number;
    /** Whether they turn to face the player while they stand. */
    faces: boolean;
    /** What their hands do about it, from when to when. */
    act: Doing | null;
    actFrom: number;
    actUntil: number;
    actBegun: boolean;
    actOver: boolean;
    /** Looks round after the player going past on this side, 1 for the left, from this many seconds on, and carries on with everything else. */
    after?: { side: number; from: number };
}

/** Longer than any reaction lasts. */
const NEVER = 9;

/** Only looking round at the player, as someone beside a bump does. */
export const lookRound = (lookFor: number, stopFor: number, lasts: number): Reaction => ({
    age: 0, lookFor, lasts, stopFor, faces: false, act: null, actFrom: NEVER, actUntil: NEVER, actBegun: false, actOver: false,
});

/** Looking round after the player, who only just missed them. Someone on a phone notices late. */
export function lookAfter(side: number, late: boolean): Reaction {
    const from = late ? LOOK_AFTER.late : 0;
    return { ...lookRound(from + LOOK_AFTER.lookFor, 0, from + LOOK_AFTER.lookFor), after: { side, from } };
}

/** The head turns as far as it goes, and the shoulders after it. The player is soon right behind them, so it keeps to the side they went past on. */
function gazeAfter(person: CrowdPerson, side: number, { x, z }: Player): Gaze {
    const round = turnTo(person, x, z) * side;
    const yaw = side * (round < -LOOK_AFTER.pastBehind ? LOOK_AFTER.head : clamp(round, 0, LOOK_AFTER.head));
    return { yaw, pitch: LOOK_ROUND.pitch, shoulders: yaw / LOOK_AFTER.head * LOOK_AFTER.shoulders };
}

export function react(person: CrowdPerson, reaction: Reaction, dt: number, player: Player | null): void {
    reaction.age += dt;
    reaction.stopFor -= dt;
    const { age } = reaction;
    if (reaction.after) {
        const { from, side } = reaction.after;
        if (age > reaction.lasts) {
            person.reaction = null;
            person.gaze = habitGaze(person.habit);
        } else if (player && age >= from) {
            person.gaze = gazeAfter(person, side, player);
        }
        return;
    }
    if (player) {
        const yaw = turnTo(person, player.x, player.z);
        person.gaze = age < reaction.lookFor && abs(yaw) < LOOK_ROUND.most ? { yaw, pitch: LOOK_ROUND.pitch } : null;
    }
    if (reaction.act && age > reaction.actFrom && !reaction.actBegun) {
        reaction.actBegun = true;
        person.act = reaction.act;
    }
    if (age > reaction.actUntil && reaction.actBegun && !reaction.actOver) {
        reaction.actOver = true;
        person.act = null;
    }
    if (age > reaction.lasts) {
        person.reaction = null;
        person.gestureIn = LOOK_ROUND.handsAfter;
        person.gaze = null;
        person.act = isPausing(person) ? null : person.habit;
    }
}

/** Being pushed along, and losing that speed as the feet catch up. Whatever is solid ends it. */
export function slideFromShove(person: Mover, dt: number, solids: Solids): void {
    const speed = hypot(person.kx, person.kz);
    if (speed < SHOVE.over) {
        person.kx = 0;
        person.kz = 0;
        person.pv = undefined;
        return;
    }
    person.x = clamp(person.x + person.kx * dt, -PATH.shovedEdge, PATH.shovedEdge);
    person.z += person.kz * dt;
    const fade = pushOut(person, SOLID_BODY.radius, solids) > 0 ? 0 : exp(-dt * SHOVE.fade);
    person.kx *= fade;
    person.kz *= fade;
    person.pv = max(person.v, speed);
}
