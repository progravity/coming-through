// Bumping into people. Bumps are physical: how hard one is depends on how fast the two close and how heavy each is. The shove
// goes into the same balance and stepping that everyone walks with.
import { cos, hypot, sin } from '../core/dmath.ts';
import { isDistracted } from '../crowd/attention.ts';
import type { Crowd } from '../crowd/crowd.ts';
import type { CrowdPerson, Doing, Mover } from '../crowd/person.ts';
import { lookRound, type Reaction } from '../crowd/reactions.ts';
import { BODY_TYPES } from '../people/body-types.ts';
import { clamp } from '../shared/math.ts';
import { pick, type Random } from '../shared/seeded-random.ts';
import { cross } from '../shared/vectors.ts';
import type { PlayerAnnouncer } from './announcements.ts';
import { BUMPED, SORRY } from './lines.ts';
import type { Player } from './player.ts';
import {
    BUMP, CLOSING, GIRTH, OTHER_BUMPED, PARTY_LOOKS, PLAYER_BUMPED, RUBBING, SHOVED, type Strength, WEIGHT,
} from './tuning.ts';
import type { PlayerView } from './view.ts';

const { max, sign } = Math;

/** Someone says one of these lines, after `delay` seconds. Which one makes no difference to anyone, so it isn't decided here. */
export type Say = (who: Mover, lines: readonly string[], delay: number) => void;

/** What bumping into people changes, besides them and the player. */
export interface BumpTools {
    crowd: Crowd;
    view: PlayerView;
    say: Say;
    announcer: PlayerAnnouncer;
}

const bodyType = ({ body }: Mover) => BODY_TYPES[body.o.type];

export function weigh(who: Mover): number {
    const { sex, heavy } = bodyType(who);
    return (sex === 'f' ? WEIGHT.female : WEIGHT.male) * (1 + heavy * WEIGHT.heavy) * who.size;
}

/** From the middle of someone's body to its side, in meters. */
export const girth = (who: Mover): number => GIRTH.least + GIRTH.byWidth * who.body.B.wide * (1 + max(0, bodyType(who).heavy) * GIRTH.heavy);

export function strengthOf(closing: number): Strength {
    if (closing < CLOSING.bump) { return 'brush'; }
    return closing > CLOSING.hard ? 'hard' : 'bump';
}

/** Moves the player and whoever they touch apart, and works out what that does to both. */
export function meetPeople(player: Player, time: number, tools: BumpTools): void {
    const { neighbors, surroundings } = tools.crowd;
    const reach = girth(player);
    const row = neighbors.rowOf(surroundings.wrap(player.z));
    const last = neighbors.lastBeside(row);
    for (let i = neighbors.firstBeside(row); i <= last; i++) {
        for (const other of neighbors.rows[i]) {
            if (other.party !== null) { touch(player, other, reach, time, tools); }
        }
    }
}

function touch(player: Player, other: CrowdPerson, playerReach: number, time: number, tools: BumpTools): void {
    const dx = other.x - player.x;
    const dz = other.z - player.z;
    const distance = hypot(dx, dz);
    const reach = playerReach + girth(other);
    if (distance >= reach || distance < 1e-4) { return; }
    other.lastTouch = time;
    // from the player to them
    const nx = dx / distance;
    const nz = dz / distance;
    const closing = (player.wx - other.wx) * nx + (player.wz - other.wz) * nz;
    const playerWeight = weigh(player);
    const share = playerWeight / (playerWeight + weigh(other));
    const overlap = reach - distance;
    player.x -= nx * overlap * (1 - share);
    player.z -= nz * overlap * (1 - share);
    other.x = clamp(other.x + nx * overlap * share, -SHOVED.edge, SHOVED.edge);
    other.z += nz * overlap * share;
    if (closing > CLOSING.any) {
        bump(player, other, nx, nz, closing, time, tools);
    } else if (closing > 0) {
        player.speed = max(0, player.speed - closing * RUBBING * max(0, nx * sin(player.head) + nz * cos(player.head)));
    }
}

/** Which side of someone facing `heading` a direction is on: 1 is their left. */
const sideOf = (heading: number, x: number, z: number): number => sign(cross([sin(heading), 0, cos(heading)], [x, 0, z])[1]) || 1;

