// The player's legs in the game, on open ground: setting off, turning and weaving. player-stops.test.ts has stopping. The handling
// decides where the body goes, and the legs have to follow without tangling, sliding or jumping.
import assert from 'node:assert/strict';
import test from 'node:test';
import { thumbLimit } from '../../resources/js/game/player/stages.ts';
import { SPEED, STAGES } from '../../resources/js/game/player/tuning.ts';
import { type Keys, type Plan, play, TYPES } from './people/plans.ts';
import { Played } from './people/played.ts';
import { worstOf } from './people/watch.ts';

const { abs, max, PI, sin } = Math;

/** How far to push the thumb to be kept to a speed. */
const pushFor = (speed: number): number => {
    let far = 0;
    while (far < 1 && thumbLimit(far) < speed) { far += 0.002; }
    return far;
};

/** Moments of a stride to begin at. */
const MOMENTS = [0, 4, 9, 13, 18];

const weave = (each: number, one: Keys, other: Keys): Plan => Array.from({ length: 10 }, (_, i) => [i * each, i % 2 ? other : one]);

function check(what: string, speed: number, plan: Plan, seconds: number, { jump, crossed = -4, slid = 0.01 }: { jump: number; crossed?: number; slid?: number }): void {
    test(what, () => {
        for (const type of TYPES) {
            const worst = worstOf(MOMENTS.map((moment) => play(type, speed, plan, seconds, moment).worst));
            assert.ok(worst.jump < jump, `${type}: ${worst.jumped} jumps by ${worst.jump} cm`);
            assert.ok(worst.crossed < crossed, `${type}: legs cross by ${worst.crossed} cm`);
            assert.ok(worst.slid < slid, `${type}: a planted foot slides ${worst.slid} cm`);
            assert.ok(worst.twisted < 38, `${type}: a planted foot is twisted ${worst.twisted} degrees`);
            assert.ok(worst.sunk > 0.87, `${type}: hips sink to ${worst.sunk}`);
            assert.ok(worst.lowest > -2, `${type}: a foot is ${-worst.lowest} cm underground`);
            assert.ok(worst.inAir < 0.26, `${type}: in the air for ${worst.inAir} s`);
            assert.ok(worst.reached < 75, `${type}: a foot is ${worst.reached} cm away`);
        }
    });
}

// A steady run changes a joint's way by up to 6 cm a frame, and a foot let go early by more. A leg swapped or dragged is over 40.
// This goes on past where the walk becomes a jog, so that has to be smooth too.
check('setting off and breaking into a jog', 0, [[0, ['KeyW']]], 2, { jump: 6 });
for (const { speed } of STAGES) {
    // a walker's planted foot is brought round for the moment before they whirl round on light steps
    const slid = speed < SPEED.jogging ? 6 : 0.01;
    check(`turning left at ${speed} m/s`, speed, [[0, ['KeyA']]], 0.8, { jump: 13, crossed: 15, slid });
    check(`turning right at ${speed} m/s`, speed, [[0, ['KeyD']]], 0.8, { jump: 13, crossed: 15, slid });
    check(`turning right round at ${speed} m/s`, speed, [[0, ['KeyS']]], 0.8, { jump: 15, crossed: 15, slid });
    check(`stopping from ${speed} m/s`, speed, [[0, []]], 0.9, { jump: 13 });
}
for (const each of [0.15, 0.25, 0.4]) {
    check(`weaving every ${each} seconds at top speed`, SPEED.top, weave(each, ['KeyW', 'KeyD'], ['KeyW', 'KeyA']), 1.6, { jump: 17, crossed: 8 });
}
check('swapping from side to side at top speed', SPEED.top, weave(0.25, ['KeyD'], ['KeyA']), 1.6, { jump: 19, crossed: 8 });
check('stopping and going again', 4, [[0, []], [0.15, ['KeyW']], [0.4, []], [0.9, ['KeyW']]], 1.5, { jump: 13 });

test('they set off at a walk at once, and break into a jog about 0.7 seconds later', () => {
    for (const type of TYPES) {
        const played = new Played({ type });
        played.frames(1);
        played.press('KeyW');
        let left = 0;
        for (let i = 1; !left && i < 30; i++) {
            const { L, R } = played.frame().feet;
            if (!L.planted || !R.planted) { left = i; }
        }
        assert.ok(left > 0 && left <= 3, `${type}: the first foot leaves the ground after ${left} frames`);
        let jogs = 0;
        for (let i = left + 1; !jogs && i < 90; i++) {
            if (played.frame().now.running > 0) { jogs = i / 60; }
        }
        assert.ok(jogs > 0.6 && jogs < 0.85, `${type} starts jogging after ${jogs} s`);
        played.frames(0.7);
        assert.equal(played.frame().now.running, 1, `${type} isn't running yet`);
    }
});

test('they lean into a turn, further the faster they run and by up to 12 degrees, and come upright again', () => {
    const leanIn = (speed: number, key: string): number => {
        const { played } = play('average', speed, [[0, [key]]], 1 / 60, 0);
        let most = 0;
        played.frames(0.35, ({ roll }) => { if (abs(roll.x) > abs(most)) { most = roll.x; } });
        played.frames(0.6);
        assert.ok(abs(played.actor.motion!.roll.x) < 0.01, 'still leaning');
        return most * 180 / PI;
    };
    const [slow, fast] = [SPEED.jogging, SPEED.top].map((speed) => leanIn(speed, 'KeyA'));
    assert.ok(abs(slow) > 1 && abs(fast) > abs(slow) + 2 && abs(fast) <= 12.5, `${slow} and ${fast} degrees`);
    assert.ok(leanIn(SPEED.top, 'KeyD') * fast < 0, 'the other way round, they lean the other way');
});

test('a thumb held partway, at any speed, never has them flicker between walking and running', () => {
    for (let speed = 0.4; speed <= SPEED.top; speed += 0.15) {
        for (const shaking of [0, 0.03]) {
            const played = new Played();
            const { player } = played;
            const momentum = max(0, speed - SPEED.starting);
            const far = pushFor(speed);
            let changes = 0;
            let was = false;
            let i = 0;
            played.frames(4, ({ runner }) => {
                played.lean(0, far + shaking * sin(i * 1.7));
                player.momentum = momentum;
                // the first second is for setting off
                if (i > 60 && runner !== was) { changes++; }
                was = runner;
                i++;
            });
            assert.ok(changes <= 1, `at ${speed.toFixed(2)} m/s they change ${changes} times`);
        }
    }
});

test('the legs keep up with top speeds well below and above the usual one', () => {
    const usual = SPEED.top;
    try {
        for (const top of [3, 4, 7, 9]) {
            SPEED.top = top;
            for (const [plan, jump] of [[[[0, ['KeyW']]], 16], [[[0, ['KeyA']]], 24], [[[0, []]], 16]] as [Plan, number][]) {
                const worst = worstOf(MOMENTS.map((moment) => play('average', top, plan, 0.8, moment).worst));
                assert.ok(worst.jump < jump, `top speed ${top}: ${worst.jumped} jumps by ${worst.jump} cm`);
                assert.ok(worst.slid < 0.01 && worst.sunk > 0.85 && worst.crossed < 9, `top speed ${top}: ${JSON.stringify(worst)}`);
            }
        }
    } finally {
        SPEED.top = usual;
    }
});
