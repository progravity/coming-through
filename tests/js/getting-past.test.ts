// Bumping into people costs momentum, but nobody holds the player up: they slip past each other, and groups give way.
import assert from 'node:assert/strict';
import test from 'node:test';
import { girth } from '../../resources/js/game/player/bumps.ts';
import { PATH } from '../../resources/js/game/crowd/tuning.ts';
import { PLAYER_BUMPED, SPEED, type Strength } from '../../resources/js/game/player/tuning.ts';
import { CLEAR, gather, intoSolids, ring, rows, type Spot } from './crowd/gathering.ts';
import { makeScene } from './crowd/scene.ts';

const { abs, hypot, max, min } = Math;
const FRAME = 1 / 60;
/** As long as anyone may keep the player from getting on, in seconds. */
const HELD_AT_MOST = 0.3;
const scene = await makeScene();
const { promenade } = scene;

interface Way {
    bumps: Strength[];
    /** The longest in one go that the player got on more slowly than a walk. */
    held: number;
    /** On average until they were past everyone, in m/s. */
    pace: number;
    /** How near bodies got, as a share of where they touch. */
    nearest: number;
    past: boolean;
    speeds: number[];
}

/** Goes straight on, at `speed` to begin with, until everyone is behind, or for six seconds. */
function goThrough(spots: Spot[], speed: number, { x = 0, z = CLEAR } = {}, each: () => void = () => {}): Way {
    const { people, player, step } = gather(scene, spots, { speed, x, z });
    const way: Way = { bumps: [], held: 0, pace: 0, nearest: Infinity, past: false, speeds: [] };
    const stop = promenade.announcer.on('bump', ({ strength }) => { way.bumps.push(strength); });
    let held = 0;
    let i = 0;
    for (; i < 360 && !way.past; i++) {
        const { z: before } = player;
        step();
        each();
        const made = (before - player.z) / FRAME;
        held = made < SPEED.starting * 0.95 ? held + FRAME : 0;
        way.held = max(way.held, held);
        way.speeds.push(made);
        for (const person of people) { way.nearest = min(way.nearest, hypot(person.x - player.x, person.z - player.z) / (girth(player) + girth(person))); }
        way.past = people.every((person) => person.z > player.z + 0.5);
    }
    stop();
    way.pace = (z - player.z) / i / FRAME;
    return way;
}

test('after any bump the player is past within a moment, however fast they came and wherever they hit', () => {
    for (const speed of [SPEED.starting, 2.5, 4, SPEED.top]) {
        for (const aside of [-0.4, -0.2, 0, 0.2, 0.4]) {
            for (const spot of [{ aside, ahead: 1.5 }, { aside, ahead: 2.5, walks: 1.2 }, { aside, ahead: 1.5, doing: 'phone' as const }]) {
                const way = goThrough([spot], speed);
                const what = `at ${speed} m/s into someone ${aside} m aside, ${spot.walks ? 'walking' : spot.doing ?? 'standing'}`;
                assert.ok(way.past, `${what}: never got past`);
                assert.ok(way.held <= HELD_AT_MOST, `${what}: held for ${way.held} s`);
                assert.ok(way.nearest > 0.75, `${what}: through each other, at ${way.nearest}`);
            }
        }
    }
});

test('the other person gives way to the side they were hit on, and dead center to where there’s more room', () => {
    for (const aside of [-0.3, 0.3]) {
        const { people: [person], step } = gather(scene, [{ aside, ahead: 1.5 }], { speed: 4 });
        step(60);
        assert.ok((person.x - aside) * aside > 0, `from ${aside} to ${person.x}`);
    }
    // someone beside them leaves room only on the other side
    for (const side of [-1, 1]) {
        const { people: [person], step } = gather(scene, [{ aside: 0, ahead: 1.5 }, { aside: side * 0.7, ahead: 1.6 }], { speed: 4 });
        step(25);
        assert.ok(person.x * side < -0.1, `someone at ${side}, and they went to ${person.x}`);
    }
});

const GROUPS: Record<string, Spot[]> = {
    'a line across the way': rows(1, 9, 0.5, 2),
    'three close rows': rows(3, 8, 0.5, 2),
    'a ring of four': ring(4, 0.8, 2.6),
    'a ring of six': ring(6, 0.8, 2.6, 0.3),
    'one behind the other': rows(8, 1, 0.5, 2),
    'a cup, open toward the player': Array.from({ length: 9 }, (_, i) => ({ aside: (i - 4) * 0.45, ahead: 3.2 - abs(i - 4) * 0.3 })),
    'thirty people in a block': rows(5, 6, 0.45, 2),
    'the whole width of the path': rows(1, 25, 0.42, 2),
};

for (const [name, spots] of Object.entries(GROUPS)) {
    test(`${name}: someone pushing on gets through at about a walk or better`, () => {
        for (const speed of [SPEED.starting, 4, SPEED.top]) {
            for (const x of [-0.2, 0, 0.1]) {
                const way = goThrough(spots.map((spot) => ({ ...spot, aside: spot.aside - x })), speed, { x });
                assert.ok(way.past, `at ${speed} m/s they never got through`);
                assert.ok(way.held <= HELD_AT_MOST, `at ${speed} m/s they were held for ${way.held} s`);
                assert.ok(way.pace > SPEED.starting, `at ${speed} m/s they went ${way.pace} m/s`);
                assert.ok(way.nearest > 0.75, `at ${speed} m/s bodies were at ${way.nearest}`);
            }
        }
    });
}

