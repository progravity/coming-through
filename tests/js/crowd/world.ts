// The game as scripts/measure-crowd.mjs wants it: a seed, a number of people, and then one step at a time.
import { rollPerson } from '../../../resources/js/game/people/recipe.ts';
import { rng } from '../../../resources/js/game/shared/seeded-random.ts';
import type { CrowdPerson } from '../../../resources/js/game/crowd/person.ts';
import type { Party } from '../../../resources/js/game/crowd/party.ts';
import type { Player } from '../../../resources/js/game/player/player.ts';
import type { PlayerView } from '../../../resources/js/game/player/view.ts';
import type { Walkable } from '../../../resources/js/game/places/park/walkable.ts';
import { makeScene, unpainted } from './scene.ts';

const FRAME = 1 / 60;

export interface World {
    start(seed: number, count: number, playing: boolean): void;
    step(): void;
    press(codes: string[]): void;
    /** Turns the camera, which decides what "forward" is. */
    face(yaw: number): void;
    readonly people: CrowdPerson[];
    readonly parties: Party[];
    readonly player: Player | null;
    readonly view: PlayerView;
    /** The middle of the stretch the crowd is on. */
    readonly center: number;
    readonly walkable: Walkable;
}

export async function makeWorld(): Promise<World> {
    const { promenade, park, useRandom, join, quit } = await makeScene();
    let dressed = -1;
    let bodies: ReturnType<typeof unpainted>[] = [];
    return {
        start(seed, count, playing) {
            quit();
            if (dressed !== seed) {
                bodies = Array.from({ length: 36 }, (_, i) => unpainted(rollPerson(seed * 1000 + i)));
                dressed = seed;
            }
            useRandom(rng(seed * 7919));
            promenade.input.keys.clear();
            promenade.crowd.surroundings.rest();
            promenade.fill(bodies, count, seed + 9);
            if (playing) { join(); }
        },
        step() {
            promenade.step(FRAME);
            promenade.follow(FRAME);
        },
        press(codes) {
            promenade.input.keys.clear();
            for (const code of codes) { promenade.input.keys.add(code); }
        },
        face(yaw) { promenade.view.yaw = yaw; },
        get people() { return promenade.crowd.people; },
        get parties() { return promenade.crowd.parties; },
        get player() { return promenade.player; },
        get view() { return promenade.view; },
        get center() { return promenade.crowd.surroundings.center; },
        walkable: park.walkable,
    };
}
