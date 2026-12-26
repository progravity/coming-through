// Getting past people. Nobody holds the player up: whoever is in the way gives way to one side, a little at a time, and moves whoever is
// behind them along. If they can't, the player goes round them. Only solid things stop the player, and nobody is pushed into one.
import { hypot } from '../core/dmath.ts';
import type { Crowd } from '../crowd/crowd.ts';
import type { CrowdPerson } from '../crowd/person.ts';
import { pushOut } from '../crowd/solids.ts';
import { PATH, SOLID_BODY } from '../crowd/tuning.ts';
import { clamp } from '../shared/math.ts';
import { girth, reachOf, weigh } from './bumps.ts';
import { advance, type Ground } from './obstacles.ts';
import type { Player } from './player.ts';
import { sideFor } from './sides.ts';
import { SPEED, SQUEEZE } from './tuning.ts';

const { max, min, sqrt } = Math;

/** Someone near enough to matter, and where they were before any pushing. */
interface Near {
    person: CrowdPerson;
    reach: number;
    x: number;
    z: number;
    pushed: boolean;
}

/** Moves the player and everyone around them apart. Call it after bumps, once the player has moved. */
export function squeezePast(player: Player, dt: number, crowd: Crowd, ground: Ground): void {
    const near = whoIsNear(player, crowd);
    if (!near.some(({ person, reach }) => hypot(person.x - player.x, person.z - player.z) < reach + SQUEEZE.letsGo)) { return; }
    const { going, toX, toZ } = player.wish;
    if (going) { giveWay(player, near, toX, toZ, dt, crowd); }
    for (let i = 0; i < SQUEEZE.rounds; i++) {
        for (const one of near) { pushFromPlayer(player, one, going); }
        for (let a = 0; a < near.length; a++) {
            for (let b = a + 1; b < near.length; b++) { pushApart(near[a], near[b]); }
        }
        for (const one of near) {
            if (one.pushed) { settle(one, dt, crowd); }
        }
    }
    for (const one of near) {
        if (one.pushed) { one.person.givesWay = SQUEEZE.givesWayFor; }
    }
    for (const { person, reach } of near) { goRound(player, person, reach, dt, ground); }
}

function whoIsNear(player: Player, { neighbors, surroundings }: Crowd): Near[] {
    const near: Near[] = [];
    const row = neighbors.rowOf(surroundings.wrap(player.z));
    const last = neighbors.lastBeside(row);
    for (let i = neighbors.firstBeside(row); i <= last; i++) {
        for (const person of neighbors.rows[i]) {
            if (person.party === null || hypot(person.x - player.x, person.z - player.z) > SQUEEZE.near) { continue; }
            near.push({ person, reach: girth(player) + reachOf(person), x: person.x, z: person.z, pushed: person.kx !== 0 || person.kz !== 0 });
        }
    }
    return near;
}

/** Whoever is touched ahead of the player moves to one side. Behind someone going their way, the player keeps to their pace while they do. */
function giveWay(player: Player, near: Near[], toX: number, toZ: number, dt: number, crowd: Crowd): void {
    const touching = player.limit === undefined ? SQUEEZE.touching : SQUEEZE.letsGo;
    for (const one of near) {
        const { person, reach } = one;
        const dx = person.x - player.x;
        const dz = person.z - player.z;
        const distance = hypot(dx, dz);
        const ahead = dx * toX + dz * toZ;
        if (distance > reach + touching || ahead <= 0) { continue; }
        one.pushed = true;
        if (person.givesWay === undefined || person.givesWayTo === undefined) { person.givesWayTo = sideFor(person, player, toX, toZ, crowd); }
        const along = person.wx * toX + person.wz * toZ;
        const follows = along >= SPEED.starting;
        const aside = (follows ? SQUEEZE.asideFollowed : SQUEEZE.aside) * dt;
        person.x += toZ * person.givesWayTo * aside;
        person.z -= toX * person.givesWayTo * aside;
        if (ahead > distance * SQUEEZE.straightAhead) {
            player.heldTo = min(player.heldTo ?? Infinity, max(SPEED.starting, along));
        }
    }
}

/** While the player goes somewhere, the others do all of the moving. Otherwise the lighter of the two does more of it. */
function pushFromPlayer(player: Player, one: Near, going: boolean): void {
    const { person, reach } = one;
    const dx = person.x - player.x;
    const dz = person.z - player.z;
    const distance = hypot(dx, dz);
    const over = reach * SQUEEZE.closest - distance;
    if (over <= 0 || distance < 1e-4) { return; }
    const share = going ? 1 : weigh(player) / (weigh(player) + weigh(person));
    person.x += dx / distance * over * share;
    person.z += dz / distance * over * share;
    one.pushed = true;
}

function pushApart(a: Near, b: Near): void {
    if (!a.pushed && !b.pushed) { return; }
    const dx = b.person.x - a.person.x;
    const dz = b.person.z - a.person.z;
    const distance = hypot(dx, dz);
    const over = SQUEEZE.apart - distance;
    if (over <= 0 || distance < 1e-4) { return; }
    const half = over / 2 / distance;
    a.person.x -= dx * half;
    a.person.z -= dz * half;
    b.person.x += dx * half;
    b.person.z += dz * half;
    a.pushed = true;
    b.pushed = true;
}

/** Nobody is moved faster than they could step, off the path or into anything solid. */
function settle({ person, x, z }: Near, dt: number, { solids }: Crowd): void {
    const dx = person.x - x;
    const dz = person.z - z;
    const moved = hypot(dx, dz);
    const most = SQUEEZE.fastest * dt;
    if (moved > most) {
        person.x = x + dx * most / moved;
        person.z = z + dz * most / moved;
    }
    person.x = clamp(person.x, -PATH.edge, PATH.edge);
    pushOut(person, SOLID_BODY.radius, solids);
}

/** Someone who couldn't get out of the way is gone round, as something solid would be. */
function goRound(player: Player, person: CrowdPerson, reach: number, dt: number, ground: Ground): void {
    const least = reach * SQUEEZE.least;
    const dx = person.x - player.x;
    const dz = person.z - player.z;
    const distance = hypot(dx, dz);
    if (distance >= least || distance < 1e-4) { return; }
    const { going, toX, toZ } = player.wish;
    if (going) {
        const ahead = dx * toX + dz * toZ;
        const left = dx * toZ - dz * toX;
        // the other way from where they went
        const side = -(person.givesWayTo ?? (left > 0 ? 1 : -1));
        const aside = min(sqrt(max(0, least * least - ahead * ahead)) + left * side, SQUEEZE.round * dt);
        if (aside > 0) { advance(player, toZ * side * aside, -toX * side * aside, ground); }
    }
    const nowX = person.x - player.x;
    const nowZ = person.z - player.z;
    const now = hypot(nowX, nowZ);
    if (now < least && now > 1e-4) { advance(player, -nowX / now * (least - now), -nowZ / now * (least - now), ground); }
}
