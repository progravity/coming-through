// Making way when the player shouts: a glance, a few quick steps to the nearer side, a moment there, and then on with whatever they
// were doing. player/shout.ts decides who hears it.
import { atan2, exp, hypot, wrapAngle } from '../core/dmath.ts';
import type { Player } from '../player/player.ts';
import { clamp, lerp } from '../shared/math.ts';
import { turnTo } from './attention.ts';
import type { CrowdPerson } from './person.ts';
import { roomToward, type RoomTools } from './room.ts';
import { backToUsual, type StepAside, type Usual } from './tasks.ts';
import { ASIDE, LOOK_ROUND } from './tuning.ts';

const { abs, max, min, PI, sign, sqrt } = Math;

/** The way that has to be clear: from the player, in a direction of length 1. */
export interface Line {
    x: number;
    z: number;
    toX: number;
    toZ: number;
    /** How far along it people hear. */
    reach: number;
}

/** Someone who heard, how far ahead they are, and how far to the left of the line. */
export interface Hearer {
    person: CrowdPerson;
    ahead: number;
    left: number;
}

interface Plan extends Hearer {
    side: 1 | -1;
    /** How far from the line they are, will be, and could be. */
    from: number;
    to: number;
    most: number;
}

/** Everyone who heard steps aside, or as far as there's room. `hurry` is from 0 to 1. */
export function makeWay(hearers: readonly Hearer[], line: Line, hurry: number, tools: RoomTools): void {
    const heard = new Set(hearers.map(({ person }) => person));
    const plans = hearers.map((hearer) => choose(hearer, line, (person) => heard.has(person), tools));
    for (const side of [1, -1] as const) { spread(plans.filter((plan) => plan.side === side)); }
    for (const plan of plans) { stepAside(plan, line, hurry); }
}

/** Which side, and how far. The nearer one, unless there's only room on the other. */
function choose({ person, ahead, left }: Hearer, { toX, toZ }: Line, ignoring: (person: CrowdPerson) => boolean, tools: RoomTools): Plan {
    const roomOn = (side: 1 | -1) => roomToward(person, toZ * side, -toX * side, ASIDE.looks, tools, ignoring);
    const plan = (side: 1 | -1): Plan => {
        const from = left * side;
        const most = from + roomOn(side);
        return { person, ahead, left, side, from, most, to: min(most, max(ASIDE.clear, from + ASIDE.least)) };
    };
    const nearer = plan(left > 0 ? 1 : -1);
    const other = plan(left > 0 ? -1 : 1);
    if (abs(left) < ASIDE.middle) {
        // right in the middle: where there's more room, or else on their own side of the party
        if (abs(nearer.most - other.most) > ASIDE.more) { return nearer.most > other.most ? nearer : other; }
        return person.place[0] * toZ * nearer.side < 0 ? other : nearer;
    }
    return nearer.to < ASIDE.narrow && other.to >= ASIDE.clear ? other : nearer;
}

/** People going to the same side don't end up in the same place: whoever is further out makes room, and if they can't, the nearer one stays further in. */
function spread(plans: Plan[]): void {
    plans.sort((a, b) => a.from - b.from);
    const beside = (a: Plan, b: Plan) => abs(a.ahead - b.ahead) < ASIDE.fromOthers;
    for (let i = 1; i < plans.length; i++) {
        for (let j = 0; j < i; j++) {
            if (beside(plans[i], plans[j])) { plans[i].to = min(plans[i].most, max(plans[i].to, plans[j].to + ASIDE.fromOthers)); }
        }
    }
    for (let i = plans.length - 1; i > 0; i--) {
        for (let j = 0; j < i; j++) {
            if (beside(plans[i], plans[j])) { plans[j].to = max(min(plans[j].from, plans[j].to), min(plans[j].to, plans[i].to - ASIDE.fromOthers)); }
        }
    }
}

