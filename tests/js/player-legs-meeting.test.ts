// The player's legs when something is in the way, in the whole game: bumping into people, being held up by them, and walls.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import type { Motion } from '../../resources/js/game/people/movement/motion.ts';
import { BONE_INDEX } from '../../resources/js/game/people/skeleton.ts';
import type { Strength } from '../../resources/js/game/player/tuning.ts';
import { SPEED } from '../../resources/js/game/player/tuning.ts';
import { runCode } from './crowd/code.ts';
import { makeScene } from './crowd/scene.ts';
import { AHEAD } from './crowd/walk.ts';
import { Watch, type Worst, worstOf } from './people/watch.ts';

const { abs, hypot, max } = Math;
const FRAME = 1 / 60;
const scene = await makeScene();
const { promenade, cast } = scene;
const code = runCode(scene);

/** Runs toward -z for a while with nobody near, and is then at 0, 0 or `x`. */
function setOut(speed: number, moment: number, x = 0): { watch: Watch; motion: () => Motion } {
    code.start(4, 1);
    code.join();
    const player = promenade.player!;
    const seconds = 1 + moment * FRAME;
    code.putPlayer(x, speed * seconds, AHEAD);
    code.look(AHEAD);
    away();
    code.keys(['KeyW']);
    Object.assign(player, { speed, momentum: max(0, speed - SPEED.starting) });
    for (let i = 0; i < seconds * 60; i++) {
        player.momentum = max(0, speed - SPEED.starting);
        promenade.move(FRAME);
        away();
    }
    const actor = cast.actors.at(-1)!;
    const watch = new Watch({
        joint(name) {
            actor.mesh.updateMatrixWorld(true);
            actor.bones[0].updateMatrixWorld(true);
            return new Vector3().setFromMatrixPosition(actor.bones[BONE_INDEX[name]].matrixWorld).applyMatrix4(actor.mesh.matrixWorld);
        },
        place: () => actor.mesh.position,
        hipsHeight: actor.legs.hipsHeight,
    });
    return { watch, motion: () => actor.motion! };
}

/** Everyone else is far off. */
function away(): void { code.putPerson(0, { x: 0, z: 60, head: 0, speedX: 0, speedZ: 0, doing: 'standing' }); }

function fine(what: string, worst: Worst, jump: number, slid = 12): void {
    assert.ok(worst.jump < jump, `${what}: ${worst.jumped} jumps by ${worst.jump} cm`);
    assert.ok(worst.crossed < 6, `${what}: legs cross by ${worst.crossed} cm`);
    assert.ok(worst.sunk > 0.85, `${what}: hips sink to ${worst.sunk}`);
    assert.ok(worst.lowest > -3, `${what}: a foot is ${-worst.lowest} cm underground`);
    assert.ok(worst.slid < slid, `${what}: a planted foot slides ${worst.slid} cm`);
}

const MOMENTS = [0, 3, 6, 9, 12, 15, 18, 21];

for (const [strength, speed, theirs] of [['bump', SPEED.jogging, 0], ['hard', SPEED.top, 0], ['hard', SPEED.top, 1.2]] as [Strength, number, number][]) {
    test(`a ${strength === 'hard' ? 'hard bump' : strength} at ${speed} m/s with someone ${theirs ? 'coming' : 'standing there'} makes them stumble, and then they run on`, () => {
        const all = MOMENTS.map((moment) => {
            const { watch, motion } = setOut(speed, moment);
            const player = promenade.player!;
            const bumps: Strength[] = [];
            const stop = promenade.announcer.on('bump', (bump) => { bumps.push(bump.strength); });
            code.putPerson(0, { x: 0.25, z: player.z - 0.9, head: 0, speedX: 0, speedZ: theirs, doing: theirs ? 'walking' : 'standing' });
            for (let i = 0; i < 150; i++) {
                promenade.move(FRAME);
                watch.see(motion());
                // once they've met, whoever it was is out of the way
                if (i === 30) { away(); }
            }
            stop();
            assert.equal(bumps[0], strength);
            assert.equal(motion().now.running, 1, 'they run again');
            return watch.worst;
        });
        // the shove carries the foot they stand on along with it, a little at a time
        fine(strength, worstOf(all), 17, strength === 'hard' ? 16 : 12);
    });
}

test('held up by someone slower, their legs go at the speed they’re really making', () => {
    for (const pace of [0, 0.5, 1.1, 1.5]) {
        for (const moment of [0, 7, 14]) {
            const { watch, motion } = setOut(SPEED.starting, moment);
            const player = promenade.player!;
            const other = promenade.crowd.people[0];
            let theirZ = player.z - 0.75;
            let runs = 0;
            let from = 0;
            let furthest = 0;
            for (let i = 0; i < 180; i++) {
                theirZ -= pace * FRAME;
                // right in front, and never steps aside or is pushed along
                code.putPerson(0, { x: player.x, z: theirZ, head: AHEAD, speedX: 0, speedZ: -pace, doing: pace ? 'walking' : 'standing' });
                other.lastBump = promenade.steps * FRAME;
                const { z } = player;
                promenade.move(FRAME);
                watch.see(motion());
                if (i === 90) { from = player.z; }
                if (i > 90) {
                    furthest = max(furthest, abs(motion().now.speed - abs(z - player.z) / FRAME));
                    runs += Number(motion().now.running > 0);
                }
            }
            const made = (from - player.z) / (89 * FRAME);
            assert.ok(abs(made - pace) < 0.25, `they make ${made} m/s behind someone at ${pace}`);
            assert.ok(furthest < 0.4, `their legs are ${furthest} m/s off at ${pace}`);
            assert.equal(runs, 0, `they run on the spot behind someone at ${pace}`);
            fine(`behind someone at ${pace} m/s`, watch.worst, 17);
        }
    }
});

test('running straight into a railing they stop, and stand', () => {
    const all = MOMENTS.map((moment) => {
        const { watch, motion } = setOut(SPEED.top, moment);
        code.keys(['KeyD']);
        // from the middle of the path to its edge, and a second more
        for (let i = 0; i < 180; i++) {
            promenade.move(FRAME);
            watch.see(motion());
        }
        const { x } = promenade.player!;
        promenade.move(FRAME);
        assert.ok(abs(promenade.player!.x - x) < 1e-3, 'they stop');
        assert.ok(abs(x) > 3, `they ran to the edge, not ${x}`);
        assert.equal(motion().now.running, 0, 'they run on the spot');
        assert.ok(motion().standing, 'they walk on the spot');
        return watch.worst;
    });
    fine('into a railing', worstOf(all), 18);
});

test('sliding along a railing they run at the speed they make', () => {
    for (const moment of [0, 7, 14]) {
        const { watch, motion } = setOut(SPEED.top, moment);
        const player = promenade.player!;
        code.keys(['KeyW', 'KeyD']);
        let furthest = 0;
        // until just before the sign that stands further along it
        for (let i = 0; i < 135; i++) {
            const { x, z } = player;
            promenade.move(FRAME);
            watch.see(motion());
            if (i < 100) { continue; }
            furthest = max(furthest, abs(motion().now.speed - hypot(player.x - x, player.z - z) * 60));
        }
        assert.ok(abs(player.x) > 3, `they're at the edge, not ${player.x}`);
        assert.ok(furthest < 0.05, `their legs are ${furthest} m/s off`);
        fine('along a railing', watch.worst, 17);
    }
});
