// Someone in the crowd, as far as deciding what they do goes. It has no meshes or bones: stage/figure.ts shows it on someone who
// does, and nothing here ever depends on that.
import type { Activity, Habit } from '../people/movement/activities.ts';
import type { Arms } from '../people/movement/gesturing.ts';
import type { Gaze, Shove, Walker } from '../people/movement/walker.ts';
import type { Player } from '../player/player.ts';
import type { Random } from '../shared/seeded-random.ts';
import type { Party } from './party.ts';
import type { Reaction } from './reactions.ts';
import type { Task } from './tasks.ts';

/** Who someone is: their clothes and build, and their way of walking. */
export type Newcomer = Pick<Walker, 'body' | 'style'>;

/** Where someone is and how they're moving, in meters and radians a second. It has the short names that a Walker gives them. */
export interface Movement {
    x: number;
    z: number;
    /** The way they face, the way they're turning to face, and how fast they turn. */
    head: number;
    headTo: number;
    spin: number;
    /** How fast they walk, and how fast to step instead when they're shoved along or held up. */
    v: number;
    pv?: number;
    /** How fast they mean to go across the park, and how fast they really are. */
    wx: number;
    wz: number;
    rx: number;
    rz: number;
    /** How fast a shove is still pushing them. */
    kx: number;
    kz: number;
    /** Where they're about to stop, for their feet to land there and no further. */
    stopsAt?: { x: number; z: number } | null;
}

export interface Mover extends Newcomer, Movement {
    /** How large they are against how they were built. */
    size: number;
    /** What their hands are doing, or nothing to let their arms swing. */
    act: Doing | null;
    gaze: Gaze | null;
    /** Where someone pointing points: to the left of straight ahead. */
    pointYaw?: number;
    /** The last shove they got, for their body to feel. */
    hit: Shove | null;
    /** Their own random numbers, so that what they choose never changes what anyone else does. */
    random: Random;
}

export type Doing = Arms & Partial<Omit<Activity, keyof Arms>>;

/** Which way along the path: 1 is toward +z. */
export type Direction = 1 | -1;

export interface CrowdPerson extends Mover {
    party: Party;
    /** Their place in it: how far to the side of its middle, and how far ahead. */
    place: readonly [aside: number, ahead: number];
    dir: Direction;
    /** How fast they're moving to the side, in meters a second. */
    vx: number;
    /** What they do with their hands as they go. */
    habit: Habit | null;
    /** What they do with them while listening, once they've chosen something. */
    rest?: Doing | null;
    /** Seconds until they do something else with their hands. */
    gestureIn?: number;

    /** The one thing they're doing. */
    task: Task;
    /** Where they stand while their party has stopped, and which way they face there. Nobody has a spot before their first stop. */
    spot?: [x: number, z: number];
    face?: number;

    /** What they're still doing about a bump, and when the last one was. */
    reaction: Reaction | null;
    lastBump?: number;
    /** Seconds for which they still give way to the player pushing past, and to which side of the player's way: 1 is its left. */
    givesWay?: number;
    givesWayTo?: 1 | -1;
    /** When the player last touched them, and last went past them closely, and whether the two are getting nearer each other. Only the player goes by these. */
    lastTouch?: number;
    lastCloseCall?: number;
    nearing?: boolean;

    /** Where they were a moment ago, to measure how fast they really go. */
    wasX: number;
    wasZ: number;
}

/** Anyone on the path. Only the player has no party. */
export type Passerby = CrowdPerson | Player;

/** Nothing, or eyes down for a habit that needs them. */
export const habitGaze = (habit: Habit | null): { pitch: number } | null => (habit?.pitch ? { pitch: habit.pitch } : null);
