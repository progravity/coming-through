// How someone runs, measured as a runner on a treadmill is, and how they change between walking and running.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Vector3 } from 'three';
import type { BodyTypeName } from '../../resources/js/game/people/body-types.ts';
import { BODY_TYPES } from '../../resources/js/game/people/body-types.ts';
import { BACK_TO_WALK, BREAKS_INTO_RUN } from '../../resources/js/game/people/movement/running.ts';
import { Mover } from './people/mover.ts';
import { type Measured, measure } from './people/stride.ts';

const { abs, atan2, hypot, max, min, PI, sign } = Math;
const TYPES = Object.keys(BODY_TYPES) as BodyTypeName[];
const SIDES = ['L', 'R'] as const;
const JOINTS = ['hips', 'neck', 'head', 'handL', 'handR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'] as const;
const FAST = 5.5;
const SPRINT = 6.5;

type Limits = Partial<Record<keyof Measured, [least: number, most: number]>>;

function within(measured: Measured, limits: Limits, who: string): void {
    for (const [name, [least, most]] of Object.entries(limits)) {
        const value = measured[name as keyof Measured] as number;
        assert.ok(value >= least && value <= most, `${who}: ${name} is ${value.toFixed(1)}, not ${least} to ${most}`);
    }
}

const runner = (type: BodyTypeName, frame?: number) => new Mover(type, { runs: true, ...(frame && { frame }) });

/** How far they lean when they stand, which isn't quite 0. */
const standingLean = () => {
    const mover = runner('average');
    mover.go(0, 2);
    const [hips, neck] = [mover.joint('hips'), mover.joint('neck')];
    return atan2(neck.z - hips.z, neck.y - hips.y) * 180 / PI;
};

test('someone of average build runs the way people do', () => {
    const upright = standingLean();
    // the slowest jog: short, light steps, hardly off the ground
    within(measure(runner('average', 1 / 240), 2.3, 8), {
        stepsAMinute: [155, 165], onGround: [40, 46], inAir: [3, 9], kneeSwinging: [62, 76], kneeLanding: [10, 23], kneeLoaded: [35, 44],
        thighInFront: [20, 30], hipsRise: [4, 6.5], landsAhead: [8, 20],
    }, 'jogging slowly');

    const jog = measure(runner('average', 1 / 240), 3.05, 8);
    within(jog, {
        stepsAMinute: [159, 171], onGround: [35, 40], inAir: [8, 16], kneeSwinging: [80, 90], kneeLanding: [10, 21], kneeLoaded: [35, 45.5],
        thighInFront: [26, 35], hipsRise: [6, 9], landsAhead: [8, 25],
    }, 'jogging');
    within({ ...jog, lean: jog.lean - upright }, { lean: [3, 5] }, 'jogging');

    const fast = measure(runner('average', 1 / 240), FAST, 8);
    within(fast, {
        stepsAMinute: [179, 191], onGround: [26, 32], inAir: [18, 25], kneeSwinging: [100, 110], kneeLanding: [15, 25], kneeLoaded: [40, 46],
        thighInFront: [44, 50], hipsRise: [5, 8], landsAhead: [8, 30],
    }, 'running fast');
    within({ ...fast, lean: fast.lean - upright }, { lean: [6, 8.5] }, 'running fast');

    // flat out, which goes only a little further
    const sprint = measure(runner('average', 1 / 240), SPRINT, 8);
    within(sprint, {
        stepsAMinute: [195, 205], onGround: [23, 28], inAir: [20, 26], kneeSwinging: [109, 115], kneeLanding: [15, 30], kneeLoaded: [38, 48],
        thighInFront: [49, 55], hipsRise: [4, 8], landsAhead: [8, 32],
    }, 'sprinting');
    within({ ...sprint, lean: sprint.lean - upright }, { lean: [7, 9.5] }, 'sprinting');
    assert.ok(sprint.arm[1] - sprint.arm[0] > fast.arm[1] - fast.arm[0], 'the arms swing a little further');
});

