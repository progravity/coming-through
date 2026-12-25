// The same seed and the same input give the same run on every preset and every graphics option. Each test file takes a share of
// them, because Node runs files side by side.
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyOptions, everyOption, makeScene, play, SEED } from './repeat.ts';

export async function checkOptions(part: number, parts: number): Promise<void> {
    const scene = await makeScene();
    const usual = play(scene, SEED);
    everyOption().filter((_, i) => i % parts === part - 1).forEach(([name, options]) => {
        test(`${name}: the same run`, () => {
            applyOptions(scene, options);
            assert.deepEqual(play(scene, SEED), usual);
        });
    });
}
