// "Coming through!": who hears it, what they do, and how it recharges.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Input } from '../../resources/js/game/player/input.ts';
import { ASIDE, PATH } from '../../resources/js/game/crowd/tuning.ts';
import { isAside } from '../../resources/js/game/crowd/step-aside.ts';
import { girth } from '../../resources/js/game/player/bumps.ts';
import { SHOUT, SPEED } from '../../resources/js/game/player/tuning.ts';
import { gather, type Gathering, intoSolids, ring, type Spot } from './crowd/gathering.ts';
import { makeScene } from './crowd/scene.ts';

const { abs, hypot, max, min, PI } = Math;
const FRAME = 1 / 60;
const scene = await makeScene();
const { promenade } = scene;

/** Shouts, and says who heard. */
function shout({ people, step }: Gathering): boolean[] {
    promenade.input.shout();
    step();
    return people.map(({ task }) => task.name === 'aside');
}

const heardAt = (spots: Spot[], speed = 0) => shout(gather(scene, spots, { speed }));

test('people in a wedge ahead hear it, from 1 m to each side of the player to 2.5 m at 8 m', () => {
    assert.deepEqual(heardAt([{ aside: 0, ahead: 7.9 }, { aside: 0, ahead: 8.2 }, { aside: 0, ahead: -1 }]), [true, false, false]);
    assert.deepEqual(heardAt([{ aside: 0.9, ahead: 0.7 }, { aside: 1.3, ahead: 0.7 }, { aside: -2.3, ahead: 7.8 }, { aside: 2.6, ahead: 7.8 }]), [true, false, true, false]);
});

test('it goes the way the player moves, or the way they face when standing', () => {
    const spots = [{ aside: 4, ahead: 0 }, { aside: 0, ahead: 4 }];
    const standing = gather(scene, spots);
    standing.player.head = PI / 2;
    assert.deepEqual(shout(standing), [true, false]);
    const turning = gather(scene, spots, { speed: 4 });
    assert.deepEqual(shout(turning), [false, true]);
});

test('people on their phones don’t hear it', () => {
    assert.deepEqual(heardAt([{ aside: 0, ahead: 3, doing: 'phone' }, { aside: 0.5, ahead: 4 }]), [false, true]);
});

test('they react after 0.15 to 0.4 seconds, nearer people sooner, and a little later facing away', () => {
    const gathering = gather(scene, [{ aside: 0.3, ahead: 1 }, { aside: 0.3, ahead: 4 }, { aside: 0.3, ahead: 7.9 }, { aside: -0.3, ahead: 4, head: PI }]);
    const { people, step } = gathering;
    const from = people.map(({ x }) => x);
    const began = people.map(() => 0);
    shout(gathering);
    for (let i = 1; i < 60; i++) {
        people.forEach((person, k) => { if (!began[k] && person.x !== from[k]) { began[k] = i * FRAME; } });
        step();
    }
    const [near, middle, far, away] = began;
    assert.ok(near >= 0.14 && near < middle && middle < far && far <= 0.43, `they began after ${began}`);
    assert.ok(away > middle + 0.1 && away < middle + 0.3, `${away} s facing away, and ${middle} s facing the player`);
});

test('they step to the nearer side, clear of the player’s way, look at the player, stand a moment and carry on', () => {
    for (const aside of [-0.6, -0.2, 0.2, 0.6]) {
        const gathering = gather(scene, [{ aside, ahead: 5 }]);
        const { people: [person], step } = gathering;
        shout(gathering);
        let looked = false;
        let stood = 0;
        let seconds = 0;
        while (person.task.name === 'aside' && seconds < 6) {
            step();
            seconds += FRAME;
            looked ||= isAside(person) && person.gaze !== null;
            if (person.task.name === 'aside') { stood = person.task.stood; }
        }
        assert.equal(person.x > 0, aside > 0, 'the nearer side');
        assert.ok(abs(person.x) > 0.9, `they stand ${person.x} m from the middle`);
        assert.ok(looked, 'they look at the player');
        assert.ok(stood >= ASIDE.standFor - FRAME, `they stood for ${stood} s`);
        assert.ok(seconds < ASIDE.longest + 2, 'they carry on, even if the player stays');
        step(240);
        assert.ok(abs(person.x - aside) < 0.1, `back where they stood, not at ${person.x}`);
    }
});

