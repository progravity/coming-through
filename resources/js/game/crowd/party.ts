// People walk alone or in parties of two to four. A party decides where it goes and when it stops, and each person in it keeps
// to a place beside the others.
import { rollHabit } from '../people/movement/activities.ts';
import type { Pause } from '../people/movement/activities.ts';
import { clamp } from '../shared/math.ts';
import type { Rng } from '../core/rng.ts';
import { type Random, rollsOf } from '../shared/seeded-random.ts';
import { type CrowdPerson, type Direction, habitGaze, type Newcomer } from './person.ts';
import { clearOf, type Solids } from './solids.ts';
import { WALKING_ALONG } from './tasks.ts';
import { FORMATION, PARTY, PARTY_SIZES, PATH, SOLID_BODY } from './tuning.ts';

const { min, PI } = Math;

/** Someone alone does one thing. A group chats, looks at a sight together, or does things apart. */
export type StopKind = Pause | 'chat' | 'sight' | 'apart';

export interface Party {
    people: CrowdPerson[];
    /** The random numbers for what they do together. */
    random: Random;
    dir: Direction;
    /** The middle of it. */
    x: number;
    z: number;
    /** How fast it's going and how fast it likes to, in meters a second. */
    speed: number;
    pace: number;
    /** How far out it means to walk, and how far to the side of that something in the way has pushed it. */
    lane: number;
    aside: number;
    /** 'aim' is on its way to where it will stop. */
    mode: 'walk' | 'aim' | 'stop';
    /** Seconds until it next wants to stop, and until this part of a stop is over. */
    walkFor: number;
    timeLeft: number;
    /** Who is talking, or -1 for nobody, and for how much longer. */
    talking: number;
    talkingFor: number;

    // ---- its latest stop
    kind?: StopKind;
    /** How far out it stops, and its lane before that. */
    stopLane?: number;
    laneBefore?: number;
    /** The middle of where people stand, and something in the distance to look at. */
    center: { x: number; z: number } | null;
    sight: { x: number; z: number } | null;
    /** When the player last walked through the middle of it. */
    cutAt?: number;
}

/** Someone who has come to the path, before they have a party. */
export interface Arrival extends Newcomer, Pick<CrowdPerson, 'size' | 'random'> {
    dir: Direction;
    x: number;
    z: number;
}

/**
 * Sorts people into parties in the order they come, and puts each in their place, clear of anything solid. Everyone starts out
 * walking if `walking`. Each party gets a fork of `behavior`.
 */
export function makeParties(everyone: readonly Arrival[], walking: boolean, solids: Solids, behavior: Rng): Party[] {
    const parties: Party[] = [];
    let next = 0;
    while (next < everyone.length) {
        const random = rollsOf(behavior.fork(`party:${parties.length}`));
        const size = min(everyone.length - next, rollSize(random));
        const arrivals = everyone.slice(next, next + size);
        const party = makeParty(arrivals, walking, random);
        party.people = arrivals.map((arrival, i) => join(arrival, party, size, i, solids));
        parties.push(party);
        next += size;
    }
    return parties;
}

function rollSize(random: Random): number {
    const roll = random();
    if (roll < PARTY_SIZES.one) { return 1; }
    if (roll < PARTY_SIZES.two) { return 2; }
    return roll < PARTY_SIZES.three ? 3 : 4;
}

function makeParty(people: readonly Arrival[], walking: boolean, random: Random): Party {
    const [{ dir, x, z }] = people;
    const size = people.length;
    const pace = people.reduce((sum, { style }) => sum + style.pace, 0) / size * (size > 1 ? PARTY.togetherPace : 1);
    const widest = PATH.firstLane - size * PATH.lanePerPerson;
    return {
        people: [],
        random,
        dir,
        x,
        z,
        speed: walking ? pace : 0,
        pace,
        lane: clamp(x, -widest, widest),
        aside: 0,
        mode: 'walk',
        walkFor: PARTY.firstStop + random() * PARTY.firstStopRange,
        timeLeft: 0,
        talking: 0,
        talkingFor: 0,
        center: null,
        sight: null,
    };
}

/** Makes an arrival one of a party. */
function join(arrival: Arrival, party: Party, size: number, i: number, solids: Solids): CrowdPerson {
    const { dir } = party;
    const place = placeIn(size, i);
    const [aside, ahead] = place;
    const heading = dir > 0 ? 0 : PI;
    const habit = rollHabit(arrival, arrival.random);
    const z = party.z + ahead * dir;
    const x = clearOf(solids, clamp(party.x + aside, -PATH.startEdge, PATH.startEdge), z, SOLID_BODY.radius);
    return {
        ...arrival,
        party,
        place,
        dir,
        x,
        z,
        v: party.speed,
        vx: 0,
        head: heading,
        headTo: heading,
        spin: 0,
        wx: 0,
        wz: dir * party.speed,
        rx: 0,
        rz: dir * party.speed,
        kx: 0,
        kz: 0,
        hit: null,
        wasX: x,
        wasZ: z,
        habit,
        act: habit,
        gaze: habitGaze(habit),
        task: WALKING_ALONG,
        reaction: null,
    };
}

function placeIn(size: number, i: number): CrowdPerson['place'] {
    if (size === 1) { return [0, 0]; }
    if (size === 4) {
        const { aside, ahead } = FORMATION.four;
        return [(i % 2 ? 1 : -1) * aside, i < 2 ? ahead : -ahead];
    }
    return [(i - (size - 1) / 2) * FORMATION.apart, (i % 2 ? -1 : 1) * FORMATION.stagger * (size - 1)];
}
