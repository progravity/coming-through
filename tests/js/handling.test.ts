// How the player answers what's asked of them, on open ground: at once, and without wobbling. These are the targets that the
// handling is tuned to, whatever the numbers in player/tuning.ts are.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Ground } from '../../resources/js/game/player/obstacles.ts';
import { SPEED } from '../../resources/js/game/player/tuning.ts';
import { AHEAD, turned, Walk } from './crowd/walk.ts';

const { abs, hypot, PI } = Math;
const degrees = (angle: number): number => angle * 180 / PI;

/** Speeds to try things at: just setting off, without momentum, halfway, and at the top. */
const SPEEDS = [0, 1, SPEED.starting, 4, SPEED.top];

test('from standing to 2.5 m/s in 0.2 seconds', () => {
    const walk = new Walk();
    walk.press('KeyW');
    const seconds = walk.until(() => walk.player.speed >= 2.5);
    assert.ok(seconds <= 0.2, `it took ${seconds} s`);
});

test('from top speed to a stop in 0.4 seconds', () => {
    const walk = new Walk().at(SPEED.top);
    walk.press();
    const seconds = walk.until(() => walk.player.v === 0);
    assert.ok(seconds <= 0.4, `it took ${seconds} s`);
});

for (const speed of SPEEDS) {
    for (const [key, side] of [['KeyA', 1], ['KeyD', -1]] as const) {
        test(`at ${speed} m/s, within 10 degrees of a direction 90 degrees to the ${side > 0 ? 'left' : 'right'} in 0.25 seconds`, () => {
            const walk = new Walk().at(speed);
            walk.press(key);
            const seconds = walk.until(() => degrees(abs(turned(walk.course, AHEAD + side * PI / 2))) <= 10);
            assert.ok(seconds <= 0.25, `it took ${seconds} s`);
        });
    }

    test(`at ${speed} m/s, right round in 0.4 seconds`, () => {
        const walk = new Walk().at(speed);
        walk.press('KeyS');
        const seconds = walk.until(() => degrees(abs(turned(walk.course, AHEAD + PI))) <= 10);
        assert.ok(seconds <= 0.4, `it took ${seconds} s`);
    });
}

test('swapping from one side to the other, or turning back halfway through a turn, is as quick as turning right round', () => {
    const walk = new Walk().at(SPEED.top);
    walk.press('KeyA');
    walk.go(0.3);
    walk.press('KeyD');
    assert.ok(walk.until(() => degrees(abs(turned(walk.course, AHEAD - PI / 2))) <= 10) <= 0.4);
    walk.press('KeyA');
    walk.go(0.1);
    walk.press('KeyD');
    assert.ok(walk.until(() => degrees(abs(turned(walk.course, AHEAD - PI / 2))) <= 10) <= 0.4);
});

/** Every direction that keys can ask for. */
const HELD: [keys: string[], way: number][] = [
    [['KeyW'], 0], [['KeyW', 'KeyA'], PI / 4], [['KeyA'], PI / 2], [['KeyA', 'KeyS'], 3 * PI / 4],
    [['KeyS'], PI], [['KeyS', 'KeyD'], -3 * PI / 4], [['KeyD'], -PI / 2], [['KeyD', 'KeyW'], -PI / 4],
];

for (const [keys, way] of HELD) {
    test(`holding ${keys.join(' and ')}: straight there and on, without going past it, while the camera swings round behind`, () => {
        for (const speed of SPEEDS) {
            const walk = new Walk().at(speed);
            walk.press(...keys);
            let left = abs(turned(walk.course, AHEAD + way));
            let least = left;
            const wholeTurn = left;
            for (let i = 0; i < 6 * 60; i++) {
                walk.step();
                const now = turned(AHEAD + way, walk.course);
                left = abs(now);
                // nearly right round, it may begin by going the longer way
                if (wholeTurn < 2.8) { assert.ok(left <= least + 1e-9, `it went back from ${degrees(least)} to ${degrees(left)} degrees off`); }
                least = Math.min(least, left);
                if (i > 30) { assert.ok(left < 0.01, `after ${i / 60} s it was ${degrees(left)} degrees off`); }
            }
            assert.ok(abs(turned(walk.view.yaw, walk.course)) < 0.25, 'the camera ended up behind them');
        }
    });
}

test('a direction pressed once the camera has swung round counts from where it faces now', () => {
    const walk = new Walk().at(SPEED.starting);
    walk.press('KeyD');
    walk.go(4);
    const { yaw } = walk.view;
    assert.ok(abs(turned(yaw, AHEAD - PI / 2)) < 0.25);
    walk.press('KeyW');
    walk.go(0.5);
    assert.ok(abs(turned(walk.course, yaw)) < 0.02);
});

test('a thumb held still means the same all along, however it trembles, and moving it never makes them jump round', () => {
    const walk = new Walk().at(SPEED.starting);
    for (let i = 0; i < 300; i++) {
        walk.lean(PI / 2 + 0.05 * Math.sin(i * 1.7));
        walk.step();
    }
    assert.ok(abs(turned(walk.course, AHEAD - PI / 2)) < 0.12);
    // back to straight ahead, which by now is where they're going
    let before = walk.course;
    for (let i = 0; i <= 60; i++) {
        walk.lean(PI / 2 * (1 - i / 60));
        walk.step();
        assert.ok(abs(turned(walk.course, before)) < 0.12);
        before = walk.course;
    }
    walk.go(0.5);
    assert.ok(abs(turned(walk.course, walk.view.yaw)) < 0.12);
});

