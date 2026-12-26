// The rules for sprinting straight ahead through a crowd, for sprint-*.test.ts: people never hold the player up, nobody is passed
// through, and shouting opens a way.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeScene } from './scene.ts';
import { type Sprint, sprint } from './sprint.ts';

const SECONDS = 15;
const total = (all: Sprint[], count: (one: Sprint) => number) => all.reduce((sum, one) => sum + count(one), 0);

export function checkSprints(people: number, firstSeed: number, seeds: number): void {
    test(`${people} people, seeds ${firstSeed} to ${firstSeed + seeds - 1}: nobody holds the player up${people < 200 ? '' : ', and shouting saves bumps'}`, async () => {
        const scene = await makeScene({ seed: firstSeed });
        // once without shouting, and once shouting whenever it's ready
        const [silent, loud] = [false, true].map((shouting) => Array.from({ length: seeds }, (_, i) => {
            const seed = firstSeed + i;
            const result = sprint(scene, { seed, people, seconds: SECONDS, shouting, pool: scene.pool });
            const what = `seed ${seed}${shouting ? ', shouting' : ''}`;
            assert.ok(result.held <= 0.3, `${what}: held for ${result.held} s, until ${result.heldAt} s`);
            assert.ok(result.nearest > 0.75, `${what}: bodies got as near as ${result.nearest}`);
            return result;
        }));
        // with fewer people there are too few bumps in one file's runs to compare
        if (people < 200) { return; }
        const often = (all: Sprint[]) => total(all, ({ bumps }) => bumps) / total(all, ({ meters }) => meters);
        assert.ok(often(loud) < often(silent) * 0.9, `${often(loud)} bumps a meter with shouting, ${often(silent)} without`);
        assert.ok(often(loud) > often(silent) * 0.3, 'it opens a way, not an empty path');
        assert.ok(total(loud, ({ meters }) => meters) > total(silent, ({ meters }) => meters), 'and gets the player further');
    });
}
