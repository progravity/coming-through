// The player's legs in the game, on open ground: setting off, turning, weaving and stopping. The handling decides where the body goes,
// and the legs have to follow without tangling, sliding or jumping.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { BodyTypeName } from '../../resources/js/game/people/body-types.ts';
import { SPEED } from '../../resources/js/game/player/tuning.ts';
import { Played } from './people/played.ts';
import { Watch, type Worst, worstOf } from './people/watch.ts';

const { abs, max, PI, sin } = Math;
const TYPES: BodyTypeName[] = ['average', 'big', 'petite', 'plus'];
/** Moments of a stride to begin at. */
const MOMENTS = [0, 4, 9, 13, 18];
/** Seconds of running first. */
const FIRST = 1.2;

type Keys = string[];
/** What's held down, from when. */
type Plan = [from: number, keys: Keys][];

const weave = (each: number, one: Keys, other: Keys): Plan => Array.from({ length: 10 }, (_, i) => [i * each, i % 2 ? other : one]);

function play(type: BodyTypeName, speed: number, plan: Plan, seconds: number, moment: number, every = 1 / 60): { played: Played; worst: Worst } {
    const played = new Played({ type, every }).at(speed);
    if (speed) { played.press('KeyW'); }
    played.frames(FIRST + moment / 60);
    played.player.momentum = max(0, speed - SPEED.starting);
    const { actor } = played;
    const watch = new Watch({ joint: (name) => played.joint(name), place: () => actor.mesh.position, hipsHeight: actor.legs.hipsHeight }, every);
    let steps = 0;
    for (let i = 0; i < seconds / every; i++) {
        watch.see(played.frame(() => {
            played.press(...plan.findLast(([at]) => steps / 60 >= at)![1]);
            steps++;
        }));
    }
    return { played, worst: watch.worst };
}

function check(what: string, speed: number, plan: Plan, seconds: number, { jump, crossed = -4 }: { jump: number; crossed?: number }): void {
    test(what, () => {
        for (const type of TYPES) {
            const worst = worstOf(MOMENTS.map((moment) => play(type, speed, plan, seconds, moment).worst));
            assert.ok(worst.jump < jump, `${type}: ${worst.jumped} jumps by ${worst.jump} cm`);
            assert.ok(worst.crossed < crossed, `${type}: legs cross by ${worst.crossed} cm`);
            assert.ok(worst.slid < 0.01, `${type}: a planted foot slides ${worst.slid} cm`);
            assert.ok(worst.twisted < 37, `${type}: a planted foot is twisted ${worst.twisted} degrees`);
            assert.ok(worst.sunk > 0.87, `${type}: hips sink to ${worst.sunk}`);
            assert.ok(worst.lowest > -1.5, `${type}: a foot is ${-worst.lowest} cm underground`);
            assert.ok(worst.inAir < 0.26, `${type}: in the air for ${worst.inAir} s`);
            assert.ok(worst.reached < 75, `${type}: a foot is ${worst.reached} cm away`);
        }
    });
}

// A steady run changes a joint's way by up to 6 cm a frame, and a foot let go early by more. A leg swapped or dragged is over 40.
check('setting off', 0, [[0, ['KeyW']]], 0.9, { jump: 9 });
for (const speed of [SPEED.starting, SPEED.top]) {
    check(`turning left at ${speed} m/s`, speed, [[0, ['KeyA']]], 0.8, { jump: 13, crossed: 8 });
    check(`turning right at ${speed} m/s`, speed, [[0, ['KeyD']]], 0.8, { jump: 13, crossed: 8 });
    check(`turning right round at ${speed} m/s`, speed, [[0, ['KeyS']]], 0.8, { jump: 15, crossed: 8 });
    check(`stopping from ${speed} m/s`, speed, [[0, []]], 0.9, { jump: 9 });
}
for (const each of [0.15, 0.25, 0.4]) {
    check(`weaving every ${each} seconds at top speed`, SPEED.top, weave(each, ['KeyW', 'KeyD'], ['KeyW', 'KeyA']), 1.6, { jump: 17, crossed: 8 });
}
check('swapping from side to side at top speed', SPEED.top, weave(0.25, ['KeyD'], ['KeyA']), 1.6, { jump: 19, crossed: 8 });
check('stopping and going again', 4, [[0, []], [0.15, ['KeyW']], [0.4, []], [0.9, ['KeyW']]], 1.5, { jump: 13 });

test('they set off at a run at once, without walking first', () => {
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
        played.frames(0.15);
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
    const [slow, fast] = [SPEED.starting, SPEED.top].map((speed) => leanIn(speed, 'KeyA'));
    assert.ok(abs(slow) > 1 && abs(fast) > abs(slow) + 2 && abs(fast) <= 12.5, `${slow} and ${fast} degrees`);
    assert.ok(leanIn(SPEED.top, 'KeyD') * fast < 0, 'the other way round, they lean the other way');
});

test('they stop in a step or two and then stand with their feet together', () => {
    for (const type of TYPES) {
        for (const speed of [SPEED.starting, 4, SPEED.top]) {
            for (const moment of MOMENTS) {
                const { played } = play(type, speed, [[0, []]], 1 / 60, moment);
                let landed = 0;
                let was = { L: true, R: true };
                played.frames(1.2, ({ feet: { L, R } }) => {
                    landed += Number(L.planted && !was.L) + Number(R.planted && !was.R);
                    was = { L: L.planted, R: R.planted };
                });
                const { now, standing } = played.actor.motion!;
                const who = `${type} from ${speed}`;
                assert.ok(standing && now.running === 0, `${who} is still moving their feet`);
                assert.ok(landed <= 4, `${who} takes ${landed} steps`);
                const { z } = played.actor.mesh.position;
                for (const foot of [played.joint('footL'), played.joint('footR')]) {
                    assert.ok(abs(foot.z - z) < 0.1, `${who} stands with a foot ${foot.z - z} m out`);
                }
            }
        }
    }
});

test('a thumb held partway, at any speed, never has them flicker between walking and running', () => {
    for (let speed = 0.4; speed <= SPEED.top; speed += 0.15) {
        for (const shaking of [0, 0.03]) {
            const played = new Played();
            const { player } = played;
            // fully leaned is the speed they've built up to
            const momentum = max(0, speed - SPEED.starting);
            const far = speed / (SPEED.starting + momentum);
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
