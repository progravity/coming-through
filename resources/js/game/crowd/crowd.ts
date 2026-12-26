// The crowd: everyone on the path but the player, and what they all do from one step to the next. It knows nothing about how
// any of it is drawn, and the same streams of random numbers always give the same crowd.
import { hypot } from '../core/dmath.ts';
import type { Streams } from '../core/rng.ts';
import { SIM_DT } from '../core/time.ts';
import type { Player } from '../player/player.ts';
import { clamp } from '../shared/math.ts';
import { rollsOf } from '../shared/seeded-random.ts';
import { payAttention } from './attention.ts';
import { Neighbors } from './neighbors.ts';
import { moveParty, moveStop } from './party-walk.ts';
import { type Arrival, makeParties, type Party } from './party.ts';
import { movePerson, putDown } from './person-walk.ts';
import type { CrowdPerson, Newcomer } from './person.ts';
import { react } from './reactions.ts';
import type { Solids } from './solids.ts';
import { isAside } from './step-aside.ts';
import { decideStops } from './stops.ts';
import { Surroundings } from './surroundings.ts';
import { backToUsual, isPausing } from './tasks.ts';
import { ARRIVAL, MAKE_ROOM, PATH, SURROUNDINGS } from './tuning.ts';

const { abs } = Math;

export class Crowd {
    people: CrowdPerson[] = [];
    parties: Party[] = [];
    /** Whether anyone goes anywhere. The Crowd lab's Walk button stops them. */
    walking = true;
    readonly surroundings = new Surroundings();
    readonly neighbors = new Neighbors(this.surroundings);
    /** What everyone's decisions are made with. */
    readonly solids: Solids;
    private readonly tools: { surroundings: Surroundings; neighbors: Neighbors; solids: Solids };

    constructor(solids: Solids) {
        this.solids = solids;
        this.tools = { surroundings: this.surroundings, neighbors: this.neighbors, solids };
    }

    /**
     * Spreads people along the path and sorts them into parties. `arrive` says who each one is. Everyone and every party has forks
     * of the streams to themselves, so one's choices never shift another's.
     */
    fill(count: number, arrive: (i: number) => Newcomer, { spawn, behavior }: Streams): void {
        const { length } = SURROUNDINGS;
        this.surroundings.rest();
        const start = this.surroundings.center - length / 2;
        const arrivals = Array.from({ length: count }, (_, i): Arrival => {
            const random = rollsOf(spawn.fork(`agent:${i}`));
            return {
                ...arrive(i),
                dir: i % 2 ? 1 : -1,
                x: (random() * 2 - 1) * ARRIVAL.aside,
                z: start + (i + random()) / count * length,
                size: ARRIVAL.smallest + random() * ARRIVAL.sizeRange,
                random: rollsOf(behavior.fork(`agent:${i}`)),
            };
        });
        this.parties = makeParties(arrivals, this.walking, this.tools.solids, behavior);
        // in the order they came
        this.people = this.parties.flatMap(({ people }) => people);
    }

    empty(): void {
        this.people = [];
        this.parties = [];
    }

    /** Moves everyone on by one step. `time` is the seconds since the run began. */
    step(time: number, player: Player | null): void {
        const { neighbors, parties, people, surroundings, tools, walking } = this;
        neighbors.sort(people, player);
        for (const party of parties) {
            decideStops(party, SIM_DT, walking, tools);
            moveParty(party, parties, SIM_DT, walking, surroundings, tools.solids);
        }
        for (const person of people) {
            if (person.reaction) {
                react(person, person.reaction, SIM_DT, player);
            } else if (!isAside(person)) {
                payAttention(person, SIM_DT, time);
            }
            movePerson(person, SIM_DT, walking, player, tools);
        }
    }

    /** Moves people away from where the player is about to appear. */
    makeRoom(x: number, z: number): void {
        for (const person of this.people) {
            if (hypot(person.x - x, this.surroundings.shortest(person.z - z)) >= MAKE_ROOM.within) { continue; }
            const aside = clamp(person.x + (person.x >= 0 ? MAKE_ROOM.move : -MAKE_ROOM.move), -PATH.startEdge, PATH.startEdge);
            putDown(person, aside, person.z, this.tools.solids);
            person.party.x = person.x;
            if (person.spot) { person.spot[0] = person.x; }
        }
    }

    /** Goes back to where the crowd is when nobody is playing, and forgets the player. */
    settle(): void {
        const { surroundings, tools: { solids } } = this;
        surroundings.rest();
        for (const party of this.parties) {
            const moved = surroundings.wrap(party.z) - party.z;
            party.z = surroundings.wrap(party.z);
            if (party.mode === 'stop' && abs(moved) > 1) { moveStop(party, moved, solids); }
        }
        for (const person of this.people) {
            backToUsual(person);
            if (!isPausing(person)) { putDown(person, person.x, surroundings.wrap(person.z), solids); }
            person.reaction = null;
        }
    }
}
