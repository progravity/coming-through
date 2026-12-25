// The crowd: everyone on the path but the player, and what they all do from one moment to the next. It knows nothing about how
// any of it is drawn.
import type { Player } from '../player/player.ts';
import { clamp } from '../shared/math.ts';
import type { Random } from '../shared/seeded-random.ts';
import { payAttention } from './attention.ts';
import { Neighbors } from './neighbors.ts';
import { moveParty, moveStop } from './party-walk.ts';
import { makeParties, type Party } from './party.ts';
import { lookAhead, movePerson } from './person-walk.ts';
import type { CrowdPerson, Direction, Newcomer } from './person.ts';
import { react } from './reactions.ts';
import type { Solids } from './solids.ts';
import { decideStops } from './stops.ts';
import { Surroundings } from './surroundings.ts';
import { ARRIVAL, MAKE_ROOM, PATH, SURROUNDINGS } from './tuning.ts';

const { hypot } = Math;

export class Crowd {
    people: CrowdPerson[] = [];
    parties: Party[] = [];
    /** Whether anyone goes anywhere. The demo's Walk button stops them. */
    walking = true;
    readonly surroundings = new Surroundings();
    readonly neighbors = new Neighbors(this.surroundings);
    /** What everyone's decisions are made with. */
    private readonly tools: { surroundings: Surroundings; neighbors: Neighbors; solids: Solids; random: Random };

    /** `random` is shared with moving people's bodies, and drawn from in a fixed order. */
    constructor(solids: Solids, random: Random) {
        this.tools = { surroundings: this.surroundings, neighbors: this.neighbors, solids, random };
    }

    /**
     * Spreads people along the path and sorts them into parties. `arrive` brings each one, and may draw from `random` too. Gives
     * back the same people, now in the crowd.
     */
    fill<N extends Newcomer>(count: number, arrive: (i: number) => N, random: Random): (N & CrowdPerson)[] {
        const { length } = SURROUNDINGS;
        const start = this.surroundings.center - length / 2;
        const arrivals = Array.from({ length: count }, (_, i) => {
            const person = arrive(i);
            const x = (random() * 2 - 1) * ARRIVAL.aside;
            const z = start + (i + random()) / count * length;
            person.size = ARRIVAL.smallest + random() * ARRIVAL.sizeRange;
            const dir: Direction = i % 2 ? 1 : -1;
            return Object.assign(person, { dir, x, z });
        });
        this.parties = makeParties(arrivals, this.walking, random);
        // they are the same objects, in the same order, now with a party
        const people = arrivals as unknown as (N & CrowdPerson)[];
        for (const person of people) { person.ahead = (seconds, out) => lookAhead(person, seconds, out); }
        this.people = people;
        return people;
    }

    empty(): void {
        this.people = [];
        this.parties = [];
    }

    /** Moves everyone on by one moment. */
    step(dt: number, time: number, player: Player | null): void {
        const { neighbors, parties, people, surroundings, tools, walking } = this;
        neighbors.sort(people, player);
        for (const party of parties) {
            decideStops(party, dt, walking, tools);
            moveParty(party, parties, dt, walking, surroundings, tools.solids);
        }
        for (const person of people) {
            if (person.reaction) {
                react(person, person.reaction, dt, player);
            } else {
                payAttention(person, dt, time, tools.random);
            }
            movePerson(person, dt, walking, player, tools);
        }
    }

    /** Moves people away from where the player is about to appear. */
    makeRoom(x: number, z: number): void {
        for (const person of this.people) {
            if (hypot(person.x - x, this.surroundings.shortest(person.z - z)) >= MAKE_ROOM.within) { continue; }
            person.x = clamp(person.x + (person.x >= 0 ? MAKE_ROOM.move : -MAKE_ROOM.move), -PATH.startEdge, PATH.startEdge);
            person.party.x = person.x;
            if (person.spot) { person.spot[0] = person.x; }
        }
    }

    /** Goes back to where the crowd is when nobody is playing, and forgets the player. */
    settle(): void {
        const { surroundings } = this;
        surroundings.rest();
        for (const party of this.parties) {
            const moved = surroundings.wrap(party.z) - party.z;
            party.z = surroundings.wrap(party.z);
            if (party.mode === 'stop') { moveStop(party, moved); }
        }
        for (const person of this.people) {
            if (!person.still) { person.z = surroundings.wrap(person.z); }
            person.reaction = null;
        }
    }
}
