import assert from 'node:assert/strict';
import test from 'node:test';
import { expected, makeParkCode } from './places/park.ts';
import { objectPrints, parkPrints } from './places/record.ts';
import { tileDrawings } from './places/tile-drawing.ts';
import { rng } from '../../resources/js/game/shared/seeded-random.ts';

const code = makeParkCode();

test('every tile is still painted the same', async () => {
    assert.deepEqual(await tileDrawings(code.tiles), expected.tiles);
});

test('every object still has the same shape, colors and moving parts', async () => {
    assert.deepEqual(code.objects.map(({ key }) => key), Object.keys(expected.objects));
    for (const { key } of code.objects) {
        assert.deepEqual(await objectPrints(code, key, rng), expected.objects[key], key);
    }
});

test('the park is still set out the same, and people can go to the same places', async () => {
    const prints = await parkPrints(code);
    for (const [name, was] of Object.entries(expected.park)) {
        assert.deepEqual(prints[name], was, name);
    }
});
