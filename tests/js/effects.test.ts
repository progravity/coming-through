// What affects the player for a while and then wears off. For now that's only stumbling.
import assert from 'node:assert/strict';
import test from 'node:test';
import { affect, type Effect, isStumbling, speedUnder, turningUnder, wearOff } from '../../resources/js/game/player/effects.ts';
import { SPEED } from '../../resources/js/game/player/tuning.ts';

const stumble = (left: number, speed: number, turning = 1): Effect => ({ name: 'stumble', left, speed, turning });

test('an effect slows them and how fast they turn, until it has worn off', () => {
    const player = { effects: [] as Effect[] };
    assert.equal(speedUnder(player, 6), 6);
    assert.equal(turningUnder(player), 1);
    affect(player, stumble(0.2, 0.5, 0.7));
    assert.equal(speedUnder(player, 6), 3);
    assert.equal(turningUnder(player), 0.7);
    for (let i = 0; i < 11; i++) { wearOff(player, 1 / 60); }
    assert.ok(isStumbling(player));
    wearOff(player, 1 / 60);
    assert.ok(!isStumbling(player));
    assert.equal(speedUnder(player, 6), 6);
});

test('the same effect again never adds up: it lasts as long as the longer one, and is as strong as the stronger', () => {
    const player = { effects: [] as Effect[] };
    affect(player, stumble(0.4, 0.5, 0.5));
    affect(player, stumble(0.2, 0.7, 0.7));
    affect(player, stumble(0.05, 0.9));
    assert.deepEqual(player.effects, [stumble(0.4, 0.5, 0.5)]);
});

test('nothing slows them below a normal walk, or speeds up someone who was slower', () => {
    const player = { effects: [stumble(1, 0.1)] };
    assert.equal(speedUnder(player, 6), SPEED.starting);
    assert.equal(speedUnder(player, 0.6), 0.6);
});
