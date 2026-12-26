// Bumping into people. Bumps are physical: how hard one is depends on how fast the two close and how heavy each is. The shove
// goes into the same balance and stepping that everyone walks with.
import { cos, hypot, sin } from '../core/dmath.ts';
import { SIM_DT } from '../core/time.ts';
import { isDistracted } from '../crowd/attention.ts';
import type { Crowd } from '../crowd/crowd.ts';
import type { CrowdPerson, Doing, Mover } from '../crowd/person.ts';
import { lookRound, type Reaction } from '../crowd/reactions.ts';
import { backToUsual, isPausing } from '../crowd/tasks.ts';
import { BODY_TYPES } from '../people/body-types.ts';
import { clamp } from '../shared/math.ts';
import { pick, type Random } from '../shared/seeded-random.ts';
import { cross } from '../shared/vectors.ts';
import type { PlayerAnnouncer } from './announcements.ts';
import { affect, speedUnder } from './effects.ts';
import { BUMPED, SORRY } from './lines.ts';
import type { Player } from './player.ts';
import { sideFor } from './sides.ts';
import {
    BUMP, CLOSING, GIRTH, OTHER_BUMPED, PARTY_LOOKS, PLAYER_BUMPED, SPEED, SQUEEZE, type Strength, WEIGHT,
} from './tuning.ts';
import type { PlayerView } from './view.ts';

const { max, min, sign, sqrt } = Math;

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

/** The same for someone in the crowd just now: turned sideways to let the player through, they reach less far. */
export const reachOf = (other: CrowdPerson): number => girth(other) * (other.task.name === 'aside' && other.task.narrow && other.task.stood > 0 ? GIRTH.sideways : 1);

export function strengthOf(closing: number): Strength {
    if (closing < CLOSING.bump) { return 'brush'; }
    return closing > CLOSING.hard ? 'hard' : 'bump';
}

/** Works out what touching someone does to them and the player. squeeze.ts then moves them apart. */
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
    const reach = playerReach + reachOf(other);
    if (distance >= reach || distance < 1e-4) { return; }
    other.lastTouch = time;
    const speedX = player.wx - other.wx;
    const speedZ = player.wz - other.wz;
    // At a sprint they're already well into each other by the end of the step. How hard it is goes by when they first touched.
    const since = touchedSince(dx, dz, speedX, speedZ, reach);
    const atX = dx + speedX * since;
    const atZ = dz + speedZ * since;
    const apart = hypot(atX, atZ);
    // from the player to them
    const nx = atX / apart;
    const nz = atZ / apart;
    const closing = speedX * nx + speedZ * nz;
    if (closing > CLOSING.any) { bump(player, other, nx, nz, closing, since, time, tools); }
}

/** How long ago in this step two people first touched, in seconds, from where they are now and how fast the player goes at the other. */
function touchedSince(dx: number, dz: number, speedX: number, speedZ: number, reach: number): number {
    const a = speedX * speedX + speedZ * speedZ;
    if (a < 1e-6) { return 0; }
    const b = dx * speedX + dz * speedZ;
    const c = dx * dx + dz * dz - reach * reach;
    return clamp((sqrt(max(0, b * b - a * c)) - b) / a, 0, SIM_DT);
}

/** Which side of someone facing `heading` a direction is on: 1 is their left. */
const sideOf = (heading: number, x: number, z: number): number => sign(cross([sin(heading), 0, cos(heading)], [x, 0, z])[1]) || 1;

/** `n` is the direction from the player to them when they touched, `since` seconds ago. */
function bump(player: Player, other: CrowdPerson, nx: number, nz: number, closing: number, since: number, time: number, tools: BumpTools): void {
    const { crowd, say } = tools;
    if (time - (other.lastBump ?? -Infinity) < BUMP.again) { return; }
    other.lastBump = time;
    const strength = strengthOf(closing);
    const distracted = isDistracted(other);
    const side = sideOf(other.head, -nx, -nz);
    const playerSide = sideOf(player.head, nx, nz);
    const { going, toX, toZ } = player.wish;
    if (going) {
        other.givesWayTo = sideFor(other, player, toX, toZ, crowd);
        other.givesWay = SQUEEZE.givesWayFor;
    }
    shove(player, other, nx, nz, closing, strength, side, playerSide);
    slowDown(player, strength, since);
    tools.announcer.announce('bump', { time, strength });
    tools.view.shake = clamp(closing * BUMP.shake, 0, BUMP.mostShake);

    if (strength !== 'brush') { backToUsual(other); }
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
    const [awayX, awayZ] = pastEachOther(player, other, nx, nz);
    other.kx = awayX * push * share * effect.pushed;
    other.kz = awayZ * push * share * effect.pushed;
    other.hit = { x: nx, z: nz, k: clamp(push * share * otherJolt.share, ...otherJolt.limits), twist: side * twist };
    if (!isPausing(other)) {
        other.v *= effect.keeps;
    }

    const back = push * (1 - share);
    player.hit = { x: -nx, z: -nz, k: clamp(back * playerJolt.share, ...playerJolt.limits), twist: playerSide * twist };
    if (player.wish.going) {
        // on past them, a little to the other side
        const { toX, toZ } = player.wish;
        const aside = -other.givesWayTo! * back * BUMP.playerAside;
        player.kx += toZ * aside;
        player.kz -= toX * aside;
    } else {
        player.kx -= nx * back * BUMP.playerPush;
        player.kz -= nz * back * BUMP.playerPush;
    }
}

/** Which way the other person is shoved: away from the player, and out of the way of one who goes on. */
function pastEachOther({ wish: { going, toX, toZ } }: Player, { givesWayTo }: CrowdPerson, nx: number, nz: number): [x: number, z: number] {
    if (!going) { return [nx, nz]; }
    const aside = max(0, nx * toX + nz * toZ) * BUMP.aside * givesWayTo!;
    const x = nx + toZ * aside;
    const z = nz - toX * aside;
    const length = hypot(x, z);
    return [x / length, z / length];
}

/** The player loses momentum and stumbles, but never slows to less than a walk. */
function slowDown(player: Player, strength: Strength, since: number): void {
    const { keeps, speed, stumblesFor, turning } = PLAYER_BUMPED[strength];
    player.momentum *= keeps;
    affect(player, { name: 'stumble', left: stumblesFor, speed, turning });
    player.speed = min(player.speed, speedUnder(player, SPEED.starting + player.momentum));
    if (strength === 'hard') {
        // they got no further than the other person
        player.x -= player.wx * since;
        player.z -= player.wz * since;
    }
}

function reactionTo(strength: Strength, other: CrowdPerson, side: number, distracted: boolean): Reaction {
    const { random } = other;
    const { looksFor, stopsFor, lasts, handsUntil } = OTHER_BUMPED[strength];
    const brush = strength === 'brush';
    const turnsRound = !brush && (strength === 'hard' || random() < BUMP.facesChance);
    const arm = side > 0 ? 'R' : 'L';
    return {
        age: 0,
        lookFor: looksFor,
        stopFor: stopsFor,
        lasts,
        faces: isPausing(other) ? !brush : turnsRound,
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
