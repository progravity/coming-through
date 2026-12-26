// Momentum: what moving cleanly adds to the player's speed. It builds by itself while they keep going, close calls add to it, and
// turning sharply, bumping into people and standing still cost some.
import { hypot } from '../core/dmath.ts';
import type { Crowd } from '../crowd/crowd.ts';
import type { CrowdPerson } from '../crowd/person.ts';
import { clamp, smoothstep } from '../shared/math.ts';
import type { PlayerAnnouncer } from './announcements.ts';
import { girth } from './bumps.ts';
import type { Player } from './player.ts';
import { CLOSE_CALL, MOMENTUM, SPEED } from './tuning.ts';

const { max } = Math;

const mostMomentum = (): number => max(0, SPEED.top - SPEED.starting);

/** How fast they can go right now, in meters a second. */
export const fullSpeed = ({ momentum }: Player): number => SPEED.starting + momentum;

function setMomentum(player: Player, momentum: number): void {
    player.momentum = clamp(momentum, 0, mostMomentum());
}

/** Builds while they get on, and fades while they don't. Staggering does neither: the bump has cost them already. `lean` is how far they lean, 0 to 1. */
export function buildMomentum(player: Player, lean: number, dt: number): void {
    if (player.stagger > 0) { return; }
    const gettingOn = lean > 0 && player.made > MOMENTUM.still;
    const change = gettingOn ? lean / MOMENTUM.buildsIn : -1 / MOMENTUM.losesIn;
    setMomentum(player, player.momentum + change * mostMomentum() * dt);
}

/** The share of their momentum that a turn of this many radians leaves. */
export const keptInTurn = (turn: number): number => 1 - MOMENTUM.turnLoses * smoothstep(MOMENTUM.freeTurn, MOMENTUM.fullTurn, turn);

/** Pays for a turn as it's made: from this much left of it to that much. The whole of a turn costs the same however quickly it's made. */
export function payForTurn(player: Player, leftBefore: number, leftNow: number): void {
    if (leftNow < leftBefore) {
        player.momentum *= keptInTurn(leftBefore) / keptInTurn(leftNow);
    }
}

/** Looks for people the player has just gone past, closely and at speed. Call it after they've met everyone they touch. */
export function findCloseCalls(player: Player, time: number, { crowd, announcer }: { crowd: Crowd; announcer: PlayerAnnouncer }): void {
    const { neighbors, surroundings } = crowd;
    const reach = girth(player);
    const fast = player.speed > SPEED.top * CLOSE_CALL.fromShare;
    const row = neighbors.rowOf(surroundings.wrap(player.z));
    const last = neighbors.lastBeside(row);
    for (let i = neighbors.firstBeside(row); i <= last; i++) {
        for (const other of neighbors.rows[i]) {
            if (other.party === null) { continue; }
            const gap = passes(player, other, reach);
            if (gap === null || !fast || gap > CLOSE_CALL.gap) { continue; }
            if (time - (other.lastCloseCall ?? -Infinity) < CLOSE_CALL.again || time - (other.lastTouch ?? -Infinity) < CLOSE_CALL.touched) { continue; }
            other.lastCloseCall = time;
            setMomentum(player, player.momentum + CLOSE_CALL.adds);
            announcer.announce('closeCall', { time, gap });
        }
    }
}

/**
 * Whether the player went past someone in this step: they were getting nearer until now, and from now on get further apart. Returns
 * the gap between them, or null.
 */
function passes(player: Player, other: CrowdPerson, playerReach: number): number | null {
    const speedX = player.wx - other.wx;
    const speedZ = player.wz - other.wz;
    const speed = hypot(speedX, speedZ);
    const dx = other.x - player.x;
    const dz = other.z - player.z;
    const wasNearing = other.nearing === true;
    /** How far there is to go until they're nearest, if both keep going as they are. */
    const left = speed > CLOSE_CALL.passing ? (dx * speedX + dz * speedZ) / speed : 0;
    other.nearing = left > 0;
    const distance = hypot(dx, dz);
    // turning back from someone isn't going past them: they'd be ahead or behind, not beside
    const beside = -left < distance / 2;
    return wasNearing && speed > CLOSE_CALL.passing && left <= 0 && beside ? distance - playerReach - girth(other) : null;
}
