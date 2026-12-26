// What the player does in one step: goes where they're asked, meets whoever is there, and is held up by what won't move.
import { atan2, cos, exp, hypot, sin, wrapAngle } from '../core/dmath.ts';
import { SIM_DT } from '../core/time.ts';
import { turnTo } from '../crowd/attention.ts';
import type { Party } from '../crowd/party.ts';
import { lookRound } from '../crowd/reactions.ts';
import { isAside } from '../crowd/step-aside.ts';
import { clamp, lerp } from '../shared/math.ts';
import { pick } from '../shared/seeded-random.ts';
import { type BumpTools, meetPeople } from './bumps.ts';
import { isStumbling, speedUnder, turningUnder, wearOff } from './effects.ts';
import type { Input, Lean } from './input.ts';
import { CUT } from './lines.ts';
import { advance, type Ground } from './obstacles.ts';
import { buildMomentum, findCloseCalls, fullSpeed, payForTurn } from './momentum.ts';
import type { Player } from './player.ts';
import { shoutIfAsked } from './shout.ts';
import { squeezePast } from './squeeze.ts';
import { thumbLimit } from './stages.ts';
import { steer } from './steering.ts';
import { CUT_THROUGH, HELD_UP, SHOVED, SPEED, STEER } from './tuning.ts';
import type { PlayerView } from './view.ts';

const { abs, max, min, sign } = Math;

/** What the player's step needs to know, and may change. */
export interface PlayerTools extends BumpTools {
    input: Input;
    ground: Ground;
}

/** `time` is the seconds since the run began. */
export function stepPlayer(player: Player, time: number, tools: PlayerTools): void {
    const dt = SIM_DT;
    const { crowd, ground, input, view } = tools;
    const { lean } = input;
    const going = lean.far > STEER.deadZone;
    wearOff(player, dt);
    ask(player, lean, going, view);

    const { x: fromX, z: fromZ, wish } = player;
    const leftBefore = turnLeft(player);
    steer(player, wish, dt, ground);
    if (going) { payForTurn(player, leftBefore, turnLeft(player)); }
    player.wx = sin(player.head) * player.speed;
    player.wz = cos(player.head) * player.speed;
    slide(player, dt, ground);
    player.v = player.speed < SPEED.still && !going ? 0 : player.speed;
    player.pv = max(player.v, hypot(player.kx, player.kz));
    player.meters += player.speed * dt;

    meetPeople(player, time, tools);
    player.heldTo = undefined;
    squeezePast(player, dt, crowd, ground);
    if (!ground.open(player.x, player.z)) {
        // people can't push you through a wall either
        player.x = fromX;
        player.z = fromZ;
    }
    shoutIfAsked(player, input.takeShout(), time, dt, tools);
    findCloseCalls(player, time, tools);
    limitSpeed(player, fromX, fromZ, dt);
    buildMomentum(player, going ? thumbLimit(lean.far) : 0, dt);
    for (const party of crowd.parties) { cutThrough(player, party, time, tools); }
    finishGestures(player, time);
}

const turnLeft = ({ head, wish }: Player): number => abs(wrapAngle(wish.heading - head));

/**
 * Turns what the player asks for into somewhere to go. A direction counts from where the camera faced when it was first asked for:
 * the camera swings round behind them, and what they're holding must go on meaning the same.
 */
function ask(player: Player, lean: Lean, going: boolean, view: PlayerView): void {
    const asked = atan2(-lean.x, lean.y);
    const moved = player.asked === undefined ? Infinity : wrapAngle(asked - player.asked);
    if (!going || abs(moved) > STEER.newDirection) {
        player.asked = going ? asked : undefined;
        player.swung = 0;
    } else {
        // a thumb that moves takes the way the camera faces now into account by as much as it moves, so that nothing ever jumps
        const further = max(0, abs(moved) - STEER.heldStill);
        player.asked = wrapAngle(player.asked! + sign(moved) * further);
        player.swung += view.swung;
        player.swung -= clamp(player.swung, -further, further);
    }
    const heading = wrapAngle(view.yaw - player.swung + asked);
    const speed = speedUnder(player, min(fullSpeed(player), thumbLimit(lean.far)));
    player.headTo = going ? heading : player.head;
    player.wish = { heading, toX: sin(heading), toZ: cos(heading), view: view.yaw, going, speed, turning: turningUnder(player), limit: player.limit };
}

/** Slides on from a shove as it wears off. */
function slide(player: Player, dt: number, ground: Ground): void {
    const fade = exp(-dt * SHOVED.fade);
    player.kx *= fade;
    player.kz *= fade;
    if (hypot(player.kx, player.kz) < SHOVED.over) {
        player.kx = 0;
        player.kz = 0;
    }
    if (player.kx || player.kz) {
        advance(player, player.kx * dt, player.kz * dt, ground);
    }
}

/** Held up by someone standing there: slows to the pace the player is really making, so that the feet don't walk on without them. */
function limitSpeed(player: Player, fromX: number, fromZ: number, dt: number): void {
    const { head, speed, wish } = player;
    const made = ((player.x - fromX) * sin(head) + (player.z - fromZ) * cos(head)) / dt;
    player.short = lerp(player.short, speed - made, 1 - exp(-dt * HELD_UP.ease));
    player.made = speed - player.short;
    const heldUp = !isStumbling(player) && player.short > max(HELD_UP.by, speed * HELD_UP.byShare);
    if (heldUp) {
        player.limit = max(0, player.made) + HELD_UP.allowed;
    } else if (player.limit !== undefined) {
        player.limit += dt * HELD_UP.recover;
        if (player.limit > wish.speed) { player.limit = undefined; }
    }
    // pushing past someone, they keep to a walk, or to that person's pace if it's faster
    if (player.heldTo !== undefined && player.heldTo < wish.speed) { player.limit = min(player.limit ?? Infinity, player.heldTo); }
}

/** Walking through the middle of people who are talking: one of them says something, and they all look round. */
function cutThrough(player: Player, party: Party, time: number, { say }: PlayerTools): void {
    if (party.mode !== 'stop' || party.kind !== 'chat' || party.people.some(isAside)) { return; }
    const { x, z } = party.center!;
    if (hypot(x - player.x, z - player.z) >= CUT_THROUGH.within || time - (party.cutAt ?? -Infinity) <= CUT_THROUGH.again) { return; }
    party.cutAt = time;
    say(pick(party.random, party.people), CUT, CUT_THROUGH.speaksAfter);
    for (const person of party.people) {
        person.reaction ??= lookRound(CUT_THROUGH.lookFor, 0, CUT_THROUGH.lasts);
    }
}

function finishGestures(player: Player, time: number): void {
    if (player.act && time > player.handUntil!) {
        player.act = null;
    }
    const { lookingAt } = player;
    player.gaze = lookingAt && time < player.lookUntil! ? { yaw: turnTo(player, lookingAt.x, lookingAt.z), pitch: 0 } : null;
}
