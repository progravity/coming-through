// When a party stops, what everyone does there, and when it moves on.
import { atan2, cos, sin } from '../core/dmath.ts';
import { type ActivityName, doing, pickPause } from '../people/movement/activities.ts';
import { clamp, TAU } from '../shared/math.ts';
import { pick, type Random } from '../shared/seeded-random.ts';
import type { Party, StopKind } from './party.ts';
import { type CrowdPerson, habitGaze } from './person.ts';
import { putDown } from './person-walk.ts';
import { clearSpot, type Solids } from './solids.ts';
import type { Surroundings } from './surroundings.ts';
import { goWithParty } from './tasks.ts';
import { PARTY, PATH, SIGHT, STANDING, STOP, SURROUNDINGS, TALK } from './tuning.ts';

const { abs, floor, PI } = Math;

/** What deciding about a stop needs. */
export interface StopTools {
    surroundings: Surroundings;
    solids: Solids;
}

/** Between a pair of numbers. */
export const between = (random: Random, [low, high]: readonly [number, number]): number => low + (high - low) * random();

/** Up to this much either way. */
const giveOrTake = (random: Random, most: number): number => between(random, [-most, most]);

const average = (people: CrowdPerson[], measure: (person: CrowdPerson) => number): number => people.reduce((sum, person) => sum + measure(person), 0) / people.length;

/** Moves a party on by one moment: whether it walks, looks for somewhere to stop, or has stopped. */
export function decideStops(party: Party, dt: number, walking: boolean, tools: StopTools): void {
    const { surroundings } = tools;
    const aboutToBeMoved = abs(surroundings.shortest(party.z - surroundings.center)) > SURROUNDINGS.noStopsBeyond;
    if (walking) {
        party.walkFor -= dt;
    }
    if (party.mode === 'walk') {
        if (party.walkFor < 0 && !aboutToBeMoved) { headForStop(party); }
    } else if (party.mode === 'aim') {
        party.timeLeft -= dt;
        if (abs(party.x - party.stopLane!) < STOP.closeEnough || party.timeLeft < 0 || aboutToBeMoved) { beginStop(party, tools); }
    } else {
        party.timeLeft -= dt;
        if (party.timeLeft < 0 && walking) { moveOn(party, tools); }
    }
    if (party.people.length > 1) { takeTurnsTalking(party, dt); }
}

function headForStop(party: Party): void {
    const { random } = party;
    party.mode = 'aim';
    party.timeLeft = STOP.pullOverFor;
    const pullOver = random() < STOP.pullOverChance;
    party.stopLane = pullOver ? (party.lane >= 0 ? 1 : -1) * between(random, STOP.pullOverTo) : party.lane;
    party.laneBefore = party.lane;
    party.lane = party.stopLane;
}

function takeTurnsTalking(party: Party, dt: number): void {
    const { random } = party;
    party.talkingFor -= dt;
    if (party.talkingFor >= 0) { return; }
    party.talkingFor = between(random, TALK.turnFor);
    party.talking = random() < TALK.nobodyChance ? -1 : floor(random() * party.people.length);
}

/** The party has come to its spot: decides what everyone does there. */
export function beginStop(party: Party, { surroundings, solids }: StopTools): void {
    const { people, random } = party;
    const alone = people.length === 1;
    party.mode = 'stop';
    party.timeLeft = between(random, alone ? STOP.aloneFor : STOP.togetherFor);
    // someone may have been moved to the other end already
    const [first] = people;
    const middleX = average(people, ({ x }) => x);
    for (const person of people) { putDown(person, person.x, first.z + surroundings.shortest(person.z - first.z), solids); }
    const [x, z] = clearSpot(middleX, average(people, (person) => person.z), alone ? STANDING.alone : STANDING.party, solids);
    party.center = { x, z };
    const kind = alone ? pickPause(first, first.random) : rollGroupStop(random);
    party.kind = kind;
    party.talkingFor = 0;
    party.sight = rollSight(party, x, z);

    people.forEach((person, i) => {
        goWithParty(person, 'pause');
        person.gestureIn = 0;
        if (alone) {
            standAlone(person, kind as ActivityName, party.sight!, solids);
        } else if (kind === 'chat') {
            standInRing(person, i, party, solids);
        } else {
            standApart(person, i, kind, party.sight!, solids);
        }
    });
}

