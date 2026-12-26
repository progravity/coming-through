// Moving one person in the crowd: walking in their place in the party and around others, or standing where they've stopped.
import { atan2, cos, exp, hypot, wrapAngle } from '../core/dmath.ts';
import type { Ahead } from '../people/movement/walker.ts';
import type { Player } from '../player/player.ts';
import { clamp, lerp } from '../shared/math.ts';
import { isDistracted } from './attention.ts';
import type { Neighbors } from './neighbors.ts';
import type { CrowdPerson, Movement, Passerby } from './person.ts';
import { slideFromShove } from './reactions.ts';
import { clearOf, pushOut, type Solids } from './solids.ts';
import { isAside, moveAside, stepsAsideAt } from './step-aside.ts';
import type { Surroundings } from './surroundings.ts';
import { isPausing, type StepAside } from './tasks.ts';
import {
    AROUND_PLAYER, MEASURED_SPEED, OWN_PARTY, PATH, PERSON_SOLIDS, PERSONAL_SPACE, SHOVE, SHUFFLING, SOLID_BODY, STRANGERS, TURNING, WALKING,
} from './tuning.ts';

const { abs, max, min, PI, sign } = Math;

/** What moving someone needs to know about the rest of the crowd. */
export interface WalkTools {
    neighbors: Neighbors;
    surroundings: Surroundings;
    solids: Solids;
}

// Kept between calls only to save making a new one for everyone on every frame.
/** What someone means to do about what's around them: how far to move aside, and how fast to go. */
const intent = { aside: 0, speed: 0 };

export function movePerson(person: CrowdPerson, dt: number, walking: boolean, player: Player | null, tools: WalkTools): void {
    if (person.givesWay !== undefined && (person.givesWay -= dt) <= 0) { person.givesWay = undefined; }
    let face = doTask(person, dt, walking, player, tools);
    const { reaction } = person;
    if (reaction?.faces && reaction.stopFor > 0) {
        face = atan2(player ? player.x - person.x : 0, player ? player.z - person.z : 1);
    }
    slideFromShove(person, dt, tools.solids);
    turnToward(person, face, dt);
    person.x = clamp(person.x, -PATH.edge, PATH.edge);
    pushOut(person, SOLID_BODY.radius, tools.solids, SOLID_BODY.pushOut * dt);
    measureSpeed(person, dt, tools.surroundings);
    planSteps(person);
}

/** Someone stepping aside or shoved takes quick steps, which end where they'll stop. */
function planSteps(person: CrowdPerson): void {
    person.stopsAt = undefined;
    const shoved = person.kx !== 0 || person.kz !== 0;
    if (shoved || person.givesWay !== undefined) {
        person.pv = max(person.pv ?? person.v, SHOVE.stepsAt);
        if (shoved && person.v < SHUFFLING.fastest) {
            person.stopsAt = { x: person.x + person.kx / SHOVE.fade, z: person.z + person.kz / SHOVE.fade };
        }
    } else if (isAside(person)) {
        person.pv = stepsAsideAt(person);
        const { x, z } = person.task as StepAside;
        if (x !== undefined && z !== undefined) { person.stopsAt = { x, z }; }
    }
}

/** Does the one thing they're doing for this step. Returns the way to face. */
function doTask(person: CrowdPerson, dt: number, walking: boolean, player: Player | null, tools: WalkTools): number {
    const { task } = person;
    let { name } = task;
    if (task.name === 'aside') {
        task.age += dt;
        if (task.age >= task.wait) { return moveAside(person, task, dt, player, tools); }
        // they haven't noticed yet
        name = task.then;
    }
    return name === 'pause' ? standAtSpot(person, dt) : walkInParty(person, dt, walking, tools);
}

/** Shuffles to their spot, or settles there. Returns the way to face. */
function standAtSpot(person: CrowdPerson, dt: number): number {
    const [x, z] = person.spot!;
    const dx = x - person.x;
    const dz = z - person.z;
    const distance = hypot(dx, dz);
    const wanted = distance > SHUFFLING.arrived && person.givesWay === undefined ? min(SHUFFLING.fastest, distance * SHUFFLING.rate) : 0;
    person.v += clamp(wanted - person.v, -SHUFFLING.slowDown * dt, SHUFFLING.speedUp * dt);
    const perMeter = distance > 0.001 ? person.v / distance : 0;
    const speedX = distance > SHUFFLING.still ? dx * perMeter : 0;
    const speedZ = distance > SHUFFLING.still ? dz * perMeter : 0;
    const ease = 1 - exp(-dt * SHUFFLING.ease);
    person.wx += (speedX - person.wx) * ease;
    person.wz += (speedZ - person.wz) * ease;
    if (distance <= SHUFFLING.arrived && person.v < SHUFFLING.still) {
        person.v = 0;
        person.wx *= SHUFFLING.settle;
        person.wz *= SHUFFLING.settle;
    }
    if (person.reaction && person.reaction.age < SHUFFLING.staggeredFor) {
        person.wx *= SHUFFLING.staggered;
        person.wz *= SHUFFLING.staggered;
    }
    person.x += person.wx * dt;
    person.z += person.wz * dt;
    return distance > SHUFFLING.faceSpotBeyond ? atan2(dx, dz) : person.face!;
}

