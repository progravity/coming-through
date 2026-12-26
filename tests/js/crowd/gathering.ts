// People put just where a test wants them, and the player coming at them along -z, with nobody else about.
import type { Party } from '../../../resources/js/game/crowd/party.ts';
import type { CrowdPerson } from '../../../resources/js/game/crowd/person.ts';
import { SOLID_BODY } from '../../../resources/js/game/crowd/tuning.ts';
import type { Player } from '../../../resources/js/game/player/player.ts';
import { SPEED } from '../../../resources/js/game/player/tuning.ts';
import { runCode } from './code.ts';
import type { RunCode } from './runs.ts';
import type { Scene } from './scene.ts';
import { AHEAD } from './walk.ts';

const { abs, max, sign } = Math;

/** Somewhere on the path where nothing solid is near its middle. */
export const CLEAR = 30;

export interface Spot {
    /** To the right of the player's way, and how far ahead of them, in meters. */
    aside: number;
    ahead: number;
    /** Standing there, on their phone, or walking toward the player at this speed: away from them when it's below 0. */
    doing?: 'standing' | 'phone';
    walks?: number;
    /** Which way they face: 0 is toward the player. Someone who walks faces the way they go. */
    head?: number;
}

export interface Gathering {
    code: RunCode;
    player: Player;
    people: CrowdPerson[];
    step(times?: number): void;
}

const wayOf = (walks: number) => (sign(walks) || 1) as 1 | -1;

/** A party with nobody in it yet, that keeps standing here, or walking on. */
function partyAt(like: Party, x: number, z: number, walks: number): Party {
    const dir = wayOf(walks);
    const pace = abs(walks);
    return {
        ...like, people: [], dir, x, z, lane: x, aside: 0, speed: pace, pace, mode: walks ? 'walk' : 'stop', kind: 'look', walkFor: 99, timeLeft: 99,
        talking: -1, talkingFor: 0, center: { x, z }, sight: { x, z: z + dir * 14 }, cutAt: undefined,
    };
}

/** Puts everyone there, each on their own or `together` as one party. The player is going at `speed` already, and holds the key to go on, unless it's 0. */
export function gather(scene: Scene, spots: Spot[], { speed = 0, together = false, x = 0, z = CLEAR, seed = 4 } = {}): Gathering {
    const { promenade } = scene;
    const { crowd } = promenade;
    const code = runCode(scene);
    code.start(seed, max(1, spots.length));
    code.join();
    code.putPlayer(x, z, AHEAD);
    code.look(AHEAD);
    code.keys(speed ? ['KeyW'] : []);
    const player = promenade.player!;
    // or people would be moved to the other end of it
    crowd.surroundings.center = z - 20;
    Object.assign(player, { speed, made: speed, wx: 0, wz: -speed, momentum: max(0, speed - SPEED.starting) });
    const people = crowd.people.slice(0, spots.length);
    const [first] = crowd.parties;
    crowd.parties.length = 0;
    // nobody there: whoever there has to be is far off
    if (!spots.length) { spots = [{ aside: 0, ahead: 60 }]; }
    spots.forEach(({ aside, ahead, doing = 'standing', walks = 0, head = 0 }, i) => {
        const person = crowd.people[i];
        const spotX = x + aside;
        const spotZ = z - ahead;
        code.putPerson(i, { x: spotX, z: spotZ, head: walks < 0 ? AHEAD : walks ? 0 : head, speedX: 0, speedZ: walks, doing: walks ? 'walking' : doing });
        person.habit = null;
        person.dir = wayOf(walks);
        if (!together || i === 0) { crowd.parties.push(partyAt(first, spotX, spotZ, walks)); }
        const party = crowd.parties.at(-1)!;
        party.people.push(person);
        person.party = party;
        person.place = [spotX - party.x, (spotZ - party.z) * party.dir];
    });
    return {
        code, player, people,
        step(times = 1) { for (let i = 0; i < times; i++) { code.step(); } },
    };
}

/** Spots all round in a ring, facing its middle. */
export const ring = (count: number, radius: number, ahead: number, turn = 0): Spot[] => Array.from({ length: count }, (_, i) => {
    const way = turn + i * 2 * Math.PI / count;
    return { aside: Math.sin(way) * radius, ahead: ahead + Math.cos(way) * radius, head: Math.atan2(-Math.sin(way), Math.cos(way)) };
});

/** Rows of people close behind each other, every other one shifted half a place. */
export const rows = (count: number, across: number, apart: number, ahead: number): Spot[] => Array.from({ length: count * across }, (_, i) => {
    const row = Math.floor(i / across);
    return { aside: (i % across - (across - 1) / 2 + (row % 2) / 2) * apart, ahead: ahead + row * apart };
});

/** How far someone standing here is into something solid, in meters: below 0 is clear of it. */
export function intoSolids({ park }: Scene, { x, z }: { x: number; z: number }): number {
    let most = -Infinity;
    park.walkable.solidsNear(x, z, 3, (dx, dz, r) => { most = max(most, r + SOLID_BODY.radius - Math.hypot(dx, dz)); });
    return most;
}
