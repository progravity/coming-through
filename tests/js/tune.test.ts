// The values that /play?tune=1 can adjust. The panel itself has to be looked at in a browser.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { FOLLOW, SPEED } from '../../resources/js/game/player/tuning.ts';
import { adjust, describeValue, resetAll, VALUES, valuesAsText } from '../../resources/js/game/tune/values.ts';
import { Walk } from './crowd/walk.ts';

const named = (name: string) => VALUES.find((value) => value.name === name)!;
afterEach(resetAll);

test('every value starts as the tuning file has it, somewhere its slider can be', () => {
    for (const { get, least, most, name, step, usual } of VALUES) {
        assert.equal(get(), usual, name);
        assert.ok(usual >= least && usual <= most, name);
        const steps = (usual - least) / step;
        assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, `${name} is between two steps`);
    }
    assert.equal(new Set(VALUES.map(({ name }) => name)).size, VALUES.length);
});

test('a change counts at once, in the middle of a run', () => {
    const walk = new Walk().at(SPEED.top);
    walk.press('KeyW');
    walk.go(0.5);
    adjust(named('SPEED.top'), 7);
    adjust(named('MOMENTUM.buildsIn'), 4);
    walk.go(1.5);
    assert.equal(walk.player.speed, 7);
    adjust(named('SPEED.top'), 4);
    walk.go(0.5);
    assert.equal(walk.player.speed, 4);
});

test('nothing goes past its limits, and Reset puts everything back', () => {
    adjust(named('SPEED.top'), 100);
    assert.equal(SPEED.top, 8);
    adjust(named('FOLLOW.pullBack'), 0.1 + 0.2);
    assert.equal(FOLLOW.pullBack, 0.3);
    resetAll();
    for (const { get, name, usual } of VALUES) { assert.equal(get(), usual, name); }
});

test('the values are copied as text that names each one, and says which were changed', () => {
    adjust(named('SPEED.top'), 6);
    adjust(named('CLOSE_CALL.gap'), 0.25);
    const lines = valuesAsText('Seed pier').split('\n');
    assert.equal(lines.length, VALUES.length + 1);
    assert.equal(lines[0], 'Coming Through! Seed pier');
    assert.ok(lines.includes('SPEED.starting = 1.4  // Starting speed, 1.4 m/s'));
    assert.ok(lines.includes('SPEED.top = 6  // Top speed, 6.0 m/s  (was 6.5 m/s)'));
    assert.ok(lines.includes('CLOSE_CALL.gap = 0.25  // Widest gap, 0.25 m  (was 0.40 m)'));
    assert.equal(describeValue(named('CLOSE_CALL.gap'), 0.4), '0.40 m');
    assert.ok(lines.includes('LOOK_AFTER.on = 1  // They look round, on'));
    adjust(named('LOOK_AFTER.on'), 0);
    assert.match(valuesAsText(''), /LOOK_AFTER\.on = 0 .*off {2}\(was on\)/);
});
