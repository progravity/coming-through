// What the player can do and what bumping into people does, for a reader who wants to know the rules. The crowd-run tests check
// that none of it has changed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { GameOptions, type Preset } from '../../resources/js/game/options.ts';
import { strengthOf, weigh } from '../../resources/js/game/player/bumps.ts';
import { Input } from '../../resources/js/game/player/input.ts';
import { advance, type Ground, wayFrom } from '../../resources/js/game/player/obstacles.ts';
import { rng } from '../../resources/js/game/shared/seeded-random.ts';
import { crowdCode, type CrowdParts } from './crowd/code.ts';
import type { CrowdCode } from './crowd/runs.ts';
import { makeScene } from './crowd/scene.ts';

const { abs, hypot, PI } = Math;
const FRAME = 1 / 60;

/** The player on a quiet path, with someone standing or walking right in front of them. */
interface Meeting {
    code: CrowdCode;
    scene: CrowdParts;
    /** Has them meet at a speed in meters a second. */
    meet(closing: number): void;
    wait(seconds: number): void;
}

const scene = await makeScene();

function startMeeting(): Meeting {
    const code = crowdCode(scene);
    code.useRandom(rng(4));
    code.quit();
    code.fill(1);
    code.join();
    code.keys([]);
    return {
        code,
        scene,
        meet(closing) {
            code.putPlayer(0, 0, PI);
            code.putPerson(0, { x: 0, z: -0.4, head: 0, speedX: 0, speedZ: closing, doing: 'walking' });
            code.step(FRAME);
        },
        wait(seconds) {
            // out of each other's way, so that only time goes by
            code.putPlayer(4, 0, PI);
            for (let i = 0; i < seconds * 60; i++) { code.step(FRAME); }
        },
    };
}

test('how hard a bump is depends on how fast the two close', () => {
    assert.equal(strengthOf(0.9), 'brush');
    assert.equal(strengthOf(1), 'bump');
    assert.equal(strengthOf(2.5), 'bump');
    assert.equal(strengthOf(2.7), 'hard');
});

test('the harder the bump, the longer it takes to get over, and a brush doesn’t count as one', () => {
    const results = [0.6, 1.8, 3.5].map((closing) => {
        const { scene: { promenade }, meet } = startMeeting();
        meet(closing);
        const [{ reaction }] = promenade.crowd.people;
        return { lasts: reaction!.lasts, bumps: promenade.player!.bumps, staggers: promenade.player!.stagger };
    });
    assert.deepEqual(results, [
        { lasts: 1, bumps: 0, staggers: 0.06 },
        { lasts: 2.6, bumps: 1, staggers: 0.28 },
        { lasts: 3.6, bumps: 1, staggers: 0.55 },
    ]);
});

test('nobody can be bumped again for 1.3 seconds', () => {
    const { scene: { promenade }, meet, wait } = startMeeting();
    meet(1.8);
    wait(1);
    meet(1.8);
    assert.equal(promenade.player!.bumps, 1);
    wait(0.5);
    meet(1.8);
    assert.equal(promenade.player!.bumps, 2);
});

test('the lighter of the two is pushed further', () => {
    const { scene: { promenade }, meet } = startMeeting();
    const { player, crowd: { people: [other] } } = promenade;
    meet(3.5);
    const pushed = hypot(other.kx!, other.kz!) / 3.5;
    // the player gets 0.8 of what's left of the push
    const back = hypot(player!.kx, player!.kz) / 3.5 / 0.8;
    const share = weigh(player!) / (weigh(player!) + weigh(other));
    assert.ok(share !== 0.5);
    assert.equal(pushed > back, share > 0.5);
});

test('people talking say something when the player walks through the middle of them, but not twice in 12 seconds', () => {
    const { code, scene: { promenade, cast } } = startMeeting();
    code.quit();
    code.fill(100);
    let talking = promenade.crowd.parties.find(({ mode, kind }) => mode === 'stop' && kind === 'chat');
    while (!talking) {
        code.step(FRAME);
        talking = promenade.crowd.parties.find(({ mode, kind }) => mode === 'stop' && kind === 'chat');
    }
    code.join();
    const cut = () => {
        code.putPlayer(talking.center!.x, talking.center!.z, PI);
        code.step(FRAME);
        return talking.cutAt!;
    };
    const first = cut();
    assert.equal(first, cast.time);
    assert.ok(talking.people.every(({ reaction }) => reaction));
    assert.ok(cast.bubbles.list.some(({ text, speaker }) => ['Um…', 'Excuse you'].includes(text) && (talking.people as object[]).includes(speaker)));
    assert.equal(cut(), first);
});

test('opposite keys cancel out, walking diagonally is no faster, and a thumb counts over the keys', () => {
    const input = new Input();
    input.keys.add('KeyW').add('ArrowDown');
    assert.equal(input.lean.far, 0);
    input.keys.clear();
    input.keys.add('KeyW').add('ArrowRight').add('ShiftLeft');
    assert.ok(abs(input.lean.far - 1) < 1e-9);
    assert.ok(abs(input.lean.x - Math.SQRT1_2) < 1e-9);
    assert.equal(input.lean.hurry, true);
    input.thumb = { x: 0, y: 0, id: 1 };
    Object.assign(input.thumbLean, { x: 0, y: -0.5 });
    assert.deepEqual(input.lean, { x: 0, y: -0.5, far: 0.5, hurry: false });
    input.release();
    assert.equal(input.lean.far, 0);
});

/** A path 11 meters wide, with a bench on it. */
const bench = { x: 0, z: -3, r: 0.5 };
const ground: Ground = {
    open: (x) => abs(x) <= 5.5,
    solidsNear: (x, z, _reach, hit) => hit(bench.x - x, bench.z - z, bench.r),
};

test('the player slides along a railing, and stops at one straight ahead', () => {
    const [x, z, open] = wayFrom(5.4, 5, Math.SQRT1_2, -Math.SQRT1_2, ground);
    assert.equal(x, 0);
    assert.ok(z < 0 && open > 0.7);
    assert.equal(wayFrom(5.4, 5, 1, 0, ground)[2], 0);
});

test('the player goes around what’s solid, never through it', () => {
    assert.ok(wayFrom(0, -2.2, 0, -1, ground)[2] < 1e-9);
    const player = { x: 0.1, z: -2 };
    for (let i = 0; i < 300; i++) {
        const [x, z] = wayFrom(player.x, player.z, 0, -1, ground);
        advance(player, x * 0.03, z * 0.03, ground);
        assert.ok(hypot(player.x - bench.x, player.z - bench.z) > bench.r + 0.2);
    }
    assert.ok(player.z < -4);
});

test('the graphics options change nothing that anyone does', () => {
    const code = crowdCode(scene);
    const play = (preset: Preset) => {
        const options = new GameOptions({ sharpness: 1, phone: false, reducedMotion: false }, null);
        options.usePreset(preset);
        scene.cast.detail.look = options.look;
        code.quit();
        scene.cast.time = 0;
        code.useRandom(rng(8));
        code.fill(80);
        code.join();
        code.keys(['KeyW']);
        for (let i = 0; i < 600; i++) {
            code.step(FRAME);
            scene.promenade.draw(() => {}, options.look.shake);
        }
        return code.people().map(({ x, z, head }) => [x, z, head]);
    };
    assert.deepEqual(play('low'), play('high'));
});
