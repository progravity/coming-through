// Drawing between the fixed steps: everything must move smoothly at any frame rate, and people who are put somewhere else must not
// be seen flying there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SPEED } from '../../resources/js/game/player/tuning.ts';
import { runCode } from './crowd/code.ts';
import { makeScene } from './crowd/scene.ts';

const { abs, hypot } = Math;
const scene = await makeScene();
const { promenade, cast, stage: { camera } } = scene;
const code = runCode(scene);

for (const rate of [30, 60, 75, 120, 144]) {
    test(`at ${rate} frames a second the player and the camera move evenly`, () => {
        code.start(1, 1);
        code.join();
        code.keys(['KeyW']);
        // until they're at top speed
        for (let i = 0; i < 9 * rate; i++) { promenade.move(1 / rate); }
        const player = cast.actors.at(-1)!;
        let { z } = player;
        let cameraZ = camera.position.z;
        for (let i = 0; i < rate; i++) {
            promenade.move(1 / rate);
            const expected = SPEED.top / rate;
            assert.ok(abs((z - player.z) / expected - 1) < 0.03, `the player moved ${z - player.z} m in a frame, not ${expected}`);
            assert.ok(abs((cameraZ - camera.position.z) / expected - 1) < 0.03);
            ({ z } = player);
            cameraZ = camera.position.z;
        }
    });
}

test('the player’s feet stay where they land at 120 frames a second, as at 60', () => {
    const slide = (rate: number): number => {
        code.start(1, 1);
        code.join();
        code.keys(['KeyW']);
        for (let i = 0; i < 2 * rate; i++) { promenade.move(1 / rate); }
        const { L } = cast.actors.at(-1)!.motion!.feet;
        let moved = 0;
        let before = { x: L.plant.x, z: L.plant.z, planted: L.planted };
        for (let i = 0; i < 4 * rate; i++) {
            promenade.move(1 / rate);
            if (L.planted && before.planted) { moved += hypot(L.plant.x - before.x, L.plant.z - before.z); }
            before = { x: L.plant.x, z: L.plant.z, planted: L.planted };
        }
        return moved;
    };
    assert.ok(slide(120) <= slide(60) + 0.01);
});

test('turning the camera shows on the very next frame, however short', () => {
    code.start(1, 1);
    code.join();
    promenade.move(1 / 60);
    promenade.input.drag = { x: 0, y: 0, yaw: 0, pitch: 0, id: 1 };
    promenade.view.yaw = 1;
    promenade.move(1 / 1000);
    const { x, z } = camera.getWorldDirection(camera.position.clone());
    assert.ok(abs(Math.atan2(x, z) - 1) < 1e-6);
    promenade.input.drag = null;
});

test('nobody is drawn in between when they’re put down somewhere else', () => {
    code.start(3, 100);
    let returned = 0;
    let before = cast.actors.map(({ x, z }) => ({ x, z }));
    for (let i = 0; i < 25 * 120; i++) {
        promenade.move(1 / 120);
        cast.actors.forEach(({ x, z }, who) => {
            const far = hypot(x - before[who].x, z - before[who].z);
            if (far > 0.2) {
                // all the way to the other end at once
                assert.ok(far > 50, `someone was drawn moving ${far} m in one frame`);
                returned++;
            }
        });
        before = cast.actors.map(({ x, z }) => ({ x, z }));
    }
    assert.ok(returned > 10);
});
