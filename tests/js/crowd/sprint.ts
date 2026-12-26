// Sprints straight ahead through a crowd without steering, and measures how that goes: bumps, speed, and how long people hold the
// player up. sprint-*.test.ts has the rules for it.
import { SIM_DT } from '../../../resources/js/game/core/time.ts';
import { makeStreams } from '../../../resources/js/game/core/rng.ts';
import { girth } from '../../../resources/js/game/player/bumps.ts';
import { wayFrom } from '../../../resources/js/game/player/obstacles.ts';
import { SPEED } from '../../../resources/js/game/player/tuning.ts';
import type { ActorBody } from '../../../resources/js/game/stage/actor.ts';
import { dress, type Scene } from './scene.ts';

const { cos, hypot, max, min, sin } = Math;

/** Someone counts as touched up to this much further than bodies reach, and for this long after, in meters and seconds. */
const TOUCH = 0.08;
const TOUCHED_FOR = 0.5;
/** Getting on at this share of a normal walk isn't being held up. */
const WALKING = 0.95;
/** Setting off isn't either. */
const SETTING_OFF = 1;

export interface Sprint {
    meters: number;
    bumps: number;
    seconds: number;
    /** The longest in one go that people kept the player below a normal walk, in seconds, and when that ended. */
    held: number;
    heldAt: number;
    /** The nearest that two bodies got, as a share of how far apart they stand when touching. */
    nearest: number;
    shouts: number;
    heard: number;
}

export interface SprintPlan {
    seed: number;
    people: number;
    seconds: number;
    shouting: boolean;
    /** Who the crowd is made up of, if not the seed's own people. Dressing them takes longer than sprinting. */
    pool?: ActorBody[];
}

export function sprint({ promenade, park, join, quit }: Scene, { seed, people, seconds, shouting, pool = dress(seed) }: SprintPlan): Sprint {
    const { announcer, crowd, input } = promenade;
    const { walkable } = park;
    quit();
    input.release();
    promenade.fill(pool, people, makeStreams(seed));
    join();
    const player = promenade.player!;
    const reach = girth(player);
    input.keys.add('KeyW');
    const result: Sprint = { meters: 0, bumps: 0, seconds, held: 0, heldAt: 0, nearest: 9, shouts: 0, heard: 0 };
    let touched = -9;
    let held = 0;
    const stop = announcer.on('shout', ({ heard }) => { result.shouts++; result.heard += heard; });
    for (let i = 1; i <= seconds / SIM_DT; i++) {
        const time = i * SIM_DT;
        const { x, z } = player;
        if (shouting) { input.shout(); }
        promenade.step();
        const { heading } = player.wish;
        const toX = sin(heading);
        const toZ = cos(heading);
        for (const other of crowd.people) {
            const apart = hypot(other.x - player.x, other.z - player.z);
            const touching = reach + girth(other);
            result.nearest = min(result.nearest, apart / touching);
            if (apart < touching + TOUCH) { touched = time; }
        }
        result.meters += hypot(player.x - x, player.z - z);
        const made = ((player.x - x) * toX + (player.z - z) * toZ) / SIM_DT;
        // only solid things may stop them
        const blocked = wayFrom(player.x, player.z, toX, toZ, walkable)[2] < 0.995;
        const holds = time > SETTING_OFF && made < SPEED.starting * WALKING && time - touched < TOUCHED_FOR && !blocked;
        held = holds ? held + SIM_DT : 0;
        if (held > result.held) { Object.assign(result, { held, heldAt: time }); }
    }
    stop();
    result.bumps = player.bumps;
    result.held = max(0, result.held);
    return result;
}