test('nobody is pushed off the path or into anything solid', () => {
    let tried = 0;
    for (let i = 0; i < 120; i++) {
        const x = [-4.5, -3.8, 3.8, 4.5][i % 4];
        const z = 50 - i * 0.85;
        const spots = rows(3, 3, 0.5, 1.5);
        if (spots.some(({ aside, ahead }) => intoSolids(scene, { x: x + aside, z: z - ahead }) > 0 || abs(x + aside) > PATH.edge)) { continue; }
        tried++;
        goThrough(spots, 4, { x, z }, () => {
            for (const person of promenade.crowd.people) {
                assert.ok(abs(person.x) <= PATH.shovedEdge + 1e-9, `off the path at ${person.x}`);
                assert.ok(intoSolids(scene, person) < 0.05, `${intoSolids(scene, person)} m into something`);
            }
        });
    }
    assert.ok(tried > 20, `only ${tried} places have room for them`);
});

test('several bumps close together each cost momentum, but never add up to a standstill', () => {
    const { player, step } = gather(scene, [1.5, 2.6, 3.7].map((ahead) => ({ aside: 0, ahead })), { speed: SPEED.top });
    const costs: number[] = [];
    let momentum = 0;
    const stop = promenade.announcer.on('bump', ({ strength }) => { if (strength !== 'brush') { costs.push(player.momentum / momentum); } });
    let slowest = Infinity;
    for (let i = 0; i < 120; i++) {
        momentum = player.momentum;
        step();
        slowest = min(slowest, player.speed);
        assert.ok(player.effects.length <= 1);
    }
    stop();
    assert.ok(costs.length >= 2, `${costs.length} bumps`);
    assert.ok(costs.every((kept) => kept < 0.7), `they kept ${costs}`);
    assert.ok(slowest >= SPEED.starting * 0.95, `they slowed to ${slowest} m/s`);
});

test('a touch at a sprint is judged by how fast the two really close', () => {
    /** Someone who is touched this far ahead of the player's middle: the less, the more they're beside them. */
    const strengthAt = (ahead: number) => {
        const { people: [other], player: someone } = gather(scene, [{ aside: 0, ahead: 2 }]);
        const reach = girth(someone) + girth(other) - 0.01;
        const { step } = gather(scene, [{ aside: Math.sqrt(reach * reach - ahead * ahead), ahead }], { speed: SPEED.top });
        const strengths: Strength[] = [];
        const stop = promenade.announcer.on('bump', ({ strength }) => { strengths.push(strength); });
        step();
        stop();
        return strengths[0];
    };
    assert.deepEqual([0.08, 0.2, 0.45].map(strengthAt), ['brush', 'bump', 'hard']);
});

test('a hard bump at a sprint leaves a quarter of momentum, and the player no slower than a walk', () => {
    const { player, step } = gather(scene, [{ aside: 0.05, ahead: 1.5 }], { speed: SPEED.top });
    let before = player.momentum;
    while (!player.bumps) {
        before = player.momentum;
        step();
    }
    assert.ok(abs(player.momentum - before * PLAYER_BUMPED.hard.keeps) < 0.03);
    assert.ok(player.speed >= SPEED.starting);
    step(45);
    assert.ok(player.speed > 2, 'and they pick up again');
});

test('coming up behind someone slower, the player settles to one pace and goes past without surging', () => {
    for (const pace of [0.9, 1.2, 1.5]) {
        for (const aside of [0, 0.1, 0.3]) {
            const way = goThrough([{ aside, ahead: 1.5, walks: -pace }], SPEED.starting);
            const what = `behind someone at ${pace} m/s, ${aside} m aside`;
            assert.ok(way.past, `${what}: never got past`);
            assert.ok(way.held <= HELD_AT_MOST, `${what}: held for ${way.held} s`);
            // a dip is dropping well below the fastest since the last one, and picking up again
            let dips = 0;
            let peak = 0;
            let low = Infinity;
            for (const made of way.speeds) {
                peak = max(peak, made);
                low = made < peak - 0.3 ? min(low, made) : low;
                if (made > low + 0.3) {
                    dips++;
                    peak = made;
                    low = Infinity;
                }
            }
            assert.ok(dips <= 1, `${what}: slowed ${dips} times`);
        }
    }
});

test('standing still, the player is walked round, and only brushed by whoever isn’t looking', () => {
    const { people: [person], player, step } = gather(scene, [{ aside: 0.05, ahead: 5, walks: 1.2 }]);
    let nearest = Infinity;
    for (let i = 0; i < 480; i++) {
        step();
        nearest = min(nearest, hypot(person.x - player.x, person.z - player.z));
    }
    assert.ok(nearest > 0.45, `they came as near as ${nearest} m`);
    assert.ok(person.z > player.z + 1, 'and went on');
});
