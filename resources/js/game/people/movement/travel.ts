// How the body is traveling: where it has got to since the last moment, which way it faces, how it leans into a sidestep, and
// what a shove does to it.
import { clamp, smoothstep, wrapAngle } from '../../shared/math.ts';
import type { Foot, Motion } from './motion.ts';
import { easing, type Feel, springTo } from './spring.ts';
import { turnHips } from './turning.ts';
import type { Shove, Walker } from './walker.ts';

const { abs, cos, hypot, max, min, sin } = Math;

/** Further than this at once is being put somewhere else, not walking: their feet go with them. */
const PUT_ELSEWHERE = 1;
/** How quickly the legs of someone who runs follow the speed they're making, and the most that changes, in meters a second each second. */
const SPEED_SHOWS = { rate: 45, most: 45 };

const SPEEDING_UP: Feel = { frequency: 9, damping: 1 };
const TURNING: Feel = { frequency: 7, damping: 1 };
const SLIDE: Feel = { frequency: 13, damping: 1 };
const TIP: Feel = { frequency: 7, damping: 1 };
/** How far the body leans into a sidestep, and the most it does. */
const TIP_INTO = 0.012;
const MOST_TIP = 0.035;

/** How the upper body springs back from a shove. */
const JOLT: Feel = { frequency: 7.5, damping: 0.36 };
const JOLT_TWIST: Feel = { frequency: 8, damping: 0.4 };
/** How far a shove knocks it: forward or back, sideways, round, and down at the knees. */
const KNOCK = { pitch: 2.6, roll: 2.4, twist: 2.2, down: 0.16 };
/** How much a shove throws the arms out, how fast they come down, and how quickly they show it. */
const FLAIL = { from: 0.55, fades: 1.15, shows: 11 };

export function travel(walker: Walker, motion: Motion, dt: number): void {
    const { now } = motion;
    const { position, rotation } = walker.mesh;
    const faced = motion.facing;
    const { x, z } = position;
    let dx = (x - motion.seenX) / walker.size;
    let dz = (z - motion.seenZ) / walker.size;
    motion.seenX = x;
    motion.seenZ = z;
    if (walker.tread) {
        motion.facing = 0;
        dx = 0;
        dz = walker.v / walker.size * dt;
    } else {
        if (walker.ahead) {
            motion.facing = walker.head!;
            motion.lead = 0;
        } else {
            turnHips(walker, motion, dt);
        }
        rotation.y = motion.facing;
        if (hypot(dx, dz) > PUT_ELSEWHERE) {
            carry(motion.feet.L, dx, dz);
            carry(motion.feet.R, dx, dz);
            motion.x += dx;
            motion.z += dz;
            dx = 0;
            dz = 0;
        }
    }
    motion.x += dx;
    motion.z += dz;

    const speed = walker.runs && !walker.tread ? speedMade(motion, dx, dz, dt) : (walker.pv ?? walker.v) / walker.size;
    now.gaining = (speed - motion.speed) / dt;
    now.speed = speed;
    now.speedX = dx / dt;
    now.speedZ = dz / dt;
    springTo(motion.speedingUp, clamp((speed - motion.speed) / dt, -2, 2), SPEEDING_UP, dt);
    motion.speed = speed;
    now.turned = wrapAngle(motion.facing - faced) / dt;
    springTo(motion.turning, clamp(now.turned, -2, 2), TURNING, dt);
    if (walker.tread) {
        motion.lead = 0;
    }
    motion.facingNext = walker.headTo ?? walker.head ?? motion.facing;
    now.turningFar = smoothstep(0.2, 0.9, abs(motion.lead));
}

/** How fast someone who runs is really getting on, so that their legs never run on without them. Being jostled doesn't make them twitch. */
const speedMade = ({ speed }: Motion, dx: number, dz: number, dt: number): number => (
    speed + clamp((hypot(dx, dz) / dt - speed) * easing(SPEED_SHOWS.rate, dt), -SPEED_SHOWS.most * dt, SPEED_SHOWS.most * dt)
);

function carry(foot: Foot, dx: number, dz: number): void {
    for (const place of [foot.plant, foot.from, foot.aim]) {
        place.x += dx;
        place.z += dz;
    }
}

/** Moving sideways, the body leans into it, as it must to push off, and the feet step out and close up underneath. */
export function leanAside(motion: Motion): void {
    const { now } = motion;
    const { dt, speedX, speedZ } = now;
    const aside = speedX * cos(motion.facing) - speedZ * sin(motion.facing);
    const forward = speedX * sin(motion.facing) + speedZ * cos(motion.facing);
    springTo(motion.slide, clamp(aside, -1.6, 1.6), SLIDE, dt);
    springTo(motion.tip, clamp(motion.slide.v * TIP_INTO, -MOST_TIP, MOST_TIP), TIP, dt);
    now.sideways = smoothstep(0.12, 0.95, abs(motion.slide.x));
    motion.forward += (clamp(forward / max(0.2, hypot(aside, forward)), 0, 1) - motion.forward) * easing(7, dt);
}

/** The upper body is knocked along by a shove and springs back while the feet catch up. */
export function feelShoves(walker: Walker, motion: Motion): void {
    const { dt } = motion.now;
    if (walker.hit) {
        knock(motion, walker.hit);
        walker.hit = null;
    }
    springTo(motion.joltPitch, 0, JOLT, dt);
    springTo(motion.joltRoll, 0, JOLT, dt);
    springTo(motion.joltTwist, 0, JOLT_TWIST, dt);
    motion.flail = max(0, motion.flail - dt * FLAIL.fades);
    motion.flailShown += (motion.flail - motion.flailShown) * easing(FLAIL.shows, dt);
}

function knock(motion: Motion, { x, z, k, twist }: Shove): void {
    const c = cos(motion.facing);
    const s = sin(motion.facing);
    const aside = x * c - z * s;
    const forward = x * s + z * c;
    motion.joltPitch.v += forward * k * KNOCK.pitch;
    motion.joltRoll.v -= aside * k * KNOCK.roll;
    motion.joltTwist.v += twist * k * KNOCK.twist;
    motion.flail = min(1, motion.flail + k * FLAIL.from);
    if (motion.hipsPlaced) {
        motion.hipHeight.v -= k * KNOCK.down;
    }
}

/** The jolt as the body shows it, which is never more than it could take. */
export const joltPitch = (motion: Motion): number => clamp(motion.joltPitch.x, -0.6, 0.6);
export const joltRoll = (motion: Motion): number => clamp(motion.joltRoll.x, -0.5, 0.5);
export const joltTwist = (motion: Motion): number => clamp(motion.joltTwist.x, -0.7, 0.7);
