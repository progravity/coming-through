// What the crowd does, for a reader who wants to know the rules. The crowd-run tests check that none of it has changed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isDistracted } from '../../resources/js/game/crowd/attention.ts';
import { Crowd } from '../../resources/js/game/crowd/crowd.ts';
import type { CrowdPerson, Newcomer } from '../../resources/js/game/crowd/person.ts';
import { clearOf, clearSpot, type Solids } from '../../resources/js/game/crowd/solids.ts';
import { beginStop } from '../../resources/js/game/crowd/stops.ts';
import { Surroundings } from '../../resources/js/game/crowd/surroundings.ts';
import { isPausing } from '../../resources/js/game/crowd/tasks.ts';
import { makeStreams } from '../../resources/js/game/core/rng.ts';
import { SIM_DT } from '../../resources/js/game/core/time.ts';
import { rollPerson } from '../../resources/js/game/people/recipe.ts';

const { abs, hypot } = Math;
const openGround: Solids = { solidsNear() {} };
const OUTFIT = rollPerson(1);

/** Someone with as much of a body as the crowd's decisions look at. */
const someone = (): Newcomer => ({
    body: { o: OUTFIT },
    style: { pace: 1.2, seed: 3, side: 1, idleArm: 0.2 },
}) as unknown as Newcomer;

function makeCrowd(count: number, { seed = 1, solids = openGround }: { seed?: number; solids?: Solids } = {}): Crowd {
    const crowd = new Crowd(solids);
    crowd.fill(count, someone, makeStreams(seed));
    return crowd;
}

/** Runs the crowd on its own. */
function watch(crowd: Crowd, seconds: number, each: (time: number) => void): void {
    for (let step = 1; step <= seconds * 60; step++) {
        const time = step * SIM_DT;
        crowd.step(time, null);
        each(time);
    }
}

test('four in ten parties are one person, and most of the rest are pairs', () => {
    const sizes = [0, 0, 0, 0, 0];
    for (let seed = 0; seed < 40; seed++) {
        for (const { people } of makeCrowd(300, { seed }).parties) { sizes[people.length]++; }
    }
    const all = sizes.reduce((sum, count) => sum + count);
    const shares = sizes.map((count) => Math.round(count / all * 100));
    [0, 42, 38, 13, 7].forEach((share, size) => {
        assert.ok(abs(shares[size] - share) <= 2, `${shares[size]}% of parties have ${size} people, not about ${share}%`);
    });
});

test('a party goes one way, at a pace a little under its own members’', () => {
    for (const { people, pace, dir } of makeCrowd(100).parties) {
        assert.ok(people.every((person) => person.dir === dir));
        assert.ok(abs(pace - 1.2 * (people.length > 1 ? 0.93 : 1)) < 1e-9);
    }
});

test('people stop for a while and then walk on', () => {
    const crowd = makeCrowd(60);
    const stoppedAt = new Map<object, number>();
    let stops = 0;
    watch(crowd, 120, (time) => {
        for (const party of crowd.parties) {
            const since = stoppedAt.get(party);
            if (party.mode === 'stop' && since === undefined) {
                stoppedAt.set(party, time);
                assert.ok(party.people.every(isPausing));
            } else if (party.mode !== 'stop' && since !== undefined) {
                const [least, most] = party.people.length > 1 ? [9, 26] : [5, 15];
                assert.ok(time - since > least - 0.1 && time - since < most + 0.1, `${party.people.length} people stopped for ${time - since} s`);
                stoppedAt.delete(party);
                stops++;
            }
        }
    });
    assert.ok(stops > 60, `only ${stops} stops`);
});

test('people chatting stand in a ring and face its middle', () => {
    const crowd = makeCrowd(200);
    let chats = 0;
    for (const party of crowd.parties.filter(({ people }) => people.length > 1)) {
        beginStop(party, { surroundings: crowd.surroundings, solids: openGround });
        if (party.kind !== 'chat') { continue; }
        chats++;
        const { x, z } = party.center!;
        for (const { spot, face } of party.people) {
            const away = hypot(spot![0] - x, spot![1] - z);
            assert.ok(away > 0.35 && away < 0.85, `${away} m from the middle`);
            assert.ok(hypot(spot![0] + Math.sin(face!) * away - x, spot![1] + Math.cos(face!) * away - z) < 1e-6);
        }
    }
    assert.ok(chats > 10);
});

