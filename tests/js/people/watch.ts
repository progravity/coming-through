// Watches the player's body frame by frame, and remembers the worst of everything someone playing would notice.
import type { Vector3 } from 'three';
import type { Motion } from '../../../resources/js/game/people/movement/motion.ts';
import type { BoneName } from '../../../resources/js/game/people/skeleton.ts';
import { wrapAngle } from '../../../resources/js/game/shared/math.ts';

const { abs, cos, hypot, max, min, PI, sin } = Math;
const SIDES = ['L', 'R'] as const;
const JOINTS = ['hips', 'neck', 'head', 'handL', 'handR', 'forearmL', 'forearmR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'] as const;

export interface Watched {
    joint(name: BoneName): Vector3;
    /** Where they are in the park. */
    place(): { x: number; z: number };
    /** The height of their hips when they stand. */
    hipsHeight: number;
}

/** Distances are in centimeters. */
export interface Worst {
    /** How much any joint's way of moving changes from one frame to the next, against the ground or the body, whichever is less. */
    jump: number;
    /** Which joint that was, and when. */
    jumped: string;
    /** How far a foot or knee is past the other one, on the wrong side. Below 0 there's room between them. */
    crossed: number;
    /** How far a planted foot is moved in one step. */
    slid: number;
    /** How far a planted foot is turned from the way they face, in degrees. */
    twisted: number;
    /** The lowest the hips get, as a share of their height when standing. */
    sunk: number;
    /** The lowest the toes and ankles get. */
    lowest: number;
    /** The longest they're off the ground, in seconds. */
    inAir: number;
    /** The furthest a foot gets from the body. */
    reached: number;
}

export class Watch {
    readonly worst: Worst = { jump: 0, jumped: '', crossed: -99, slid: 0, twisted: 0, sunk: 9, lowest: 99, inAir: 0, reached: 0 };
    private readonly who: Watched;
    private readonly every: number;
    private readonly before: { joints: Vector3[]; x: number; z: number }[] = [];
    private readonly feet = { L: { planted: false, x: 0, z: 0, slid: 0 }, R: { planted: false, x: 0, z: 0, slid: 0 } };
    private air = 0;
    private seconds = 0;

    constructor(who: Watched, every = 1 / 60) {
        this.who = who;
        this.every = every;
    }

    see(motion: Motion): void {
        const { before, every, feet, who, worst } = this;
        this.seconds += every;
        const { x, z } = who.place();
        before.push({ joints: JOINTS.map((name) => who.joint(name)), x, z });
        if (before.length > 3) { before.shift(); }
        if (before.length === 3) { this.compare(); }

        const c = cos(motion.facing);
        const s = sin(motion.facing);
        const aside = (name: BoneName) => {
            const at = who.joint(name);
            return (at.x - x) * c - (at.z - z) * s;
        };
        worst.crossed = max(worst.crossed, (aside('footR') - aside('footL')) * 100, (aside('shinR') - aside('shinL')) * 100);
        worst.sunk = min(worst.sunk, who.joint('hips').y / who.hipsHeight);
        this.air = motion.feet.L.planted || motion.feet.R.planted ? 0 : this.air + every;
        worst.inAir = max(worst.inAir, this.air);
        for (const side of SIDES) {
            const { planted, plant, yaw } = motion.feet[side];
            const was = feet[side];
            const foot = who.joint(`foot${side}`);
            worst.lowest = min(worst.lowest, foot.y * 100, who.joint(`toe${side}`).y * 100);
            worst.reached = max(worst.reached, hypot(foot.x - x, foot.z - z) * 100);
            if (planted) { worst.twisted = max(worst.twisted, abs(wrapAngle(yaw - motion.facing)) * 180 / PI); }
            was.slid = planted && was.planted ? was.slid + hypot(plant.x - was.x, plant.z - was.z) * 100 : 0;
            worst.slid = max(worst.slid, was.slid);
            Object.assign(was, { planted, x: plant.x, z: plant.z });
        }
    }

    private compare(): void {
        const { before: [a, b, c], seconds, worst } = this;
        for (const [k, name] of JOINTS.entries()) {
            const x = a.joints[k].x - 2 * b.joints[k].x + c.joints[k].x;
            const y = a.joints[k].y - 2 * b.joints[k].y + c.joints[k].y;
            const z = a.joints[k].z - 2 * b.joints[k].z + c.joints[k].z;
            // a body that stops short takes everything with it, which isn't a jump
            const beside = hypot(x - (a.x - 2 * b.x + c.x), y, z - (a.z - 2 * b.z + c.z));
            const jump = min(hypot(x, y, z), beside) * 100;
            if (jump > worst.jump) { Object.assign(worst, { jump, jumped: `${name} after ${seconds.toFixed(2)} s` }); }
        }
    }
}

/** The worst of several watches. */
export function worstOf(all: Worst[]): Worst {
    const most = (name: Exclude<keyof Worst, 'jumped'>) => max(...all.map((worst) => worst[name]));
    const least = (name: 'sunk' | 'lowest') => min(...all.map((worst) => worst[name]));
    const jump = most('jump');
    return {
        jump, jumped: all.find((worst) => worst.jump === jump)!.jumped, crossed: most('crossed'), slid: most('slid'), twisted: most('twisted'),
        sunk: least('sunk'), lowest: least('lowest'), inAir: most('inAir'), reached: most('reached'),
    };
}
