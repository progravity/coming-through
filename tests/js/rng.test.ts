import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng, hashString, parseSeed } from '../../resources/js/game/core/rng.ts';

test('rng forks are stable regardless of draw order', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 100; i++) b.next();
    assert.equal(a.fork('spawn').next(), b.fork('spawn').next());
    assert.notEqual(a.fork('spawn').next(), a.fork('recipe').next());
    assert.equal(parseSeed('123'), 123);
    assert.equal(parseSeed('4294967295'), 4294967295);
    assert.equal(parseSeed('pier'), hashString('pier'));
    assert.notEqual(parseSeed('pier'), parseSeed('Pier'));
    const r = new Rng(7); for (let i = 0; i < 1000; i++) { const v = r.next(); assert.ok(v >= 0 && v < 1); assert.ok(r.int(3, 5) >= 3 && r.int(3, 5) <= 5); }
});