test('the faster the player is going, the quicker they move', () => {
    const quickest = [0, 2.5, SPEED.top].map((speed) => {
        const gathering = gather(scene, [{ aside: 0.1, ahead: 7 }], { speed });
        const { people: [person], step } = gathering;
        shout(gathering);
        let most = 0;
        for (let i = 0; i < 50; i++) {
            step();
            most = max(most, abs(person.wx));
        }
        return most;
    });
    assert.ok(quickest[0] < quickest[1] && quickest[1] < quickest[2], `they step at ${quickest}`);
    assert.ok(quickest[2] < 2.5, 'nobody leaps');
});

test('a group that has stopped parts, some to each side, and comes back together', () => {
    const spots = ring(5, 0.75, 5, 0.3);
    const gathering = gather(scene, spots, { together: true });
    const { people, step } = gathering;
    assert.ok(shout(gathering).every(Boolean));
    step(75);
    assert.ok(people.some(({ x }) => x > 0) && people.some(({ x }) => x < 0), 'some go to each side');
    assert.ok(people.every(({ x }) => abs(x) > 0.75), `the way is open: ${people.map(({ x }) => x.toFixed(2))}`);
    step(420);
    people.forEach(({ x }, i) => { assert.ok(abs(x - spots[i].aside) < 0.15, 'they’re back'); });
});

test('a party that walks parts, and then walks on beside each other', () => {
    const gathering = gather(scene, [{ aside: -0.35, ahead: 6, walks: 1.2 }, { aside: 0.35, ahead: 6, walks: 1.2 }], { together: true, speed: 4 });
    const { people: [left, right], step } = gathering;
    shout(gathering);
    step(50);
    assert.ok(right.x - left.x > 1.6, `they are ${right.x - left.x} m apart`);
    step(480);
    const apart = hypot(right.x - left.x, right.z - left.z);
    assert.ok(apart < 1, `they walk ${apart} m apart`);
    assert.ok(left.v > 0.8 && right.v > 0.8, 'they walk on');
});

test('nobody steps off the path, into anything solid or into anyone else, wherever they are', () => {
    let tried = 0;
    for (let place = 0; place < 160; place++) {
        // along both edges, where the solid things are, with more people than there's room for
        const x = [-4.6, -3.8, 3.8, 4.6][place % 4];
        const spots = Array.from({ length: 6 }, (_, i) => ({ aside: (i % 3 - 1) * 0.55, ahead: 3 + Math.floor(i / 3) * 0.6 }));
        const gathering = gather(scene, spots, { x, z: 50 - place * 0.65 });
        const { people, player, step } = gathering;
        const overlapping = () => max(...people.map((person) => intoSolids(scene, person)));
        const nearest = () => min(...people.flatMap((a, i) => people.slice(i + 1).map((b) => hypot(a.x - b.x, a.z - b.z))));
        // nobody can stand inside something to begin with
        if (overlapping() > 0 || people.some((person) => abs(person.x) > PATH.edge)) { continue; }
        tried++;
        shout(gathering);
        for (let i = 0; i < 90; i++) {
            step();
            assert.ok(people.every((person) => abs(person.x) <= PATH.edge + 1e-9), 'they stay on the path');
            assert.ok(overlapping() < 0.03, `${overlapping()} m into something at ${place}`);
            assert.ok(nearest() > 0.38, `two people are ${nearest()} m apart at ${place}`);
        }
        assert.equal(player.bumps, 0);
    }
    assert.ok(tried > 30, `only ${tried} places have room for them`);
});

test('with no room to either side they turn sideways', () => {
    // shoulder to shoulder across the way, with people on their phones who don't hear it
    const phones = [-1.1, -0.55, 0.55, 1.1].map((aside) => ({ aside, ahead: 4, doing: 'phone' as const }));
    const gathering = gather(scene, [{ aside: 0, ahead: 4 }, ...phones]);
    const { people: [person], step } = gathering;
    shout(gathering);
    assert.ok(person.task.name === 'aside' && person.task.narrow);
    step(80);
    assert.ok(abs(abs(person.head) - PI / 2) < 0.35, `they face ${person.head}`);
});