/** Walks on toward their place in the party, around whoever and whatever is in the way. Returns the way to face. */
function walkInParty(person: CrowdPerson, dt: number, walking: boolean, tools: WalkTools): number {
    const { party, dir } = person;
    const [aside, ahead] = person.place;
    const { neighbors, solids, surroundings } = tools;
    const behind = surroundings.shortest(party.z + ahead * party.dir - person.z) * dir;
    const stopped = !walking || (person.reaction !== null && person.reaction.stopFor > 0);
    intent.speed = stopped ? 0 : clamp(party.speed + behind * WALKING.catchUp, 0, WALKING.fastest);
    intent.aside = 0;
    const row = neighbors.rowOf(person.z);
    const last = neighbors.lastBeside(row);
    for (let i = neighbors.firstBeside(row); i <= last; i++) {
        for (const other of neighbors.rows[i]) {
            if (other !== person) { stepAround(person, other, dt); }
        }
    }
    for (let i = neighbors.firstBeside(row); i <= last; i++) {
        for (const other of neighbors.rows[i]) {
            if (other !== person && other.party !== null) { easeApart(person, other, dt); }
        }
    }
    stepAroundSolids(person, solids);

    const givesWay = person.givesWay !== undefined;
    const lane = givesWay ? person.x : clamp(party.x + aside, -PATH.partyEdge, PATH.partyEdge);
    const wantedAside = clamp((lane - person.x) * WALKING.toLane + intent.aside, -WALKING.fastestAside, WALKING.fastestAside)
        * min(1, person.v / WALKING.fullAsideSpeed);
    person.vx += (wantedAside - person.vx) * (1 - exp(-dt * WALKING.asideEase));
    const face = (dir > 0 ? 0 : PI) + atan2(person.vx, max(WALKING.facingSpeed, person.v)) * dir;
    const facingIt = max(0, cos(wrapAngle(face - person.head)));
    const speed = intent.speed * (facingIt < WALKING.turnedAway ? facingIt * WALKING.turnedAwaySpeed : 1);
    person.v += clamp(speed - person.v, -WALKING.slowDown * dt, WALKING.speedUp * dt);
    person.x += person.vx * dt;
    person.z += dir * person.v * dt;
    person.wx = person.vx;
    person.wz = dir * person.v;
    // whoever has fallen behind one end comes back in at the other
    putDown(person, person.x, surroundings.wrap(person.z), solids);
    return face;
}

/** Adds what someone does about one other person near them to `intent`. */
function stepAround(person: CrowdPerson, other: Passerby, dt: number): void {
    const dx = other.x - person.x;
    const ahead = (other.z - person.z) * person.dir;
    const across = abs(dx);
    if (other.party === null) {
        stepAroundPlayer(person, dx, ahead, across);
    } else if (other.party === person.party) {
        if (across < OWN_PARTY.aside && abs(ahead) < OWN_PARTY.ahead) {
            intent.aside += (dx > 0 || (dx === 0 && person.place[0] < other.place[0]) ? -1 : 1) * (OWN_PARTY.aside - across) * OWN_PARTY.push;
        }
    } else {
        stepAroundStranger(person, other, dx, ahead, across, dt);
    }
}

function stepAroundPlayer(person: CrowdPerson, dx: number, ahead: number, across: number): void {
    const { behind, aside, mostUrgent, push, slow } = AROUND_PLAYER;
    if (person.givesWay !== undefined && ahead > 0 && across < aside) {
        // walking on would only push back
        intent.speed = 0;
        return;
    }
    if (isDistracted(person) || ahead < -behind || ahead > AROUND_PLAYER.ahead || across > aside) { return; }
    intent.aside += (dx > 0 ? -1 : 1) * (aside - across) * min(mostUrgent, AROUND_PLAYER.ahead - ahead) * push;
    if (ahead < slow.ahead && across < slow.aside) {
        intent.speed = min(intent.speed, slow.speed);
    }
}

function stepAroundStranger(person: CrowdPerson, other: CrowdPerson, dx: number, ahead: number, across: number, dt: number): void {
    if (across > STRANGERS.aside || ahead > STRANGERS.ahead || ahead < -STRANGERS.behind) { return; }
    const { party } = person;
    const away = dx > 0 || (dx === 0 && person.place[0] <= other.place[0]) ? -1 : 1;
    const closing = person.v - other.v * other.dir * person.dir;
    if (ahead > 0 && (closing > STRANGERS.closing || ahead < STRANGERS.near)) {
        const push = away * (STRANGERS.aside - across) * (STRANGERS.ahead - ahead) * STRANGERS.push;
        intent.aside += push;
        party.aside = clamp(party.aside + push * dt * STRANGERS.partyPush, -STRANGERS.mostPartyPush, STRANGERS.mostPartyPush);
        const { follow } = STRANGERS;
        if ((other.dir === person.dir || isPausing(other)) && ahead < follow.ahead && across < follow.aside) {
            intent.speed = min(intent.speed, other.v * follow.speed + (isPausing(other) ? follow.pastStanding : 0));
        }
    } else if (abs(ahead) < STRANGERS.behind) {
        intent.aside += away * (STRANGERS.beside.aside - across) * STRANGERS.beside.push;
    }
}

