// Momentum: what moving cleanly adds to the player's speed. It builds by itself while they keep going, close calls add to it, and
// turning sharply, bumping into people and standing still cost some.
import { hypot } from '../core/dmath.ts';
import { isOnPhone, turnTo } from '../crowd/attention.ts';
import type { CrowdPerson } from '../crowd/person.ts';
import { lookAfter } from '../crowd/reactions.ts';
import { isAside } from '../crowd/step-aside.ts';
import { LOOK_AFTER } from '../crowd/tuning.ts';
import { clamp, smoothstep } from '../shared/math.ts';
import { type BumpTools, girth, type Say } from './bumps.ts';
import { isStumbling } from './effects.ts';
import { MISSED } from './lines.ts';
import type { Player } from './player.ts';
import { speedAfter } from './stages.ts';
import { CLOSE_CALL, MOMENTUM, SPEED } from './tuning.ts';

const { max, min } = Math;

const mostMomentum = (): number => max(0, SPEED.top - SPEED.starting);

/** How fast they can go right now, in meters a second. */
export const fullSpeed = ({ momentum }: Player): number => SPEED.starting + momentum;

function setMomentum(player: Player, momentum: number): void {
    player.momentum = clamp(momentum, 0, mostMomentum());
}

/**
 * Builds along the curve in stages.ts while they get on, from wherever on it they are, and fades while they don't. A thumb pushed only
 * partway builds it up to its `limit`, in meters a second, and lets whatever is above that fade. Staggering does neither: the bump has
 * cost them already.
 */
export function buildMomentum(player: Player, limit: number, dt: number): void {
    if (isStumbling(player)) { return; }
    const now = fullSpeed(player);
    const gettingOn = player.made > MOMENTUM.still;
    if (gettingOn && now <= limit) {
        // behind someone it waits, or they'd run into them again and again
        if (player.limit !== undefined) { return; }
        setMomentum(player, min(speedAfter(now, dt), limit) - SPEED.starting);
        return;
    }
    const least = gettingOn ? limit - SPEED.starting : 0;
    setMomentum(player, max(least, player.momentum - mostMomentum() / MOMENTUM.losesIn * dt));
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
export function findCloseCalls(player: Player, time: number, { crowd, announcer, say }: Pick<BumpTools, 'crowd' | 'announcer' | 'say'>): void {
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
            if (LOOK_AFTER.on && player.speed >= LOOK_AFTER.fromSpeed) { startle(player, other, say); }
        }
    }
}

/** Someone who was only just missed looks round after the player, and now and then says something. */
function startle(player: Player, other: CrowdPerson, say: Say): void {
    if (other.reaction || isAside(other)) { return; }
    const onPhone = isOnPhone(other);
    if (onPhone && other.random() < LOOK_AFTER.lateChance) { return; }
    other.reaction = lookAfter(turnTo(other, player.x, player.z) > 0 ? 1 : -1, onPhone);
    if (other.random() < LOOK_AFTER.speaksChance) { say(other, MISSED, LOOK_AFTER.speaksAfter + (onPhone ? LOOK_AFTER.late : 0)); }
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
