// The player, as far as deciding what happens to them goes. They walk the way everyone does: an ordinary stride along a path
// that bends. Steering changes how the path curves, never how the legs work. This has no meshes or bones: stage/actor.ts adds those.
import type { CrowdPerson, Mover, Newcomer } from '../crowd/person.ts';
import type { Ground } from './obstacles.ts';
import { lookAhead, type Wish } from './steering.ts';
import { START } from './tuning.ts';

export interface Player extends Mover {
    /** What tells them from someone in the crowd. */
    party: null;
    /** How fast they're going, and how far the path leads their body into a turn. */
    speed: number;
    slip: number;
    /** That, across the park. */
    vx: number;
    vz: number;
    /** How fast a shove is still pushing them. */
    kx: number;
    kz: number;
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

/** Makes someone the player, standing where they start. */
export function makePlayer<N extends Newcomer>(newcomer: N, ground: Ground): N & Player {
    const { x, z, heading } = START;
    const state: Omit<Player, keyof Newcomer> & Partial<Newcomer> = {
        party: null,
        x,
        z,
        head: heading,
        headTo: heading,
        facing: heading,
        v: 0,
        speed: 0,
        spin: 0,
        slip: 0,
        vx: 0,
        vz: 0,
        kx: 0,
        kz: 0,
        wish: { heading, view: heading, going: false, speed: 0, staggering: false },
        askedFor: 0,
        stagger: 0,
        act: null,
        tread: false,
        brisk: true,
        bumps: 0,
        meters: 0,
    };
    const player = Object.assign(newcomer, state) as N & Player;
    player.ahead = (seconds, out) => lookAhead(player, seconds, out, ground);
    return player;
}
