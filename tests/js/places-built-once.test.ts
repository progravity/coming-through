// The park is built once, whoever asks for it and whenever.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePark } from './places/park.ts';

test('asking for the park again while it is being built does not build it twice', async () => {
    const park = makePark();
    const messages: string[] = [];
    const shares: number[] = [];
    let placed = 0;
    let placedAgain = 0;

    // someone leaves while it's being built, and comes back
    const first = park.build(() => {}, { onPlaced: () => { placed++; } });
    await park.build((message) => messages.push(message), { onPlaced: () => { placedAgain++; }, progress: (share) => shares.push(share) });
    await first;
    const parts = park.group.children.length;
    const placedOnce = placed;
    await park.build(() => {});

    assert.ok(placedOnce > 0 && parts > 0);
    assert.equal(placedAgain, 0);
    assert.equal(placed, placedOnce);
    assert.equal(park.group.children.length, parts);
    assert.equal(messages.at(-1), '');
    assert.equal(shares.at(-1), 1);
    assert.deepEqual(shares, shares.toSorted((a, b) => a - b));
});
