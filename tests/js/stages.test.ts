// The five stages of motion and the curve that speed builds along through them, for a reader who wants to know the rules.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { speedAfter, stageAt, thumbLimit } from '../../resources/js/game/player/stages.ts';
import { SPEED, STAGES } from '../../resources/js/game/player/tuning.ts';
import { adjust, resetAll, VALUES } from '../../resources/js/game/tune/values.ts';
import { AHEAD, Walk } from './crowd/walk.ts';

const { abs, max, PI } = Math;
const near = (value: number, expected: number, give: number, what: string) => assert.ok(abs(value - expected) <= give, `${what}: ${value}, not ${expected}`);
const set = (name: string, value: number) => adjust(VALUES.find((one) => one.name === name)!, value);
afterEach(resetAll);

/** When each stage is reached, in seconds after setting off. */
const REACHED = [[2, 0.5], [2.5, 1], [4, 3], [6.5, 7]] as const;

test('they set off at 1.4 m/s within 0.1 seconds, and reach every stage on time', () => {
    const walk = new Walk();
    walk.press('KeyW');
    const setOff = walk.until(() => walk.player.speed >= 1.4);
    assert.ok(setOff <= 0.1, `it took ${setOff} s`);
    let seconds = setOff;
    for (const [speed, on] of REACHED) {
        seconds += walk.until(() => walk.player.speed >= speed - 1e-9);
        near(seconds, on, 0.1, `seconds until ${speed} m/s`);
    }
    walk.go(5);
    near(walk.player.speed, 6.5, 1e-9, 'speed from then on');
});

test('speed never pauses, falls or lurches on the way up, wherever the sliders are', () => {
    for (const starting of [1, 1.4, 2.4]) {
        for (const jogsIn of [0.2, 1, 3]) {
            for (const top of [4, 6.5, 8]) {
                for (const buildsIn of [4, 7, 15]) {
                    set('SPEED.starting', starting);
                    set('MOMENTUM.jogsIn', jogsIn);
                    set('SPEED.top', top);
                    set('MOMENTUM.buildsIn', buildsIn);
                    const who = `${starting} to ${top} in ${buildsIn} s, jogging in ${jogsIn} s`;
                    const steepest = 3 * max((SPEED.jogging - starting) / jogsIn, (top - SPEED.jogging) / (buildsIn - jogsIn));
                    let speed = starting;
                    let gained = 0;
                    for (let i = 1; i <= buildsIn * 60; i++) {
                        const next = speedAfter(speed, 1 / 60);
                        assert.ok(next > speed || next === top, `${who}: no faster after ${i} steps`);
                        assert.ok((next - speed) * 60 <= steepest + 1e-6, `${who}: a lurch after ${i} steps`);
                        // no corner anywhere, which would show as a jump in how fast it builds
                        if (i > 1 && next < top) { assert.ok(abs(next - speed - gained) * 60 < steepest * 0.3, `${who}: a corner after ${i} steps`); }
                        gained = next - speed;
                        speed = next;
                        if (i === Math.round(jogsIn * 60)) { near(speed, SPEED.jogging, 0.01, who); }
                    }
                    near(speed, top, 0.01, who);
                }
            }
        }
    }
});

test('building in many small steps or one long one comes to the same', () => {
    for (const from of [1.4, 2, 2.49, 3.3, 6]) {
        let speed = from;
        for (let i = 0; i < 90; i++) { speed = speedAfter(speed, 1 / 60); }
        near(speed, speedAfter(from, 1.5), 1e-5, `from ${from}`);
    }
});

test('momentum lost or gained lands them somewhere else on the curve, and it builds on from there', () => {
    // seconds from there to top speed, going by the curve
    for (const [speed, left] of [[1.4, 7], [2, 6.5], [2.5, 6], [4, 4]] as const) {
        const walk = new Walk().at(6.5);
        walk.press('KeyW');
        walk.go(0.2);
        walk.player.momentum = speed - SPEED.starting;
        near(walk.until(() => walk.player.speed >= 6.5 - 1e-9), left, 0.1, `seconds from ${speed} m/s to the top`);
    }
});

test('a light push keeps to a walk, about halfway to a slow jog, and from three quarters there’s no limit', () => {
    for (const [far, speed] of [[0.2, 1.4], [0.35, 1.4], [0.45, 2.5], [0.55, 2.5], [0.75, 6.5], [1, 6.5]]) {
        const walk = new Walk();
        walk.lean(0, far);
        walk.go(9);
        near(walk.player.speed, speed, 1e-6, `pushed ${far} of the way`);
    }
    assert.equal(thumbLimit(0.75), Infinity);
});

test('between the thumb’s limits it’s smooth, and further is never slower', () => {
    let before = 0;
    for (let far = 0; far < 0.75; far += 0.001) {
        const limit = thumbLimit(far);
        assert.ok(limit >= before && limit - before < 0.06, `from ${before} to ${limit} at ${far}`);
        before = limit;
    }
    near(before, SPEED.top, 0.01, 'just short of three quarters');
});

test('letting up on the thumb slows them down to its speed at once', () => {
    for (const [far, speed] of [[0.3, 1.4], [0.5, 2.5]]) {
        const walk = new Walk().at(6.5);
        walk.lean(0, 1);
        walk.go(0.5);
        walk.lean(0, far);
        const seconds = walk.until(() => walk.player.speed <= speed + 1e-9);
        assert.ok(seconds <= 0.4, `it took ${seconds} s to ${speed} m/s`);
        walk.go(2);
        near(walk.player.speed, speed, 1e-9, 'and from then on');
    }
});

test('keys are a full push', () => {
    const [keys, thumb] = [new Walk(), new Walk()];
    keys.press('KeyW');
    thumb.lean(0, 1);
    for (let i = 0; i < 480; i++) {
        keys.step();
        thumb.step();
        assert.equal(keys.player.speed, thumb.player.speed);
    }
});

test('the stage shown is the nearest one', () => {
    for (const { name, speed } of STAGES) { assert.equal(stageAt(speed), name); }
    assert.equal(stageAt(0.3), STAGES[0].name);
    assert.equal(stageAt(9), STAGES.at(-1)!.name);
    assert.equal(new Set(STAGES.map(({ name }) => name)).size, 5);
});

test('swapping from side to side at a walk builds nothing up', () => {
    const walk = new Walk().at(1.4, 0, 0, AHEAD);
    for (let i = 0; i < 300; i++) {
        if (i % 15 === 0) { walk.lean(i % 30 ? PI / 2 : -PI / 2); }
        walk.step();
    }
    assert.ok(walk.player.momentum < 1, `${walk.player.momentum}`);
});
