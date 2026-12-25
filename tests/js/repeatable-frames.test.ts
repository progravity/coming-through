// The same seed and the same input give the same run at any frame rate, and however it's interrupted.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeScene, play, SEED, type Showing } from './crowd/repeat.ts';

const scene = await makeScene();
const usual = play(scene, SEED);

const ways: Record<string, Showing> = {
    '30 frames a second': { frame: () => 1 / 30 },
    '114 frames a second': { frame: () => 1 / 114 },
    '144 frames a second': { frame: () => 1 / 144 },
    'uneven frames': { frame: (i) => [0.004, 0.031, 0.0167, 0.052, 0.009, 0.24, 0.0166, 0][i * 5 % 8] },
    'frames too long to keep up with': { frame: () => 0.4 },
    'a pause for the options menu': {
        before({ promenade }, i) {
            if (i !== 300) { return; }
            promenade.pause(true);
            for (let k = 0; k < 90; k++) { promenade.showAgain(); }
            promenade.pause(false);
        },
    },
    'a hidden tab': { frame: (i) => (i === 350 ? 45 : 1 / 60) },
};

test('the run being repeated is a lively one', () => {
    assert.equal(usual.length, 14);
    assert.equal(new Set(usual).size, 14);
    assert.ok(scene.promenade.player!.bumps > 2, `only ${scene.promenade.player!.bumps} bumps`);
});

for (const [name, way] of Object.entries(ways)) {
    test(`${name}: the same run`, () => assert.deepEqual(play(scene, SEED, way), usual));
}

test('other seeds give other runs', () => {
    const others = [SEED + 1, SEED + 2].map((seed) => play(scene, seed));
    for (let second = 0; second < 14; second++) {
        assert.equal(new Set([usual, ...others].map((hashes) => hashes[second])).size, 3);
    }
});
