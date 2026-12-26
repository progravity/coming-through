// The look round after the player by someone they only just missed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LOOK_AFTER } from '../../resources/js/game/crowd/tuning.ts';
import { girth } from '../../resources/js/game/player/bumps.ts';
import { MISSED } from '../../resources/js/game/player/lines.ts';
import { SPEED } from '../../resources/js/game/player/tuning.ts';
import { gather, type Spot } from './crowd/gathering.ts';
import { makeScene } from './crowd/scene.ts';

const { abs, max } = Math;
const FRAME = 1 / 60;
const scene = await makeScene();
const { promenade, cast } = scene;

/** The player just misses someone, and runs on. */
function miss({ speed = SPEED.top, side = 1, seed = 4, ...spot }: Partial<Spot> & { speed?: number; side?: number; seed?: number } = {}) {
    const reach = (() => {
        const { people: [person], player } = gather(scene, [{ aside: 0, ahead: 3 }], { seed });
        return girth(player) + girth(person);
    })();
    const { code, people: [person], step } = gather(scene, [{ aside: side * (reach + 0.2), ahead: 3, ...spot }], { speed, seed });
    let calls = 0;
    const stop = promenade.announcer.on('closeCall', () => { calls++; });
    const looked = { from: 0, seconds: 0, most: 0, shoulders: 0, side: 0, jump: 0 };
    let before = 0;
    const speeds: number[] = [];
    let missedAt = 0;
    for (let i = 1; i <= 240; i++) {
        step();
        if (calls && !missedAt) { missedAt = i * FRAME; }
        speeds.push(person.v);
        const yaw = person.gaze?.yaw ?? 0;
        if (person.reaction?.after && person.gaze?.shoulders !== undefined) {
            looked.from ||= i * FRAME - missedAt;
            looked.seconds += FRAME;
            looked.most = max(looked.most, abs(yaw));
            looked.shoulders = max(looked.shoulders, abs(person.gaze.shoulders));
            looked.side = Math.sign(yaw);
            if (looked.seconds > 0.1) { looked.jump = max(looked.jump, abs(yaw - before)); }
        }
        before = yaw;
    }
    stop();
    code.keys([]);
    return { calls, looked, speeds, person };
}

test('someone only just missed looks round after the player for about a second, and carries on walking', () => {
    for (const [side, walks] of [[1, 1.2], [-1, 1.2], [1, -1.2], [-1, -1.2]]) {
        const { calls, looked, speeds } = miss({ side, walks });
        assert.equal(calls, 1);
        assert.ok(looked.seconds > 0.8 && looked.seconds < 1.5, `they looked for ${looked.seconds} s`);
        assert.ok(looked.most > 1 && looked.most <= LOOK_AFTER.head, `${looked.most} radians round`);
        assert.ok(looked.shoulders > 0.2 && looked.shoulders < 0.6, `shoulders by ${looked.shoulders}`);
        // the player goes past on the left of someone who comes toward them on the player's left, and of someone overtaken on the right
        assert.equal(looked.side, -side * Math.sign(walks));
        assert.ok(looked.jump < 0.35, `their gaze jumps by ${looked.jump}`);
        assert.ok(speeds.slice(30).every((speed) => speed > 0.9), 'they walk on');
    }
});

test('only at a run or faster', () => {
    assert.equal(miss({ speed: 2.4, walks: 1.2 }).looked.seconds, 0);
    assert.ok(miss({ speed: 4.2, walks: 1.2 }).looked.seconds > 0.8);
});

test('someone on their phone looks up late, or not at all', () => {
    const all = Array.from({ length: 24 }, (_, seed) => miss({ doing: 'phone', seed }));
    assert.ok(all.every(({ calls }) => calls === 1));
    const looking = all.filter(({ looked }) => looked.seconds > 0);
    assert.ok(looking.length > 4 && looking.length < 20, `${looking.length} of 24 looked up`);
    for (const { looked } of looking) { assert.ok(looked.from > 0.5, `after ${looked.from} s`); }
});

test('about one in four says something', (t) => {
    const said: string[] = [];
    t.mock.method(cast.bubbles, 'say', (_speaker: unknown, text: string) => { said.push(text); });
    const times = 100;
    for (let seed = 0; seed < times; seed++) { miss({ walks: 1.2, seed }); }
    assert.ok(said.every((text) => MISSED.includes(text)));
    assert.ok(said.length > times * 0.13 && said.length < times * 0.38, `${said.length} of ${times} spoke`);
});

test('with the switch off nobody does, and the close call still counts', (t) => {
    t.after(() => { LOOK_AFTER.on = 1; });
    LOOK_AFTER.on = 0;
    const { calls, looked } = miss({ walks: 1.2 });
    assert.equal(calls, 1);
    assert.equal(looked.seconds, 0);
});
