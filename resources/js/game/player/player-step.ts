// What the player does in one step: goes where they're asked, meets whoever is there, and is held up by what won't move.
import { atan2, cos, exp, hypot, sin, wrapAngle } from '../core/dmath.ts';
import { SIM_DT } from '../core/time.ts';
import { turnTo } from '../crowd/attention.ts';
import type { Party } from '../crowd/party.ts';
import { lookRound } from '../crowd/reactions.ts';
import { lerp, smoothstep } from '../shared/math.ts';
import { pick } from '../shared/seeded-random.ts';
import { type BumpTools, meetPeople } from './bumps.ts';
import type { Input, Lean } from './input.ts';
import { CUT } from './lines.ts';
import { advance, type Ground } from './obstacles.ts';
import type { Player } from './player.ts';
import { steer } from './steering.ts';
import { CUT_THROUGH, HELD_UP, SHOVED, SPEED, STEER, TURN } from './tuning.ts';

const { abs, max, min } = Math;

/** What the player's step needs to know, and may change. */
export interface PlayerTools extends BumpTools {
    input: Input;
    ground: Ground;
}

/** More than anyone's speed. */
const NO_LIMIT = 9;

/** `time` is the seconds since the run began. */
export function stepPlayer(player: Player, time: number, tools: PlayerTools): void {
    const dt = SIM_DT;
    const { crowd, ground, input, view } = tools;
    const lean = input.lean;
    const going = lean.far > STEER.deadZone;
    player.stagger = max(0, player.stagger - dt);
    ask(player, lean, going, view.yaw, dt);

    const { x: fromX, z: fromZ } = player;
    steer(player, player.wish, dt, ground);
    const path = player.head + player.slip;
    player.wx = sin(path) * player.speed;
    player.wz = cos(path) * player.speed;
    slide(player, dt, ground);
    player.v = player.speed < SPEED.still && !going ? 0 : player.speed;
    player.pv = max(player.v, hypot(player.kx, player.kz));
    player.meters += player.speed * dt;

    meetPeople(player, time, tools);
    if (!ground.open(player.x, player.z)) {
        // people can't push you through a wall either
        player.x = fromX;
        player.z = fromZ;
    }
    limitSpeed(player, fromX, fromZ, dt);
    for (const party of crowd.parties) { cutThrough(player, party, time, tools); }
    finishGestures(player, time);
}

/** Turns what the player asks for into somewhere to go. */
function ask(player: Player, lean: Lean, going: boolean, yaw: number, dt: number): void {
    const asked = atan2(-lean.x, lean.y);
    if (going) {
        const { lastAsked } = player;
        const same = lastAsked !== undefined && abs(wrapAngle(asked - lastAsked)) < STEER.newDirection;
        if (!same) {
            player.askedFor = player.speed < STEER.fromStanding ? 1 : 0;
        }
        player.askedFor += dt;
        // not the short way round, unlike above: past straight back it begins again
        const near = lastAsked !== undefined && abs(asked - lastAsked) <= STEER.newDirection;
        player.lastAsked = lerp(near ? lastAsked : asked, asked, STEER.follow);
    } else {
        player.askedFor = 0;
    }
    const share = abs(asked) > STEER.always ? 1 : lerp(STEER.firstShare, 1, smoothstep(STEER.growFrom, STEER.growTo, player.askedFor));
    const heading = yaw + asked * share;
    const top = (lean.hurry ? SPEED.hurrying : SPEED.walking) * (player.stagger > 0 ? SPEED.staggering : 1);
    player.headTo = going ? heading : player.head;
    player.wish = { heading, view: yaw, going, speed: lean.far * top, staggering: player.stagger > TURN.staggeringFrom, limit: player.limit };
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
    const path = player.head + player.slip;
    const made = ((player.x - fromX) * sin(path) + (player.z - fromZ) * cos(path)) / max(dt, 1e-4);
    player.made = lerp(player.made ?? player.speed, made, 1 - exp(-dt * HELD_UP.ease));
    const heldUp = player.stagger <= 0 && player.made < player.speed - HELD_UP.by;
    player.limit = heldUp ? max(0, player.made + HELD_UP.allowed) : min(NO_LIMIT, (player.limit ?? NO_LIMIT) + dt * HELD_UP.recover);
    if (player.limit > HELD_UP.free) {
        player.limit = NO_LIMIT;
    }
}

/** Walking through the middle of people who are talking: one of them says something, and they all look round. */
function cutThrough(player: Player, party: Party, time: number, { say }: PlayerTools): void {
    if (party.mode !== 'stop' || party.kind !== 'chat') { return; }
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