function stepAside({ person, ahead, from, side, to }: Plan, { reach, toX, toZ, x, z }: Line, hurry: number): void {
    const { head, random, task } = person;
    const aside = to - from;
    const narrow = to < ASIDE.narrow;
    const facesAway = abs(turnTo(person, x, z)) > ASIDE.facesAway;
    const outward = atan2(toZ * side, -toX * side);
    // turned toward where they're going. Someone making themselves narrow turns all the way, or their back to it if that's nearer
    const turn = wrapAngle(outward - head);
    const sideways = abs(turn) > PI / 2 ? turn - sign(turn) * PI : turn;
    const then: Usual = task.name === 'aside' ? task.then : task.name;
    const act = task.name === 'aside' ? task.act : person.act;
    const next: StepAside = {
        name: 'aside',
        age: 0,
        wait: lerp(...ASIDE.reactsIn, clamp(ahead / reach)) + (facesAway ? ASIDE.behindLater : 0),
        then,
        act,
        byX: toZ * side * aside,
        byZ: -toX * side * aside,
        speed: ASIDE.fastest * lerp(ASIDE.calm, 1, hurry),
        face: wrapAngle(head + (narrow ? sideways : clamp(turn, -ASIDE.turns, ASIDE.turns))),
        toX,
        toZ,
        standFor: ASIDE.standFor + random() * ASIDE.standForRange,
        stood: 0,
        narrow,
    };
    person.task = next;
    person.reaction = null;
}

/** Whether someone is on their way aside, or standing there: they've noticed the player. */
export const isAside = ({ task }: CrowdPerson): boolean => task.name === 'aside' && task.age >= task.wait;

/** How fast their feet go: quickly, and once they're there until their feet are together again. */
export function stepsAsideAt({ pv, task, v }: CrowdPerson): number | undefined {
    if (task.name !== 'aside') { return pv; }
    if (task.stood > 0) { return task.stood < ASIDE.settlesFor ? ASIDE.settlesAt : pv; }
    return max(v, ASIDE.stepsAt);
}

/** Moves someone aside, or has them stand there, and returns the way to face. */
export function moveAside(person: CrowdPerson, task: StepAside, dt: number, player: Player | null, tools: RoomTools): number {
    const { speed, toX, toZ } = task;
    // they've walked on until they noticed, and a moment more before that turns into stepping aside
    const x = task.x ??= person.x + task.byX + person.wx * ASIDE.carriesOn;
    const z = task.z ??= person.z + task.byZ + person.wz * ASIDE.carriesOn;
    if (person.act && !person.act.still) { person.act = null; }
    look(person, player);
    const dx = x - person.x;
    const dz = z - person.z;
    const left = hypot(dx, dz);
    const goX = left > 0 ? dx / left : 0;
    const goZ = left > 0 ? dz / left : 0;
    // someone may have got in the way since, or they've been pushed: then this is far enough
    const free = left > ASIDE.arrived && person.givesWay === undefined ? roomToward(person, goX, goZ, left, tools) : 0;
    const wanted = free > ASIDE.arrived ? min(speed, sqrt(2 * ASIDE.slowsDown * free)) : 0;
    person.v += clamp(wanted - person.v, -ASIDE.slowsDown * dt, ASIDE.speedsUp * dt);
    if (free <= ASIDE.arrived) { person.v = 0; }
    const ease = 1 - exp(-dt * ASIDE.ease);
    person.wx += (goX * person.v - person.wx) * ease;
    person.wz += (goZ * person.v - person.wz) * ease;
    person.vx = 0;
    person.x += person.wx * dt;
    person.z += person.wz * dt;
    if (free <= ASIDE.arrived) {
        task.stood += dt;
        const passed = !player || (player.x - person.x) * toX + (player.z - person.z) * toZ > ASIDE.passed;
        if (task.stood > task.standFor && (passed || task.stood > ASIDE.longest)) { backToUsual(person); }
    }
    return task.face;
}

function look(person: CrowdPerson, player: Player | null): void {
    const yaw = player ? turnTo(person, player.x, player.z) : 0;
    person.gaze = player && abs(yaw) < LOOK_ROUND.most ? { yaw, pitch: LOOK_ROUND.pitch } : null;
}
