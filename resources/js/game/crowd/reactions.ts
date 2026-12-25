// What someone does about being bumped, or about a bump beside them, once it has happened. player/bumps.ts decides how
// strongly.
import { exp, hypot } from '../core/dmath.ts';
import type { Player } from '../player/player.ts';
import { clamp } from '../shared/math.ts';
import { turnTo } from './attention.ts';
import type { CrowdPerson, Doing, Mover } from './person.ts';
import { LOOK_ROUND, PATH, SHOVE } from './tuning.ts';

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
}

/** Longer than any reaction lasts. */
const NEVER = 9;

/** Only looking round at the player, as someone beside a bump does. */
export const lookRound = (lookFor: number, stopFor: number, lasts: number): Reaction => ({
    age: 0, lookFor, lasts, stopFor, faces: false, act: null, actFrom: NEVER, actUntil: NEVER, actBegun: false, actOver: false,
});

export function react(person: CrowdPerson, reaction: Reaction, dt: number, player: Player | null): void {
    reaction.age += dt;
    reaction.stopFor -= dt;
    const { age } = reaction;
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
        person.act = person.still ? null : person.habit;
    }
}

/** Being pushed along, and losing that speed as the feet catch up. */
export function slideFromShove(person: Mover, dt: number): void {
    const speed = hypot(person.kx, person.kz);
    if (speed < SHOVE.over) {
        person.kx = 0;
        person.kz = 0;
        person.pv = undefined;
        return;
    }
    person.x = clamp(person.x + person.kx * dt, -PATH.shovedEdge, PATH.shovedEdge);
    person.z += person.kz * dt;
    const fade = exp(-dt * SHOVE.fade);
    person.kx *= fade;
    person.kz *= fade;
    person.pv = max(person.v, speed);
}
