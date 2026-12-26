// Momentum and close calls, for a reader who wants to know the rules: what builds the player's speed, and what costs it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { girth } from '../../resources/js/game/player/bumps.ts';
import { keptInTurn } from '../../resources/js/game/player/momentum.ts';
import { SPEED } from '../../resources/js/game/player/tuning.ts';
import type { Strength } from '../../resources/js/game/player/tuning.ts';
import { runCode } from './crowd/code.ts';
import { makeScene } from './crowd/scene.ts';
import { AHEAD, Walk } from './crowd/walk.ts';

const { abs, hypot, PI } = Math;
const MOST = SPEED.top - SPEED.starting;
const near = (value: number, expected: number, give: number, what: string) => assert.ok(abs(value - expected) <= give, `${what}: ${value}, not ${expected}`);

const scene = await makeScene();
const { promenade } = scene;
const code = runCode(scene);

test('speed starts at 2.5 m/s and builds to 5.5 over 6 seconds of moving', () => {
    const walk = new Walk();
    walk.press('KeyW');
    walk.go(0.2);
    near(walk.player.speed, 2.5, 0.1, 'speed when starting out');
    walk.go(2.8);
    near(walk.player.speed, 4, 0.1, 'speed halfway');
    walk.go(3.2);
    near(walk.player.speed, 5.5, 1e-9, 'speed after 6 seconds');
    walk.go(5);
    near(walk.player.speed, 5.5, 1e-9, 'speed from then on');
});

test('standing still loses all of it within about a second, and a short stop only some', () => {
    const walk = new Walk().at(SPEED.top);
    walk.press();
    walk.go(0.5);
    near(walk.player.momentum, MOST / 2, 0.05, 'momentum after half a second');
    walk.go(0.55);
    assert.equal(walk.player.momentum, 0);
});

test('turns of up to 60 degrees are free, and from there they cost more and more, up to most of it for turning right round', () => {
    for (const degrees of [10, 45, 60]) { assert.equal(keptInTurn(degrees * PI / 180), 1); }
    const kept = [70, 90, 120, 150, 180].map((degrees) => keptInTurn(degrees * PI / 180));
    kept.reduce((before, now) => {
        assert.ok(now < before);
        return now;
    }, 1);
    assert.ok(kept[1] > 0.8, 'a right angle costs a little');
    assert.ok(kept[4] < 0.3, 'turning right round costs most of it');
});

test('a turn costs that much when it’s made, once', () => {
    for (const [keys, way] of [[['KeyW', 'KeyD'], PI / 4], [['KeyD'], PI / 2], [['KeyS'], PI]] as const) {
        const walk = new Walk().at(SPEED.top);
        walk.press(...keys);
        walk.go(0.5);
        // it has been building again since
        near(walk.player.momentum, Math.min(MOST, MOST * keptInTurn(way) + MOST / 6 * 0.25), MOST / 6 * 0.27, `momentum after ${keys.join(' and ')}`);
    }
});

test('going round in a wide circle costs nothing', () => {
    const walk = new Walk().at(SPEED.top);
    for (let i = 0; i < 600; i++) {
        walk.lean(i / 60);
        walk.step();
    }
    assert.equal(walk.player.momentum, MOST);
});

test('walking against a wall is standing still', () => {
    const walk = new Walk({ open: (_x, z) => z > -5, solidsNear() {} }).at(SPEED.top);
    walk.press('KeyW');
    walk.go(3);
    assert.equal(walk.player.momentum, 0);
});

/** Someone and the player, with nobody else near, going past each other. `gap` is what's left between their bodies. */
function pass({ gap, speed = SPEED.top, theirSpeed = -1, again = false }: { gap: number; speed?: number; theirSpeed?: number; again?: boolean }) {
    if (!again) {
        code.start(4, 1);
        code.join();
        promenade.steps = 0;
    }
    const player = promenade.player!;
    const [other] = promenade.crowd.people;
    const apart = girth(player) + girth(other) + gap;
    code.putPlayer(-apart / 2, 0, AHEAD);
    code.look(AHEAD);
    Object.assign(player, { speed, momentum: speed - SPEED.starting });
    const calls: number[] = [];
    const bumps: Strength[] = [];
    const stop = [
        promenade.announcer.on('closeCall', ({ gap: seen }) => { calls.push(seen); }),
        promenade.announcer.on('bump', ({ strength }) => { bumps.push(strength); }),
    ];
    let gained = 0;
    code.keys(['KeyW']);
    for (let i = 0; i < 40; i++) {
        // kept to a straight line, as they'd otherwise step aside
        code.putPerson(0, { x: apart / 2, z: -1.5 - theirSpeed * -i / 60, head: theirSpeed > 0 ? AHEAD : 0, speedX: 0, speedZ: -theirSpeed, doing: 'walking' });
        const { momentum } = player;
        code.step();
        gained = Math.max(gained, player.momentum - momentum);
    }
    stop.forEach((off) => off());
    return { calls, bumps, gained };
}

