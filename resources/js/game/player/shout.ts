// "Coming through!" People ahead who hear it step aside, and then it has to recharge.
import { cos, hypot, sin } from '../core/dmath.ts';
import { isOnPhone } from '../crowd/attention.ts';
import { type Hearer, makeWay } from '../crowd/step-aside.ts';
import type { CrowdPerson } from '../crowd/person.ts';
import { clamp, lerp } from '../shared/math.ts';
import type { BumpTools } from './bumps.ts';
import { MAKING_WAY, SHOUT as WORDS } from './lines.ts';
import type { Player } from './player.ts';
import { SHOUT, SPEED } from './tuning.ts';

const { abs, max } = Math;

/** Recharges, and shouts if that's asked for. Too soon does nothing but show that it's too soon. */
export function shoutIfAsked(player: Player, asked: boolean, time: number, dt: number, tools: BumpTools): void {
    player.recharging = max(0, player.recharging - dt);
    if (!asked) { return; }
    if (player.recharging > 0) {
        player.refused = time;
        return;
    }
    player.recharging = SHOUT.recharge;
    const heard = whoHears(player, tools);
    makeWay(heard, { x: player.x, z: player.z, ...wayOf(player), reach: SHOUT.reach }, clamp(player.speed / SPEED.top), tools.crowd);
    tools.say(player, WORDS, 0);
    player.act = { [player.style.side > 0 ? 'L' : 'R']: 'palm' };
    player.handUntil = time + SHOUT.hand;
    answer(heard.map(({ person }) => person), tools);
    tools.announcer.announce('shout', { time, heard: heard.length });
}

/** The way they're going, or face when standing. */
function wayOf({ head, wx, wz }: Player): { toX: number; toZ: number } {
    const speed = hypot(wx, wz);
    return speed > SPEED.still ? { toX: wx / speed, toZ: wz / speed } : { toX: sin(head), toZ: cos(head) };
}

/** Everyone in the wedge ahead, the nearest first, but not people on their phones. */
export function whoHears(player: Player, { crowd: { people } }: Pick<BumpTools, 'crowd'>): Hearer[] {
    const { x, z } = player;
    const { toX, toZ } = wayOf(player);
    const hearers: Hearer[] = [];
    for (const person of people) {
        const dx = person.x - x;
        const dz = person.z - z;
        const ahead = dx * toX + dz * toZ;
        const left = dx * toZ - dz * toX;
        if (ahead <= 0 || ahead > SHOUT.reach || abs(left) > lerp(...SHOUT.aside, ahead / SHOUT.reach) || isOnPhone(person)) { continue; }
        hearers.push({ person, ahead, left });
    }
    return hearers.sort((a, b) => a.ahead - b.ahead);
}

/** A few of them say something, but no more than two. */
function answer(people: CrowdPerson[], { say }: BumpTools): void {
    let left = SHOUT.mostAnswers;
    for (const person of people) {
        if (left && person.random() < SHOUT.answersChance) {
            say(person, MAKING_WAY, SHOUT.answersAfter + (person.task.name === 'aside' ? person.task.wait : 0));
            left--;
        }
    }
}