function rollGroupStop(random: Random): StopKind {
    if (random() < STOP.chatChance) { return 'chat'; }
    return random() < STOP.sightChance ? 'sight' : 'apart';
}

function rollSight(party: Party, x: number, z: number): { x: number; z: number } {
    const { random } = party;
    const across = random() < SIGHT.acrossChance;
    const angle = across ? (party.x > 0 ? -1 : 1) * between(random, SIGHT.across) : giveOrTake(random, SIGHT.ahead);
    return { x: x + sin(angle) * SIGHT.away, z: z + cos(angle) * SIGHT.away * party.dir };
}

const toward = (sight: { x: number; z: number }, { x, z }: CrowdPerson): number => atan2(sight.x - x, sight.z - z);

function standAlone(person: CrowdPerson, activity: ActivityName, sight: { x: number; z: number }, solids: Solids): void {
    const { random } = person;
    person.spot = clearSpot(person.x, person.z, STANDING.alone, solids);
    person.face = person.head + (random() < STANDING.turnAwayChance ? giveOrTake(random, STANDING.turnAway) : 0);
    person.act = doing(person, activity);
    if (activity === 'photo' || activity === 'shade') {
        person.face = toward(sight, person);
    }
}

function standInRing(person: CrowdPerson, i: number, { people: { length: size }, x, center }: Party, solids: Solids): void {
    const middle = center!;
    const apart = size === 2 ? STANDING.pairAngle : TAU / size;
    // open toward the path
    const angle = (i - (size - 1) / 2) * apart + (x > 0 ? PI / 2 : -PI / 2);
    const radius = size === 2 ? STANDING.pairRadius : STANDING.ringRadius + size * STANDING.ringPerPerson;
    person.spot = clearSpot(middle.x + sin(angle) * radius, middle.z + cos(angle) * radius, STANDING.inChat, solids);
    person.face = atan2(middle.x - person.spot[0], middle.z - person.spot[1]);
}

/** What people do about a sight, once the first has pointed it out. */
const AT_A_SIGHT: ActivityName[] = ['look', 'hips', 'photo', 'shade'];

function standApart(person: CrowdPerson, i: number, kind: StopKind, sight: { x: number; z: number }, solids: Solids): void {
    const { random } = person;
    person.spot = clearSpot(person.x, person.z, STANDING.alone, solids);
    let activity: ActivityName;
    if (kind === 'sight') {
        person.face = toward(sight, person) + giveOrTake(random, STANDING.sightTurn);
        activity = i === 0 ? 'point' : pick(random, AT_A_SIGHT);
    } else {
        person.face = person.head + giveOrTake(random, STANDING.ownThingTurn);
        activity = pickPause(person, random);
    }
    // a hat does the job already
    const shaded = activity === 'shade' && person.body.o.hat !== 'none';
    person.act = doing(person, shaded ? 'look' : activity);
}

function moveOn(party: Party, { surroundings }: StopTools): void {
    const { people, random } = party;
    party.mode = 'walk';
    party.walkFor = between(random, PARTY.walkFor);
    party.lane = clamp(party.laneBefore! * STOP.laneKept + giveOrTake(random, STOP.laneChange), -PATH.laneEdge, PATH.laneEdge);
    const [first] = people;
    party.z = first.z + average(people, ({ z }) => surroundings.shortest(z - first.z));
    party.x = average(people, ({ x }) => x);
    party.speed = 0;
    for (const person of people) {
        goWithParty(person, 'walk');
        person.act = person.habit;
        person.gaze = habitGaze(person.habit);
    }
}