test('a step to the side for a moment leaves the camera alone', () => {
    const walk = new Walk().at(SPEED.top);
    walk.press('KeyW', 'KeyD');
    walk.go(0.25);
    walk.press('KeyW');
    walk.go(1);
    assert.ok(abs(turned(walk.view.yaw, AHEAD)) < 0.02);
});

test('a thumb pushed partway walks slower, and Shift does nothing', () => {
    const walk = new Walk();
    walk.lean(0, 0.5);
    walk.go(0.5);
    assert.ok(abs(walk.player.speed / ((SPEED.starting + walk.player.momentum) / 2) - 1) < 0.02);
    const plain = new Walk();
    plain.press('KeyW');
    plain.go(1);
    const shifted = new Walk();
    shifted.press('KeyW', 'ShiftLeft');
    shifted.go(1);
    assert.equal(shifted.player.speed, plain.player.speed);
});

/** A railing on the right, a wall across the path, and a few things to walk into. */
const cluttered: Ground = {
    open: (x, z) => x < 3 && z > -30,
    solidsNear(x, z, reach, hit) {
        for (const solid of [{ x: 0, z: -10, r: 0.4 }, { x: 0.9, z: -10.4, r: 0.4 }, { x: -2, z: -20, r: 0.1 }, { x: -6, z: -14, r: 1.2 }]) {
            if (hypot(solid.x - x, solid.z - z) < reach + solid.r) { hit(solid.x - x, solid.z - z, solid.r); }
        }
    },
};

test('at top speed, walking straight into something is a stop, not a crash: slowing down first and then standing', () => {
    for (const [x, z, way] of [[0, 0, 0], [-6, 0, 0], [-3, -22, 0], [-4, 0, -PI / 2]] as const) {
        const walk = new Walk(cluttered).at(SPEED.top, x, z, AHEAD + way);
        walk.lean(-way);
        let shortfall = 0;
        for (let i = 0; i < 180; i++) {
            const { x: fromX, z: fromZ } = walk.player;
            walk.step();
            const { player } = walk;
            shortfall = Math.max(shortfall, player.speed / 60 - hypot(player.x - fromX, player.z - fromZ));
        }
        assert.ok(walk.player.speed < 0.05, `they ended up at ${walk.player.speed} m/s`);
        assert.ok(shortfall < 0.02, `their feet went ${shortfall * 60} m/s faster than they did`);
    }
});

test('at top speed, they slide along whatever they meet at an angle, keep going, and are never inside it', () => {
    for (let i = 0; i < 60; i++) {
        const way = (i % 12 - 5.5) * 0.12;
        const walk = new Walk(cluttered).at(SPEED.top, -2.5 + i * 0.07, -2, AHEAD + way);
        walk.lean(-way);
        for (let k = 0; k < 150; k++) {
            walk.step();
            const { x, z } = walk.player;
            assert.ok(cluttered.open(x, z));
            cluttered.solidsNear(x, z, 1, (dx, dz, r) => assert.ok(hypot(dx, dz) > r + 0.2));
        }
    }
    const along = new Walk(cluttered).at(SPEED.top, 2, 0, AHEAD);
    along.lean(0.6);
    along.go(2);
    assert.ok(along.player.z < -7, `they only got to ${along.player.z} along the railing`);
    assert.ok(abs(turned(along.course, AHEAD)) < 0.02);
});

test('wherever they walk into things, they can always walk away again', () => {
    for (let i = 0; i < 80; i++) {
        const walk = new Walk(cluttered).at(SPEED.top, -1.6 + (i % 10) * 0.35, -7 - (i % 7) * 1.1, AHEAD + i);
        walk.lean(-i);
        walk.go(1.5);
        const { x, z } = walk.player;
        // toward the open side
        const away = new Walk(cluttered).at(0, x, z, AHEAD + i);
        away.lean(z < -12 ? PI : -PI / 2);
        away.go(1.5);
        assert.ok(hypot(away.player.x - x, away.player.z - z) > 1, `they were stuck at ${x}, ${z}`);
    }
});

/** Two things against a wall, with a gap between them that's only just as wide as the player, and a pocket behind it. */
const pocket: Ground = {
    open: (x) => x < 5.9,
    solidsNear(x, z, reach, hit) {
        for (const [atX, atZ, r] of [[5.45, -0.6, 0.34], [5.4, 0.61, 0.36]]) {
            if (abs(atZ - z) < reach + r) { hit(atX - x, atZ - z, r); }
        }
    },
};

test('someone caught in a gap hardly wider than they are can squeeze out again, and not through anything', () => {
    for (const x of [5.5, 5.6, 5.7, 5.8]) {
        for (const z of [-0.05, 0, 0.05]) {
            for (const way of [-PI / 2 - 0.5, -PI / 2, -PI / 2 + 0.5]) {
                const walk = new Walk(pocket).at(0, x, z);
                // to the right is out of the pocket
                walk.lean(way);
                for (let i = 0; i < 90; i++) {
                    walk.step();
                    pocket.solidsNear(walk.player.x, walk.player.z, 1, (dx, dz, r) => assert.ok(hypot(dx, dz) > r + 0.15));
                }
                assert.ok(hypot(walk.player.x - x, walk.player.z - z) > 1, `stuck at ${walk.player.x}, ${walk.player.z}, going ${degrees(way)}`);
            }
        }
    }
});