function bump(player: Player, other: CrowdPerson, nx: number, nz: number, closing: number, time: number, tools: BumpTools): void {
    const { say } = tools;
    if (time - (other.lastBump ?? -Infinity) < BUMP.again) { return; }
    other.lastBump = time;
    const strength = strengthOf(closing);
    const distracted = isDistracted(other);
    const side = sideOf(other.head, -nx, -nz);
    const playerSide = sideOf(player.head, nx, nz);
    shove(player, other, nx, nz, closing, strength, side, playerSide);
    tools.announcer.announce('bump', { time, strength });
    tools.view.shake = clamp(closing * BUMP.shake, 0, BUMP.mostShake);

    other.act = null;
    other.reaction = reactionTo(strength, other, side, distracted);
    const brush = strength === 'brush';
    if (!brush || other.random() < BUMP.brushSpeaksChance) {
        say(other, BUMPED[distracted ? 'distracted' : strength], BUMP.speaksAfter);
    }
    if (brush) { return; }
    player.bumps++;
    if (player.random() < BUMP.sorryChance) {
        say(player, SORRY, BUMP.sorryAfter);
    }
    player.act = { [playerSide > 0 ? 'L' : 'R']: 'palm' };
    player.handUntil = time + BUMP.playerHand;
    player.lookingAt = other;
    player.lookUntil = time + BUMP.playerLooks;
    for (const friend of other.party.people) {
        if (friend !== other && !friend.reaction) {
            const lookFor = PARTY_LOOKS.lookFor + friend.random();
            friend.reaction = lookRound(lookFor, PARTY_LOOKS.stopFor, PARTY_LOOKS.lasts + friend.random());
        }
    }
}

/** The lighter of the two gets more of it. */
function shove(player: Player, other: CrowdPerson, nx: number, nz: number, closing: number, strength: Strength, side: number, playerSide: number): void {
    const { otherJolt, playerJolt, twist } = BUMP;
    const push = clamp(closing, ...BUMP.push);
    const playerWeight = weigh(player);
    const share = playerWeight / (playerWeight + weigh(other));
    const effect = OTHER_BUMPED[strength];
    other.kx = nx * push * share * effect.pushed;
    other.kz = nz * push * share * effect.pushed;
    other.hit = { x: nx, z: nz, k: clamp(push * share * otherJolt.share, ...otherJolt.limits), twist: side * twist };
    if (!other.still) {
        other.v *= effect.keeps;
    }

    const back = push * (1 - share);
    player.hit = { x: -nx, z: -nz, k: clamp(back * playerJolt.share, ...playerJolt.limits), twist: playerSide * twist };
    player.kx -= nx * back * BUMP.playerPush;
    player.kz -= nz * back * BUMP.playerPush;
    player.speed *= PLAYER_BUMPED[strength].keeps;
    player.momentum *= PLAYER_BUMPED[strength].keeps;
    player.stagger = PLAYER_BUMPED[strength].staggersFor;
}

function reactionTo(strength: Strength, { still, random }: CrowdPerson, side: number, distracted: boolean): Reaction {
    const { looksFor, stopsFor, lasts, handsUntil } = OTHER_BUMPED[strength];
    const brush = strength === 'brush';
    const turnsRound = !brush && (strength === 'hard' || random() < BUMP.facesChance);
    const arm = side > 0 ? 'R' : 'L';
    return {
        age: 0,
        lookFor: looksFor,
        stopFor: stopsFor,
        lasts,
        faces: still ? !brush : turnsRound,
        act: brush ? null : gestureAt(arm, distracted, random),
        actFrom: BUMP.handsAfter,
        actUntil: handsUntil,
        actBegun: false,
        actOver: false,
    };
}

/** Someone who was distracted says sorry with a hand. Anyone else makes something of it. */
function gestureAt(arm: 'L' | 'R', distracted: boolean, random: Random): Doing {
    if (distracted) { return { [arm]: 'palm' }; }
    // listed twice to come up more often
    return pick<Doing>(random, [{ L: 'whatup', R: 'whatup' }, { L: 'whatup', R: 'whatup' }, { [arm]: 'rub' }, { L: 'hips', R: 'hips' }]);
}
