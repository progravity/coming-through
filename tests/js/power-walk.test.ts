// The player's power walk: what must be so at any speed for it to look like someone walking absurdly fast, and never like running,
// tiptoeing or crouching. How it looks has to be looked at.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { SPEED } from '../../resources/js/game/player/tuning.ts';
import { BONE_INDEX } from '../../resources/js/game/people/skeleton.ts';
import type { BodyTypeName } from '../../resources/js/game/people/body-types.ts';
import { rollPerson } from '../../resources/js/game/people/recipe.ts';
import { rng } from '../../resources/js/game/shared/seeded-random.ts';
import { clamp } from '../../resources/js/game/shared/math.ts';
import { moves } from './people/moves.ts';

const { abs, cos, hypot, max, min, PI, sin } = Math;
const FRAME = 1 / 60;

/** Walks someone of the player's kind, straight on until told otherwise. */
function set(type: BodyTypeName = 'average') {
    const walker = moves.make(rollPerson(5, { type }), rng(1));
    const random = rng(2);
    const at = { x: 0, z: 0, head: 0 };
    let time = 0;
    Object.assign(walker, { brisk: true, size: 1, lod: 0, head: 0, headTo: 0, spin: 0, v: 0, kx: 0, kz: 0 });
    walker.ahead = (seconds, out) => Object.assign(out, { x: sin(at.head) * walker.v * seconds, z: cos(at.head) * walker.v * seconds, h: at.head });
    const step = (speed: number, spin = 0) => {
        at.head += spin * FRAME;
        at.x += sin(at.head) * speed * FRAME;
        at.z += cos(at.head) * speed * FRAME;
        time += FRAME;
        Object.assign(walker, { v: speed, head: at.head, headTo: at.head, spin, power: clamp((speed - SPEED.starting) / (SPEED.top - SPEED.starting)) });
        walker.mesh.position.set(at.x, 0, at.z);
        if (walker.motion) { moves.pose(walker, FRAME, time, random); } else { moves.runUp(walker, time, random); }
        walker.mesh.updateMatrixWorld(true);
        return walker.motion!;
    };
    const place = (name: keyof typeof BONE_INDEX) => walker.bones[BONE_INDEX[name]].getWorldPosition(new Vector3());
    return { at, place, step };
}

/** How far a joint is bent, from the three places along the limb. 0 is straight. */
const bend = (a: Vector3, b: Vector3, c: Vector3) => b.clone().sub(a).angleTo(c.clone().sub(b));

for (const type of ['average', 'plus', 'athletic', 'petite'] as const) {
    for (const speed of [2.5, 4, 5.5]) {
        test(`${type} at ${speed} m/s: about the right steps, always a foot on the ground, heels first and straight legs`, () => {
            const { place, step } = set(type);
            for (let i = 0; i < 120; i++) { step(speed); }
            let landings = 0;
            let flying = 0;
            let straightest = PI;
            const landed = { L: true, R: true };
            const heights: number[] = [];
            const elbows: number[] = [];
            const seconds = 6;
            for (let i = 0; i < seconds / FRAME; i++) {
                const { feet } = step(speed);
                if (!feet.L.planted && !feet.R.planted) { flying++; }
                heights.push(place('hips').y);
                elbows.push(bend(place('upperArmL'), place('forearmL'), place('handL')));
                for (const side of ['L', 'R'] as const) {
                    const foot = feet[side];
                    if (foot.planted && !landed[side]) {
                        landings++;
                        assert.ok(foot.pitch < -0.1, `lands on the heel, not at ${foot.pitch}`);
                    }
                    landed[side] = foot.planted;
                    if (foot.planted && abs(foot.local.z) < 0.08) {
                        straightest = min(straightest, bend(place(`thigh${side}`), place(`shin${side}`), place(`foot${side}`)));
                    }
                }
            }
            assert.equal(flying, 0, 'frames with both feet off the ground');
            const steps = landings / seconds;
            assert.ok(steps > 2.4 && steps < 5.5, `${steps} steps a second`);
            assert.ok(max(...heights) - min(...heights) < 0.09, `the hips go up and down ${max(...heights) - min(...heights)} m`);
            assert.ok(straightest < 0.4, `the leg is bent ${straightest} as it passes under the body`);
            if (speed === SPEED.top) {
                assert.ok(steps > 4.5, `${steps} steps a second at top speed`);
                assert.ok(min(...elbows) > 1.1 && max(...elbows) < 2.1, `elbows bent from ${min(...elbows)} to ${max(...elbows)}`);
            }
        });
    }
}

test('in quick turns the feet stay under the body and to their own sides', () => {
    for (const speed of [2.5, 5.5]) {
        for (const spin of [11, -11]) {
            for (const quarter of [1, 2]) {
                for (let into = 0; into < 24; into += 3) {
                    const { at, place, step } = set();
                    for (let i = 0; i < 120 + into; i++) { step(speed); }
                    const frames = Math.round(quarter * PI / 2 / 11 / FRAME);
                    for (let i = 0; i < frames + 40; i++) {
                        const { feet } = step(speed, i < frames ? spin : 0);
                        for (const { local } of [feet.L, feet.R]) {
                            assert.ok(hypot(local.x, local.z) < 0.95, `a foot is ${hypot(local.x, local.z)} m from ${JSON.stringify(at)}`);
                        }
                        // a planted foot is brought round in a moment, and until then it may be a little on the other side
                        assert.ok(feet.R.local.x - feet.L.local.x < 0.17, `legs cross by ${feet.R.local.x - feet.L.local.x} m`);
                        const apart = place('footL').distanceTo(place('footR'));
                        assert.ok(apart > 0.06, `ankles only ${apart} m apart`);
                    }
                }
            }
        }
    }
});
