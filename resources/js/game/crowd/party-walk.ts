// Moving a party along the path, and around whatever is in its way. The people in it follow.
import { clamp } from '../shared/math.ts';
import type { Party } from './party.ts';
import type { Solids } from './solids.ts';
import type { Surroundings } from './surroundings.ts';
import { PARTY, PARTY_SOLIDS, PARTY_STOPPED, PATH } from './tuning.ts';

const { abs, exp, max, min, sign, sin } = Math;

export function moveParty(party: Party, parties: readonly Party[], dt: number, walking: boolean, surroundings: Surroundings, solids: Solids): void {
    const going = walking && party.mode !== 'stop';
    const wanted = going ? party.pace * clamp(PARTY.waitFrom - furthestBehind(party, surroundings), PARTY.slowestWait, 1) : 0;
    party.speed += clamp(wanted - party.speed, -PARTY.slowDown * dt, PARTY.speedUp * dt);
    if (going) {
        party.z = surroundings.wrap(party.z + party.dir * party.speed * dt);
    }
    if (party.mode === 'stop') {
        const moved = surroundings.wrap(party.center!.z) - party.center!.z;
        if (moved) {
            party.z += moved;
            moveStop(party, moved);
        }
    }
    const drift = party.lane + PARTY.wander * sin(party.z * PARTY.wanderPerMeter + party.people[0].style.seed);
    party.aside *= exp(-dt * PARTY.forgetAside);
    if (going) {
        avoidSolids(party, dt, solids);
        avoidStopped(party, parties, dt, surroundings);
    }
    const aside = clamp((drift + party.aside - party.x) * PARTY.moveOver, -PARTY.fastestMoveOver, PARTY.fastestMoveOver);
    party.x = clamp(party.x + aside * dt * min(1, party.speed / PARTY.fullMoveOverSpeed), -PATH.partyEdge, PATH.partyEdge);
}

/** How far the last of them is behind their place. */
function furthestBehind({ people, z, dir }: Party, surroundings: Surroundings): number {
    let furthest = 0;
    for (const person of people) {
        furthest = max(furthest, surroundings.shortest(z + person.place[1] * dir - person.z) * dir);
    }
    return furthest;
}

/** Moves everyone in a party that has stopped along the path, with everything about their stop. */
export function moveStop(party: Party, moved: number): void {
    party.center!.z += moved;
    party.sight!.z += moved;
    for (const person of party.people) {
        person.z += moved;
        person.spot![1] += moved;
    }
}

function avoidSolids(party: Party, dt: number, solids: Solids): void {
    const { look, behind, extra, push, most } = PARTY_SOLIDS;
    solids.solidsNear(party.x, party.z, look, (dx, dz, r) => {
        const ahead = dz * party.dir;
        const room = r + PARTY_SOLIDS.room + party.people.length * PARTY_SOLIDS.roomPerPerson;
        if (ahead > -behind && ahead < look && abs(dx) < room) {
            // round the side nearer the middle of the path
            party.aside = clamp(party.aside - sign(party.x + dx) * (room - abs(dx) + extra) * push * dt, -most, most);
        }
    });
}

function avoidStopped(party: Party, parties: readonly Party[], dt: number, surroundings: Surroundings): void {
    const { look, behind, extra, push, most, noWayRound } = PARTY_STOPPED;
    for (const other of parties) {
        if (other.mode !== 'stop') { continue; }
        const { x, z } = other.center!;
        const ahead = surroundings.shortest(z - party.z) * party.dir;
        const dx = x - party.x;
        const around = other.people.length > 1 ? PARTY_STOPPED.aroundSeveral : PARTY_STOPPED.aroundOne;
        const room = PARTY_STOPPED.room + around + party.people.length * PARTY_STOPPED.roomPerPerson;
        if (ahead > -behind && ahead < look && abs(dx) < room) {
            const toNegative = (dx > 0 && party.x > -noWayRound) || party.x > noWayRound;
            party.aside = clamp(party.aside + (toNegative ? -1 : 1) * (room - abs(dx) + extra) * dt * push, -most, most);
        }
    }
}
