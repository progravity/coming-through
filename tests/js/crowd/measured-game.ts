// The game as scripts/measure-crowd.mjs wants it: a seed, a number of people, and then one step at a time.
import { makeStreams } from '../../../resources/js/game/core/rng.ts';
import type { CrowdPerson } from '../../../resources/js/game/crowd/person.ts';
import type { Party } from '../../../resources/js/game/crowd/party.ts';
import type { Walkable } from '../../../resources/js/game/places/park/walkable.ts';
import type { Player } from '../../../resources/js/game/player/player.ts';
import type { PlayerView } from '../../../resources/js/game/player/view.ts';
import { dress, makeScene } from './scene.ts';

export interface MeasuredGame {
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

export async function makeMeasuredGame(): Promise<MeasuredGame> {
    const { promenade, park, join, quit } = await makeScene();
    let dressed = -1;
    let bodies: ReturnType<typeof dress> = [];
    return {
        start(seed, count, playing) {
            quit();
            if (dressed !== seed) {
                bodies = dress(seed);
                dressed = seed;
            }
            promenade.input.keys.clear();
            promenade.fill(bodies, count, makeStreams(seed));
            if (playing) { join(); }
        },
        step: () => promenade.step(),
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