test('everybody runs, whatever their build', () => {
    for (const type of TYPES) {
        for (const speed of [2.3, 3.2, 4.2, FAST]) {
            const who = `${type} at ${speed}`;
            const measured = measure(runner(type, 1 / 120), speed, 6);
            within(measured, {
                stepsAMinute: [150, 215], onGround: [24, 46], inAir: [4, 26], kneeSwinging: [66, 113], kneeLanding: [10, 28], kneeLoaded: [35, 48],
                thighInFront: [24, 52], hipsRise: [4, 9], landsAhead: [8, 30],
                // the heel is first, and the foot leaves from the toes
                footLanding: [-12, -1], footLeaving: [45, 80],
            }, who);
            // lowest with the weight on a leg, and higher both as it lands and as it leaves
            const [landing, middle, leaving] = measured.hips;
            assert.ok(middle < 0.7 && landing > 1.5 && leaving > 1.5, `${who}: hips at ${measured.hips}`);
            // the arms swing further the faster they go, bent at about a right angle: the elbow goes well behind the body, and the hand
            // comes up from the hip to the chest, off the middle
            const [behind, front] = measured.arm;
            const swing = 8 + 14 * speed;
            assert.ok(front - behind > swing, `${who}: arms swing ${front - behind}, not ${swing}`);
            assert.ok(behind < -40, `${who}: elbows only go back ${-behind}`);
            assert.ok(measured.elbow[0] > 70 && measured.elbow[1] < 122, `${who}: elbows ${measured.elbow}`);
            assert.ok(measured.hand[0] > 0 && measured.hand[1] < 39 && measured.hand[2] > 5, `${who}: hands ${measured.hand}`);
            if (speed === FAST) { assert.ok(measured.hand[1] > 30, `${who}: hands only come up to ${measured.hand[1]}`); }
        }
    }
});

test('a runner lands on the heel or a flat foot, and what is planted stays put', () => {
    for (const type of TYPES) {
        for (const speed of [2.3, 3.2, 4.2, FAST, SPRINT]) {
            const mover = runner(type, 1 / 120);
            mover.go(speed, 2);
            const from: Record<string, { toe: Vector3; x: number; z: number } | null> = { L: null, R: null };
            const planted = { L: true, R: true };
            for (let i = 0; i < 240; i++) {
                const { feet } = mover.step(speed);
                for (const side of SIDES) {
                    const foot = feet[side];
                    if (foot.planted && !planted[side]) { assert.ok(foot.pitch < 0.02, `${type} lands on the toes at ${speed}`); }
                    planted[side] = foot.planted;
                    // the ball of the foot, once the foot is flat and until it's up on the tips of the toes
                    if (!foot.planted || foot.stance < 0.22 || foot.stance > 0.7) {
                        from[side] = null;
                        continue;
                    }
                    const toe = mover.joint(`toe${side}`);
                    toe.z += mover.walker.mesh.position.z;
                    from[side] ??= { toe, ...foot.plant };
                    const { toe: was, x, z } = from[side];
                    assert.ok(hypot(foot.plant.x - x, foot.plant.z - z) < 1e-9, `${type}'s foot is moved at ${speed}`);
                    assert.ok(hypot(toe.x - was.x, toe.z - was.z) < 0.01, `${type}'s foot slides at ${speed}`);
                }
            }
        }
    }
});

/** The most any joint changes its speed between two frames, in centimeters a frame. */
function worstJerk(mover: Mover, frames: number, speedAt: (i: number) => number): [number, string] {
    const before = JOINTS.map((): Vector3[] => []);
    let worst: [number, string] = [0, ''];
    for (let i = 0; i < frames; i++) {
        const { now } = mover.step(speedAt(i));
        for (const [k, name] of JOINTS.entries()) {
            const places = before[k];
            places.push(mover.joint(name));
            if (places.length > 3) { places.shift(); }
            if (places.length < 3) { continue; }
            const jerk = places[0].clone().addScaledVector(places[1], -2).add(places[2]).length() * 100;
            if (jerk > worst[0]) { worst = [jerk, `${name} by ${jerk.toFixed(1)} cm at ${now.speed.toFixed(2)} m/s, running ${now.running.toFixed(2)}`]; }
        }
    }
    return worst;
}

