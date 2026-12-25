import assert from 'node:assert/strict';
import test from 'node:test';
import { everythingInThePark, findTouching, movedAlong, sharePost, type Touch } from './places/overlaps.ts';

const things = await everythingInThePark();
const describe = ({ a, b }: Touch) => `${a.label} and ${b.label}`;

/** Things that touch and shouldn't. Take one off the list when it's been moved. */
const KNOWN: string[] = [];

/** Leaves may touch leaves. These do, and are listed so that a new pair is noticed. */
const KNOWN_FOLIAGE = ['Pine, left 15.3 m, 82.4 m along and Pine, left 13.0 m, 83.3 m along'];

test('nothing in the park overlaps, except railings that share a post, and foliage', () => {
    const touches = findTouching(things).filter((touch) => !sharePost(touch));
    assert.deepEqual(touches.filter(({ foliage }) => !foliage).map(describe), KNOWN);
    assert.deepEqual(touches.filter(({ foliage }) => foliage).map(describe), KNOWN_FOLIAGE);
});

test('the overlap check notices a clash, even across the point where the park repeats', () => {
    const cart = things.find(({ name }) => name === 'Popcorn cart')!;
    const bush = things.find(({ name }) => name === 'Bushes')!;
    const shop = things.find(({ name }) => name === 'Toy shop')!;
    assert.equal(findTouching([cart, movedAlong(cart, 1.5)]).length, 1);
    assert.equal(findTouching([cart, movedAlong(cart, 118.5)]).length, 1);
    assert.equal(findTouching([cart, movedAlong(cart, 60)]).length, 0);
    // shut inside the shop, touching nothing
    const across = (shop.box.min[0] + shop.box.max[0]) / 2 - (bush.box.min[0] + bush.box.max[0]) / 2;
    const along = (bush.box.min[2] + bush.box.max[2]) / 2 - (shop.box.min[2] + shop.box.max[2]) / 2;
    const hidden = movedAlong(bush, along);
    hidden.triangles.forEach((value, i) => { hidden.triangles[i] = i % 3 === 0 ? value + across : value; });
    hidden.box.min[0] += across;
    hidden.box.max[0] += across;
    assert.equal(findTouching([shop, hidden]).length, 1);
});