test('whoever is on a phone, or was bumped half a second ago or less, doesn’t see the player coming', () => {
    const [person] = makeCrowd(1).people;
    const free: Partial<CrowdPerson> = { act: null, habit: null, reaction: null };
    assert.equal(isDistracted(Object.assign(person, free)), false);
    assert.equal(isDistracted(Object.assign(person, free, { act: { kind: 'phone' } })), true);
    const habit = { R: 'phone' } as const;
    assert.equal(isDistracted(Object.assign(person, free, { act: habit, habit })), true);
    assert.equal(isDistracted(Object.assign(person, free, { habit })), false);
    const reaction = { lookFor: 1, stopFor: 0, lasts: 1, faces: false, act: null, actFrom: 9, actUntil: 9, actBegun: false, actOver: false };
    assert.equal(isDistracted(Object.assign(person, free, { reaction: { ...reaction, age: 0.4 } })), true);
    assert.equal(isDistracted(Object.assign(person, free, { reaction: { ...reaction, age: 0.6 } })), false);
});

test('a place to stand is clear of what’s solid, and on the path', () => {
    const bin = { x: 4.5, z: -10, r: 0.4 };
    const solids: Solids = { solidsNear: (x, z, _reach, hit) => hit(bin.x - x, bin.z - z, bin.r) };
    const [x, z] = clearSpot(4.4, -10.1, 0.4, solids);
    assert.ok(hypot(x - bin.x, z - bin.z) > 0.79);
    assert.deepEqual(clearSpot(9, 0, 0.4, openGround), [5.4, 0]);
});

/** A path with a round thing every few meters, on both sides and in the middle. */
const cluttered: Solids = {
    solidsNear(x, z, _reach, hit) {
        const row = Math.round(z / 4) * 4;
        for (const [side, r] of [[-4.6, 0.9], [0.8, 0.5], [4.6, 0.9]]) { hit(side - x, row - z, r); }
    },
};
const depth = (x: number, z: number): number => {
    let deepest = 0;
    cluttered.solidsNear(x, z, 0, (dx, dz, r) => { deepest = Math.max(deepest, r + 0.25 - hypot(dx, dz)); });
    return deepest;
};

test('nobody is put down in anything solid, when they arrive or when they come back in at the other end', () => {
    const [x, z] = [clearOf(cluttered, 4.9, 8, 0.25), 8];
    assert.ok(x < 4.9 && depth(x, z) === 0);
    assert.equal(clearOf(cluttered, 3, 10, 0.25), 3);

    let returned = 0;
    for (let seed = 1; seed <= 4; seed++) {
        const crowd = makeCrowd(100, { seed, solids: cluttered });
        for (const person of crowd.people) { assert.equal(depth(person.x, person.z), 0); }
        const before = new Map<CrowdPerson, number>();
        watch(crowd, 40, () => {
            for (const person of crowd.people) {
                if (abs(person.z - (before.get(person) ?? person.z)) > 1) {
                    returned++;
                    assert.ok(depth(person.x, person.z) < 1e-9, `someone was put down at ${person.x}, ${person.z}`);
                }
                before.set(person, person.z);
            }
        });
    }
    assert.ok(returned > 40, `only ${returned} came back in`);
});

test('what one person or party does never shifts anyone else’s random numbers', () => {
    const [few, many] = [makeCrowd(20), makeCrowd(60)];
    // the last party may have lost some of its members
    for (let i = 0; i < few.parties.length - 1; i++) {
        assert.equal(few.parties[i].people.length, many.parties[i].people.length);
        assert.equal(few.parties[i].random(), many.parties[i].random());
    }
    few.people.slice(0, 16).forEach((person, i) => {
        assert.equal(person.size, many.people[i].size);
        assert.equal(person.random(), many.people[i].random());
    });
});

test('whoever leaves one end of the 60 meters around the player comes back in at the other', () => {
    const surroundings = new Surroundings();
    assert.equal(surroundings.wrap(-15 + 31), -15 - 29);
    assert.equal(surroundings.wrap(-20), -20);
    for (let i = 0; i < 600; i++) { surroundings.follow(-100, SIM_DT); }
    assert.ok(abs(surroundings.center + 100) < 1e-9);

    const crowd = makeCrowd(60);
    watch(crowd, 60, () => {
        for (const person of crowd.people) { assert.ok(isPausing(person) || abs(person.z - crowd.surroundings.center) <= 30.01); }
    });
});
