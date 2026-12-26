// Which side someone in the player's way gives way to.
import type { Crowd } from '../crowd/crowd.ts';
import type { CrowdPerson } from '../crowd/person.ts';
import { roomToward } from '../crowd/room.ts';
import type { Player } from './player.ts';
import { SQUEEZE } from './tuning.ts';

const { abs } = Math;

/** The one they're already on, or right in front, the one with more room. 1 is to the left of the player's way. */
export function sideFor(person: CrowdPerson, player: Player, toX: number, toZ: number, crowd: Crowd): 1 | -1 {
    const left = (person.x - player.x) * toZ - (person.z - player.z) * toX;
    if (abs(left) > SQUEEZE.middle) { return left > 0 ? 1 : -1; }
    const roomOn = (side: number) => roomToward(person, toZ * side, -toX * side, SQUEEZE.looks, crowd);
    const more = roomOn(1) - roomOn(-1);
    if (abs(more) > SQUEEZE.more) { return more > 0 ? 1 : -1; }
    return left > 0 ? 1 : -1;
}
