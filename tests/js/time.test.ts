import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_CATCHUP_STEPS, SIM_DT, SIM_HZ, StepClock, stepsFor } from '../../resources/js/game/core/time.ts';

/** Runs a clock at a frame rate, with frames up to `jitter` seconds early or late. */
function run(framesPerSecond: number, seconds: number, jitter = 0) {
    const clock = new StepClock();
    const frames: { steps: number; share: number; passed: number }[] = [];
    let shown = 0;
    for (let i = 0; i < framesPerSecond * seconds; i++) {
        const off = (n: number) => Math.sin(n * 12.9898) * jitter;
        const steps = clock.advance(1 / framesPerSecond + off(i + 1) - off(i));
        shown += clock.passed;
        frames.push({ steps, share: clock.share, passed: clock.passed });
    }
    return { frames, shown, steps: frames.reduce((sum, { steps }) => sum + steps, 0) };
}

test('there are 60 steps to a second', () => {
    assert.equal(SIM_DT, 1 / 60);
    assert.equal(SIM_HZ, 60);
    assert.equal(stepsFor(1.5), 90);
    assert.equal(stepsFor(0.001), 1);
});

test('time goes by at the same speed at any frame rate, and evenly', () => {
    for (const rate of [30, 50, 60, 75, 90, 120, 144, 240]) {
        const { frames, shown, steps } = run(rate, 20);
        assert.ok(Math.abs(shown - 20) < SIM_DT, `${rate} frames a second: ${shown} s of 20`);
        assert.ok(Math.abs(steps - 1200) <= 1, `${rate} frames a second: ${steps} steps`);
        for (const { share, passed } of frames) {
            assert.ok(share >= 0 && share <= 1);
            assert.ok(Math.abs(passed * rate - 1) < 0.026, `${rate} frames a second: a frame of ${passed} s`);
        }
    }
});

test('on a 60 Hz screen every frame gets one step and shows nearly all of it, even when frames come a little early or late', () => {
    const { frames } = run(60, 20, 0.0008);
    for (const { steps, share } of frames.slice(120)) {
        assert.equal(steps, 1);
        assert.ok(share > 0.8, `only ${share} of a step`);
    }
});

test('a device that can’t keep up does a few steps a frame and runs slower', () => {
    const { frames, shown } = run(4, 10);
    assert.ok(frames.every(({ steps }) => steps === MAX_CATCHUP_STEPS));
    assert.ok(Math.abs(shown - 40 * MAX_CATCHUP_STEPS * SIM_DT) < 2 * SIM_DT);
});

test('after a long wait, such as another browser tab, time carries on from where it was', () => {
    const clock = new StepClock();
    clock.advance(SIM_DT);
    assert.equal(clock.advance(600), MAX_CATCHUP_STEPS);
    assert.equal(clock.advance(SIM_DT), 1);
});

test('no time, no steps', () => {
    const clock = new StepClock();
    clock.advance(0.02);
    const { share } = clock;
    assert.equal(clock.advance(0), 0);
    assert.equal(clock.share, share);
    assert.equal(clock.passed, 0);
});
