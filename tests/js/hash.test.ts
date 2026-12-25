import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hasher } from '../../resources/js/game/core/hash.ts';

const hash = (fill: (hasher: Hasher) => void): string => {
    const hasher = new Hasher();
    fill(hasher);
    return hasher.digest();
};

test('the same things in the same order give the same hash, whatever the device', () => {
    const fill = (hasher: Hasher) => hasher.f64(Math.PI).u32(7).str('pier').bool(true);
    assert.equal(hash(fill), hash(fill));
    // written down, so that a change to the hash itself shows
    assert.equal(hash(() => {}), '811c9dc5050c5d1f');
    assert.equal(hash(fill), '2211547e86a28ec0');
});

test('the smallest change to a number shows', () => {
    const next = 1 + Number.EPSILON;
    assert.notEqual(hash((h) => h.f64(1)), hash((h) => h.f64(next)));
    assert.notEqual(hash((h) => h.f64(0)), hash((h) => h.f64(-0)));
    assert.notEqual(hash((h) => h.bool(true)), hash((h) => h.bool(false)));
});

test('order counts, and so does where one word ends and the next begins', () => {
    assert.notEqual(hash((h) => h.f64(1).f64(2)), hash((h) => h.f64(2).f64(1)));
    assert.notEqual(hash((h) => h.str('ab').str('c')), hash((h) => h.str('a').str('bc')));
});

test('many hashes of nearly the same thing are all different', () => {
    const seen = new Set(Array.from({ length: 20000 }, (_, i) => hash((h) => h.f64(i / 1000))));
    assert.equal(seen.size, 20000);
});

test('it is 16 characters, and can be read part of the way', () => {
    const hasher = new Hasher();
    const first = hasher.f64(3).digest();
    assert.match(first, /^[0-9a-f]{16}$/);
    assert.equal(hasher.digest(), first);
    assert.notEqual(hasher.f64(3).digest(), first);
});