test('it takes 4 seconds to recharge, and too soon does nothing but say so', () => {
    const gathering = gather(scene, [{ aside: 0.2, ahead: 5 }]);
    const { player, step } = gathering;
    const heard: number[] = [];
    const stop = promenade.announcer.on('shout', ({ heard: count }) => { heard.push(count); });
    const pressAfter = (seconds: number) => {
        step(Math.round(seconds * 60) - 1);
        promenade.input.shout();
        step();
    };
    shout(gathering);
    assert.deepEqual(heard, [1]);
    const before = player.refused;
    pressAfter(2);
    assert.equal(heard.length, 1);
    assert.notEqual(player.refused, before);
    const { refused, recharging } = player;
    assert.ok(abs(recharging - (SHOUT.recharge - 2)) < 0.02, 'pressing too soon doesn’t start it again');
    pressAfter(2.05);
    assert.equal(heard.length, 2);
    assert.equal(player.refused, refused);
    stop();
});

test('the player keeps moving, with a raised hand at most', () => {
    const loud = gather(scene, [], { speed: 4 });
    shout(loud);
    assert.deepEqual(Object.values(loud.player.act!), ['palm']);
    loud.step(59);
    const { z, speed } = loud.player;
    assert.equal(loud.player.act, null);
    const quiet = gather(scene, [], { speed: 4 });
    quiet.step(60);
    assert.deepEqual([z, speed], [quiet.player.z, quiet.player.speed]);
});

test('a few of them say something, and never more than two', () => {
    const counts = Array.from({ length: 40 }, (_, seed) => {
        const said: string[] = [];
        const say = scene.cast.bubbles.say;
        scene.cast.bubbles.say = (...args: Parameters<typeof say>) => {
            said.push(String(args.find((arg) => typeof arg === 'string')));
            return say.apply(scene.cast.bubbles, args);
        };
        const gathering = gather(scene, ring(8, 0.9, 5), { seed });
        shout(gathering);
        for (let i = 0; i < 90; i++) { promenade.move(FRAME); }
        scene.cast.bubbles.say = say;
        return said.filter((words) => ['Oh!', 'Sorry!', 'Go ahead!'].includes(words)).length;
    });
    assert.equal(max(...counts), SHOUT.mostAnswers);
    assert.ok(counts.some((count) => count < 2));
});

test('a shout that opens a way at a sprint saves the player a bump', () => {
    const spots = [{ aside: 0.1, ahead: 7, walks: 1.2 }, { aside: -0.3, ahead: 7.4, walks: 1.2 }];
    const bumps = [false, true].map((shouts) => {
        const gathering = gather(scene, spots, { speed: SPEED.top });
        if (shouts) { promenade.input.shout(); }
        gathering.step(120);
        return gathering.player.bumps;
    });
    assert.ok(bumps[0] > 0);
    assert.equal(bumps[1], 0);
});

test('a press counts however short it was, once, and letting go of everything forgets it', () => {
    const input = new Input();
    assert.equal(input.takeShout(), false);
    input.shout();
    input.shout();
    assert.equal(input.takeShout(), true);
    assert.equal(input.takeShout(), false);
    input.shout();
    input.release();
    assert.equal(input.takeShout(), false);
});

test('nobody the player passes after a shout is touched while they stand aside', () => {
    const gathering = gather(scene, ring(4, 0.8, 5.5, 0.6), { speed: 4, together: true });
    const { people, player, step } = gathering;
    shout(gathering);
    let nearest = Infinity;
    for (let i = 0; i < 120; i++) {
        step();
        for (const person of people) { nearest = min(nearest, hypot(person.x - player.x, person.z - player.z) - girth(player) - girth(person)); }
    }
    assert.ok(nearest > 0, `${nearest} m`);
    assert.equal(player.bumps, 0);
});
