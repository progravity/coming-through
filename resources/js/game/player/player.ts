// The player, as far as deciding what happens to them goes. They walk the way everyone does: an ordinary stride along a path
// that bends. Steering changes how the path curves, never how the legs work. This has no meshes or bones: stage/figure.ts shows it.
import type { CrowdPerson, Mover, Newcomer } from '../crowd/person.ts';
import type { Rng } from '../core/rng.ts';
import { rollsOf } from '../shared/seeded-random.ts';
import type { Wish } from './steering.ts';
import { START } from './tuning.ts';

export interface Player extends Mover {
    /** What tells them from someone in the crowd. */
    party: null;
    /** How fast they're going, and how far the path leads their body into a turn. */
    speed: number;
    slip: number;
    /** Where they've been asked to go. */
    wish: Wish;
    /** How long they've been asked for about the same direction, and which one, from where the camera faces. */
    askedFor: number;
    lastAsked?: number;
    /** Seconds of staggering left. */
    stagger: number;
    /** How fast they're really getting on, and the limit while something holds them up. */
    made?: number;
    limit?: number;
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
        spin: 0,
        slip: 0,
        wx: 0,
        wz: 0,
        rx: 0,
        rz: 0,
        kx: 0,
        kz: 0,
        hit: null,
        wish: { heading, view: heading, going: false, speed: 0, staggering: false },
        askedFor: 0,
        stagger: 0,
        act: null,
        gaze: null,
        bumps: 0,
        meters: 0,
    };
}