test('passing someone within 0.4 meters without touching them is a close call, and adds 0.3 m/s', () => {
    const { calls, bumps, gained } = pass({ gap: 0.2, speed: 4 });
    assert.equal(calls.length, 1);
    near(calls[0], 0.2, 0.1, 'the gap that’s told');
    assert.deepEqual(bumps, []);
    near(gained, 0.3 + MOST / 6 / 60, 1e-9, 'what it adds');
});

test('it isn’t one with more room than that, at half of top speed or less, or when they touch', () => {
    assert.deepEqual(pass({ gap: 0.65 }).calls, []);
    assert.deepEqual(pass({ gap: 0.2, speed: 2.5 }).calls, []);
    const touching = pass({ gap: -0.1 });
    assert.deepEqual(touching.calls, []);
    assert.equal(touching.bumps.length, 1);
});

test('walking beside someone isn’t one either: it has to be a pass', () => {
    assert.deepEqual(pass({ gap: 0.2, speed: 4, theirSpeed: 4 }).calls, []);
    // overtaking is
    assert.equal(pass({ gap: 0.2, theirSpeed: 1 }).calls.length, 1);
});

test('the same person can’t give another for 3 seconds', () => {
    assert.equal(pass({ gap: 0.2 }).calls.length, 1);
    assert.equal(pass({ gap: 0.2, again: true }).calls.length, 0);
    code.putPlayer(4, 0, AHEAD);
    code.keys([]);
    for (let i = 0; i < 3 * 60; i++) { code.step(); }
    assert.equal(pass({ gap: 0.2, again: true }).calls.length, 1);
});

test('a brush leaves 85% of momentum, a bump 55% and a hard bump 30%', () => {
    for (const [closing, keeps] of [[0.6, 0.85], [1.8, 0.55], [3.5, 0.3]]) {
        code.start(4, 1);
        code.join();
        code.keys([]);
        code.putPlayer(0, 0, AHEAD);
        promenade.player!.momentum = 2;
        code.putPerson(0, { x: 0, z: -0.4, head: 0, speedX: 0, speedZ: closing, doing: 'walking' });
        code.step();
        assert.equal(promenade.player!.momentum, 2 * keeps);
    }
});

test('at top speed nobody is passed through, however they stand and whichever way the player goes at them', () => {
    let hard = 0;
    for (let i = 0; i < 60; i++) {
        code.start(4, 1);
        code.join();
        const player = promenade.player!;
        const [other] = promenade.crowd.people;
        const doing = (['walking', 'standing', 'phone'] as const)[i % 3];
        code.putPlayer(0, 20, AHEAD);
        code.look(AHEAD);
        Object.assign(player, { speed: SPEED.top, momentum: MOST });
        code.putPerson(0, { x: (i % 11 - 5) * 0.07, z: 18.5, head: i, speedX: 0, speedZ: i % 2 ? 1.2 : -1.2, doing });
        const reach = girth(player) + girth(other);
        code.keys(['KeyW']);
        for (let k = 0; k < 90; k++) {
            const side = other.z - player.z;
            const aside = other.x - player.x;
            code.step();
            const apart = hypot(other.x - player.x, other.z - player.z);
            assert.ok(apart > reach * 0.95, `they were ${apart} m apart, and need ${reach}`);
            // getting from in front of them to behind takes going round them
            if (side < 0 && other.z - player.z >= 0) { assert.ok(abs(aside) > reach * 0.8); }
        }
        hard += Number((other.reaction?.lasts ?? 0) > 3);
    }
    assert.ok(hard > 20);
});
