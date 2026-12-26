// The player's feet in quick turns at a walk: they go where the body went, and never tangle. player-legs.test.ts has the same at a run.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Mover } from './people/mover.ts';

const { hypot, PI, round } = Math;
const FRAME = 1 / 60;
/** How fast the player turns, in radians a second. */
const SPIN = 11;

test('in quick turns the feet stay under the body and to their own sides', () => {
    for (const speed of [1, 2]) {
        for (const spin of [SPIN, -SPIN]) {
            for (const quarters of [1, 2]) {
                for (let into = 0; into < 24; into += 3) {
                    const mover = new Mover('average', { runs: true });
                    mover.go(speed, 2 + into * FRAME);
                    const frames = round(quarters * PI / 2 / SPIN / FRAME);
                    for (let i = 0; i < frames + 40; i++) {
                        const { feet } = mover.step(speed, i < frames ? spin : 0);
                        for (const { local } of [feet.L, feet.R]) {
                            assert.ok(hypot(local.x, local.z) < 0.95, `a foot is ${hypot(local.x, local.z)} m from the body`);
                        }
                        // a planted foot is brought round in a moment, and until then it may be a little on the other side
                        assert.ok(feet.R.local.x - feet.L.local.x < 0.17, `legs cross by ${feet.R.local.x - feet.L.local.x} m`);
                        assert.ok(mover.joint('footL').distanceTo(mover.joint('footR')) > 0.06);
                    }
                }
            }
        }
    }
});
