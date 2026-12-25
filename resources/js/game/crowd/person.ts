// Someone in the crowd, as far as deciding what they do goes. It has no meshes or bones: stage/actor.ts adds those.
import type { Activity, Habit } from '../people/movement/activities.ts';
import type { Arms } from '../people/movement/gesturing.ts';
import type { Walker } from '../people/movement/walker.ts';
import type { Rig } from '../people/rig.ts';
import type { Player } from '../player/player.ts';
import type { Party } from './party.ts';
import type { Reaction } from './reactions.ts';

/** Everything about a walker but what's drawn. */
export type Mover = Omit<Walker, keyof Rig | 'act'> & {
    /** What their hands are doing, or nothing to let their arms swing. */
    act?: Doing | null;
    x: number;
    z: number;
    /** The way they mean to face. */
    head: number;
    /**
     * The way their body really points, which follows `head` step by step and decides how far their eyes turn. Only
     * promenade.ts sets it, from the body as it was last drawn.
     */
    facing: number;
};

/** What someone needs before they can join the crowd or be the player: everything a walker has. */
export type Newcomer = Omit<Mover, 'x' | 'z' | 'head' | 'facing'>;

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

    /** Stopped, where they stand and which way they face there. Nobody has a spot before their first stop. */
    still: boolean;
    spot?: [x: number, z: number];
    face?: number;

    /** What they're still doing about a bump, and when the last one was. */
    reaction: Reaction | null;
    lastBump?: number;

    /** Where they were a moment ago, to measure how fast they really go. */
    wasX?: number;
    wasZ?: number;
}

/** Anyone on the path. Only the player has no party. */
export type Passerby = CrowdPerson | Player;

/** Nothing, or eyes down for a habit that needs them. */
export const habitGaze = (habit: Habit | null): { pitch: number } | null => (habit?.pitch ? { pitch: habit.pitch } : null);