/** Moves someone aside, a little at a time, from anyone too close to them. */
function easeApart(person: CrowdPerson, other: CrowdPerson, dt: number): void {
    const dx = person.x - other.x;
    const distance = hypot(dx, person.z - other.z);
    if (distance >= PERSONAL_SPACE.near) { return; }
    const push = (PERSONAL_SPACE.near - distance) * PERSONAL_SPACE.push * dt;
    // one straight behind the other has no side to move to, so they use their side of the party
    const lined = abs(dx) < PERSONAL_SPACE.sameSpot;
    const side = lined ? person.place[0] || PERSONAL_SPACE.forced : dx;
    person.x += side / max(PERSONAL_SPACE.least, lined ? 1 : distance) * push;
}

function stepAroundSolids(person: CrowdPerson, solids: Solids): void {
    const { look, behind, straightOn, extra, reach, push } = PERSON_SOLIDS;
    solids.solidsNear(person.x, person.z, look, (dx, dz, r) => {
        const ahead = dz * person.dir;
        const room = r + PERSON_SOLIDS.room;
        if (ahead <= -behind || ahead >= look || abs(dx) >= room) { return; }
        // straight on, or further out than they are: round the side nearer the middle of the path
        const inward = abs(dx) < straightOn || dx * (person.x + dx) > 0;
        intent.aside += (inward ? -sign(person.x + dx) : -sign(dx)) * (room - abs(dx) + extra) * (reach - ahead) * push;
    });
}

/** Puts someone somewhere else, clear of anything solid, unless they're all but there. They didn't walk, so it doesn't count toward their speed. */
export function putDown(person: CrowdPerson, x: number, z: number, solids: Solids): void {
    if (x === person.x && abs(z - person.z) < 1) {
        person.z = z;
        return;
    }
    const clearX = clearOf(solids, x, z, SOLID_BODY.radius);
    person.wasX += clearX - person.x;
    person.wasZ += z - person.z;
    person.x = clearX;
    person.z = z;
}

function turnToward(person: CrowdPerson, face: number, dt: number): void {
    person.headTo = face;
    const fastest = isPausing(person) ? TURNING.standing : TURNING.walking;
    const turn = clamp(wrapAngle(face - person.head) * TURNING.rate, -fastest, fastest);
    person.spin += (turn - person.spin) * (1 - exp(-dt * TURNING.ease));
    person.head = wrapAngle(person.head + person.spin * dt);
}

/** How fast they really went, whatever they meant to do, so that their feet keep up. */
function measureSpeed(person: CrowdPerson, dt: number, surroundings: Surroundings): void {
    const { ease, most, heldUpBy } = MEASURED_SPEED;
    const follow = 1 - exp(-dt * ease);
    const moment = max(dt, 1e-4);
    const speedX = (person.x - person.wasX) / moment;
    const speedZ = surroundings.shortest(person.z - person.wasZ) / moment;
    person.rx = lerp(person.rx, clamp(speedX, -most, most), follow);
    person.rz = lerp(person.rz, clamp(speedZ, -most, most), follow);
    person.wasX = person.x;
    person.wasZ = person.z;
    if (!person.kx && !person.kz) {
        const real = hypot(person.rx, person.rz);
        person.pv = real < person.v - heldUpBy ? real : undefined;
    }
}

/** The longest a shove is still felt in where they'll be. */
const SHOVE_AHEAD = 0.25;

/** Shortens the way ahead to end where they'll stop. */
function noFurther({ x, z }: Movement, stopsAt: { x: number; z: number }, out: Ahead): void {
    const going = hypot(out.x, out.z);
    const left = hypot(stopsAt.x - x, stopsAt.z - z);
    if (going > left) {
        out.x *= left / going;
        out.z *= left / going;
    }
}

/** Where someone in the crowd will be, and facing, `seconds` from now: their feet land there. */
export function lookAhead(person: Movement, seconds: number, out: Ahead): Ahead {
    const shoved = min(seconds, SHOVE_AHEAD);
    const turn = wrapAngle(person.headTo - person.head);
    const mostTurn = TURNING.footsFastest * seconds;
    out.x = person.rx * seconds + person.kx * shoved;
    out.z = person.rz * seconds + person.kz * shoved;
    if (person.stopsAt) { noFurther(person, person.stopsAt, out); }
    out.h = person.head + clamp(turn * (1 - exp(-TURNING.footsRate * seconds)), -mostTurn, mostTurn);
    return out;
}