test('nothing jumps, at any speed or while changing either way', () => {
    // a sprint gets to about 9 by itself
    const most = 10.5;
    for (const type of ['average', 'big', 'petite', 'plus'] as const) {
        for (let speed = 0.5; speed <= SPRINT; speed += 0.5) {
            const mover = runner(type);
            mover.go(speed, 2);
            const [jerk, what] = worstJerk(mover, 90, () => speed);
            assert.ok(jerk < most, `${type} at ${speed}: ${what}`);
        }
        for (const [from, to, rate] of [[0, SPRINT, 1], [0, SPRINT, 3], [0, SPRINT, 18], [1.9, 2.8, 0.5], [SPRINT, 0, 1.5], [SPRINT, 0, 18], [2.6, 1.5, 0.8]]) {
            for (let into = 0; into < 5; into++) {
                const mover = runner(type);
                mover.go(from, 1.5 + into * 0.13);
                const speedAt = (i: number) => from + sign(to - from) * min(abs(to - from), rate * i / 60);
                const [jerk, what] = worstJerk(mover, abs(to - from) / rate * 60 + 70, speedAt);
                assert.ok(jerk < most, `${type} from ${from} to ${to} at ${rate}: ${what}`);
            }
        }
    }
});

test('feet hold the ground and the body stays up while changing between walking and running', () => {
    for (const type of TYPES) {
        for (const [from, to] of [[1.9, 2.8], [2.6, 1.5]]) {
            const mover = runner(type);
            mover.go(from, 2);
            let slid = 0;
            let lowest = Infinity;
            const before = { L: { x: 0, z: 0, planted: false }, R: { x: 0, z: 0, planted: false } };
            for (let i = 0; i < 150; i++) {
                const { feet } = mover.step(from + sign(to - from) * min(abs(to - from), 0.8 * i / 60));
                lowest = min(lowest, mover.joint('hips').y / mover.walker.legs.reach);
                for (const side of SIDES) {
                    const { plant, planted, stance } = feet[side];
                    // a walker with short legs drags the very tip of the toes in the last frame
                    if (planted && before[side].planted && stance < 0.95) { slid = max(slid, hypot(plant.x - before[side].x, plant.z - before[side].z)); }
                    before[side] = { ...plant, planted };
                }
            }
            assert.ok(slid < 0.006, `${type} skates ${(slid * 100).toFixed(1)} cm in one frame from ${from} to ${to}`);
            assert.ok(lowest > 0.95, `${type} sinks to ${lowest.toFixed(2)} from ${from} to ${to}`);
        }
    }
});

test('they break into a run at 2.2 m/s, walk again at 1.9, and never waver between the two', () => {
    assert.deepEqual([BREAKS_INTO_RUN, BACK_TO_WALK], [2.2, 1.9]);
    const mover = runner('average');
    mover.go(2.15, 3);
    assert.equal(mover.step(2.15).now.running, 0);
    let changes = 0;
    let was = false;
    for (let i = 0; i < 900; i++) {
        const { runner: is } = mover.step(2.15 + 0.2 * Math.sin(i / 7));
        if (is !== was) { changes++; }
        was = is;
    }
    assert.equal(changes, 1);
    assert.equal(mover.step(2.2).now.running, 1);
    mover.go(1.8, 1.5);
    assert.equal(mover.step(1.8).now.running, 0);
});

test('someone who has not been told to run only walks', () => {
    const mover = new Mover('average');
    mover.go(FAST, 2);
    assert.equal(mover.step(FAST).now.running, 0);
});
