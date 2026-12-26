// The same seed and the same input give the same run on every size of screen, with the Crowd lab's Savings off, and with the camera
// looking elsewhere.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeScene, play, SEED } from './crowd/repeat.ts';

const [computer, phone, tiny] = await Promise.all([makeScene(), makeScene({ width: 390, height: 844 }), makeScene({ width: 200, height: 90 })]);
const usual = play(computer, SEED);

test('a phone and a tiny window: the same run', () => {
    assert.deepEqual(play(phone, SEED), usual);
    assert.deepEqual(play(tiny, SEED), usual);
});

test('a window that changes size: the same run', () => {
    const before = ({ stage: { camera } }: typeof computer, i: number) => { camera.aspect = i % 100 < 50 ? 0.5 : 2; };
    assert.deepEqual(play(computer, SEED, { before }), usual);
});

test('without the savings: the same run', () => {
    computer.cast.detail.savings = false;
    const hashes = play(computer, SEED);
    computer.cast.detail.savings = true;
    assert.deepEqual(hashes, usual);
});
