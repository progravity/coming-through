// Where people's eyes go, and the small things their hands do, while they walk or stand with others.
import { doing } from '../people/movement/activities.ts';
import { clamp, wrapAngle } from '../shared/math.ts';
import { pick, type Random } from '../shared/seeded-random.ts';
import type { Party } from './party.ts';
import { type CrowdPerson, habitGaze } from './person.ts';
import { between } from './stops.ts';
import { SIGHT, SURPRISED_FOR, TALK } from './tuning.ts';

const { atan2, floor, max, sin } = Math;

/** How far someone would turn their eyes to look at a place: above 0 is to their left. */
export const turnTo = ({ x, z, facing }: Pick<CrowdPerson, 'x' | 'z' | 'facing'>, atX: number, atZ: number): number => wrapAngle(atan2(atX - x, atZ - z) - facing);

/** How far down someone looks at a phone, whatever the rest of the party is looking at. */
const PHONE_PITCH = 0.5;

/** Busy with a phone, or still surprised by a bump: won't see the player coming. */
export function isDistracted({ act, habit, reaction }: CrowdPerson): boolean {
    const onPhone = act?.kind === 'phone' || (act === habit && habit?.R === 'phone');
    return onPhone || (reaction !== null && reaction.age < SURPRISED_FOR);
}

export function payAttention(person: CrowdPerson, dt: number, time: number, random: Random): void {
    const { party } = person;
    const stopped = party.mode === 'stop';
    if (party.people.length > 1 && (!stopped || party.kind === 'chat')) {
        converse(person, party, stopped, dt, time, random);
    } else if (stopped) {
        lookAtOwnThing(person, party);
    }
}

function converse(person: CrowdPerson, party: Party, standing: boolean, dt: number, time: number, random: Random): void {
    const i = party.people.indexOf(person);
    const talking = party.talking === i;
    lookAtOthers(person, party, i, talking, standing, time);
    person.gestureIn = (person.gestureIn ?? 0) - dt;
    if (person.gestureIn < 0) {
        person.gestureIn = between(random, TALK.gestureFor);
        changeGesture(person, talking, standing, random);
    }
}

function lookAtOthers(person: CrowdPerson, party: Party, i: number, talking: boolean, standing: boolean, time: number): void {
    const { people } = party;
    const { seed } = person.style;
    const listening = !talking && party.talking >= 0;
    // whoever is talking looks round at the others in turn
    const other = listening ? people[party.talking] : people[(i + 1 + floor(time * TALK.lookRoundRate + i) % (people.length - 1 || 1)) % people.length];
    const glancing = standing || sin(time * TALK.glanceRate + seed) > (talking ? TALK.glance.talking : TALK.glance.listening);
    if (!glancing || other === person) {
        person.gaze = habitGaze(person.habit);
        return;
    }
    const { nod } = TALK;
    const nodding = sin(time * nod.spellRate + seed * nod.spellsApart) > nod.spellAbove;
    person.gaze = {
        yaw: turnTo(person, other.x, other.z) * (standing ? 1 : TALK.glanceTurn),
        pitch: TALK.glancePitch,
        nod: listening ? nod.size * max(0, sin(time * nod.rate)) * Number(nodding) : 0,
    };
}

function changeGesture(person: CrowdPerson, talking: boolean, standing: boolean, random: Random): void {
    if (talking && random() < (standing ? TALK.gestureChance.standing : TALK.gestureChance.walking)) {
        person.act = standing ? doing(person, 'talk') : { [person.style.side > 0 ? 'R' : 'L']: 'talk' };
    } else if (standing) {
        const roll = random();
        if (roll < TALK.restChance) {
            // the same one from then on, unless it's nothing
            person.rest ||= pick(random, [doing(person, 'pocket'), doing(person, 'hips'), person.habit]);
            person.act = person.rest;
        } else if (roll >= TALK.keepChance || person.act?.kind === 'talk') {
            person.act = null;
        }
    } else {
        person.act = person.habit;
    }
}

function lookAtOwnThing(person: CrowdPerson, party: Party): void {
    const { act } = person;
    const pointing = act?.kind === 'point';
    if (pointing || party.kind === 'sight') {
        const yaw = turnTo(person, party.sight!.x, party.sight!.z);
        person.pointYaw = clamp(yaw, -SIGHT.mostPointed, SIGHT.mostPointed);
        person.gaze = act?.kind === 'phone' ? { pitch: PHONE_PITCH } : { yaw, pitch: act?.pitch ?? SIGHT.pitch };
    } else {
        person.gaze = act?.pitch !== undefined ? { pitch: act.pitch, yaw: act.still ? 0 : undefined } : null;
    }
    if (pointing && party.timeLeft < SIGHT.stopPointing) {
        person.act = null;
    }
}
