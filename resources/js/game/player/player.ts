// The player, as far as deciding what happens to them goes. They walk the way everyone does: an ordinary stride along a path
// that bends. Steering changes how the path curves, never how the legs work. This has no meshes or bones: stage/figure.ts shows it.
import { cos, sin } from '../core/dmath.ts';
import type { CrowdPerson, Mover, Newcomer } from '../crowd/person.ts';
import type { Rng } from '../core/rng.ts';
import { rollsOf } from '../shared/seeded-random.ts';
import type { Effect } from './effects.ts';
import type { Wish } from './steering.ts';
import { START } from './tuning.ts';

export interface Player extends Mover {
    /** What tells them from someone in the crowd. */
    party: null;
    /** How fast they're going, in meters a second: always the way they face. */
    speed: number;
    /** How much faster than when starting out they can go for having moved cleanly, in meters a second. It's how far along the curve in stages.ts they are. */
    momentum: number;
    /** Where they've been asked to go. */
    wish: Wish;
    /** The direction being asked for, from where the camera faces, while one is. */
    asked?: number;
    /** How far the camera has swung round by itself since they were asked for it, which mustn't change where they go. */
    swung: number;
    /** What affects them for a while, such as a stumble. */
    effects: Effect[];
    /** How fast they're really getting on, how far short of their speed that falls, and the limit while something holds them up. */
    made: number;
    short: number;
    limit?: number;
    /** In this step, someone they're pushing past keeps them to this speed. */
    heldTo?: number;
    /** Seconds until they can shout again, and when they last tried too soon. */
    recharging: number;
    refused?: number;
    /** When their raised hand comes down. */
    handUntil?: number;
    /** Who they just bumped into, and until when they look at them. */
    lookingAt?: CrowdPerson;
    lookUntil?: number;

    /** How often they've bumped into someone, and how many meters they've walked. */
    bumps: number;
    meters: number;
}

/** Makes someone the player, standing where they start. What little they do by chance comes from a fork of `behavior`. */
export function makePlayer(newcomer: Newcomer, behavior: Rng): Player {
    const { x, z, heading } = START;
    return {
        ...newcomer,
        size: 1,
        random: rollsOf(behavior.fork('player')),
        party: null,
        x,
        z,
        head: heading,
        headTo: heading,
        v: 0,
        speed: 0,
        momentum: 0,
        spin: 0,
        wx: 0,
        wz: 0,
        rx: 0,
        rz: 0,
        kx: 0,
        kz: 0,
        hit: null,
        wish: { heading, view: heading, toX: sin(heading), toZ: cos(heading), going: false, speed: 0, turning: 1 },
        swung: 0,
        effects: [],
        recharging: 0,
        made: 0,
        short: 0,
        act: null,
        gaze: null,
        bumps: 0,
        meters: 0,
    };
}
