// Measures how the crowd behaves and how the player handles, over many runs in Node, to compare one version of the game with
// another. Nothing here is a test: after a change that may alter what people do, compare with the numbers from before it.
//
//   node scripts/measure-crowd.mjs                     measure, and compare with scripts/crowd-measurements.json
//   node scripts/measure-crowd.mjs --record            write that file from the code as it is now
//   node scripts/measure-crowd.mjs --first-seed=100    use other runs, to see how much is only chance
//
// Every number is the average over the runs, and ± is how much that average itself may be off by (two standard errors).
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const FILE = new URL('./crowd-measurements.json', import.meta.url);
const RUNS = 24;
const COUNTS = [60, 100];
/** Seconds to watch the crowd on its own, and to walk through it, each of two ways. */
const WATCH = 120;
const WALK = 60;
const RATE = 60;
/** A body's radius, against solid things. */
const BODY = 0.25;

/** How far someone is into something solid, or 0. */
function depth(walkable, x, z, radius) {
    let deepest = 0;
    walkable.solidsNear(x, z, 1, (dx, dz, r) => { deepest = Math.max(deepest, r + radius - Math.hypot(dx, dz)); });
    return deepest;
}

const mean = (list) => list.reduce((sum, value) => sum + value, 0) / (list.length || 1);
const share = (list, test) => 100 * list.filter(test).length / (list.length || 1);
const middle = (list, at) => list.toSorted((a, b) => a - b)[Math.floor(list.length * at)] ?? 0;
const spread = (list) => Math.sqrt(mean(list.map((value) => (value - mean(list)) ** 2)));

function watchCrowd(world, seed, count) {
    world.start(seed, count, false);
    const speeds = [];
    const doing = {};
    const stops = { alone: [], together: [] };
    const kinds = {};
    const since = new Map();
    const passes = new Map();
    const closest = [];
    const along = [];
    const across = [0, 0, 0, 0, 0, 0];
    let walking = 0;
    let stoodDoing = 0;
    let onPhone = 0;
    let looks = 0;
    let inside = 0;
    let touching = 0;
    let longest = 0;
    const insideSince = new Map();
    for (let step = 1; step <= WATCH * RATE; step++) {
        world.step();
        const { people, parties, walkable } = world;
        for (const party of parties) {
            const began = since.get(party);
            if (party.mode === 'stop' && began === undefined) {
                since.set(party, step);
                kinds[party.people.length > 1 ? party.kind : 'alone'] = (kinds[party.people.length > 1 ? party.kind : 'alone'] ?? 0) + 1;
            } else if (party.mode !== 'stop' && began !== undefined) {
                stops[party.people.length > 1 ? 'together' : 'alone'].push((step - began) / RATE);
                since.delete(party);
            }
        }
        for (const person of people) {
            if (depth(walkable, person.x, person.z, 0) > 0) {
                inside++;
                insideSince.set(person, insideSince.get(person) ?? step);
                longest = Math.max(longest, step - insideSince.get(person) + 1);
            } else {
                insideSince.delete(person);
            }
            if (depth(walkable, person.x, person.z, BODY) > 0.05) { touching++; }
        }
        if (step % 6 === 0) {
            for (let i = 0; i < people.length; i++) {
                const a = people[i];
                for (let j = i + 1; j < people.length; j++) {
                    const b = people[j];
                    const dz = a.z - b.z;
                    if (dz > 1.5 || dz < -1.5 || a.party === b.party) { continue; }
                    const distance = Math.hypot(a.x - b.x, dz);
                    const key = i * 1000 + j;
                    if (distance < 1.5) {
                        passes.set(key, Math.min(distance, passes.get(key) ?? 9));
                    } else if (passes.has(key)) {
                        closest.push(passes.get(key));
                        passes.delete(key);
                    }
                }
            }
        }
        if (step % 30) { continue; }
        const rows = Array(12).fill(0);
        for (const person of people) {
            looks++;
            rows[Math.min(11, Math.max(0, Math.floor((person.z - world.center + 30) / 5)))]++;
            across[Math.min(5, Math.floor((person.x + 6) / 2))]++;
            if (person.party.mode === 'stop') {
                stoodDoing++;
                const kind = person.act?.kind ?? (person.act ? 'habit' : 'nothing');
                doing[kind] = (doing[kind] ?? 0) + 1;
            } else {
                walking++;
                speeds.push(person.v);
                if (person.act?.R === 'phone' || person.act?.L === 'phone') { onPhone++; }
            }
        }
        along.push(spread(rows) / mean(rows));
    }
    const minutes = WATCH / 60;
    const partyCount = world.parties.length;
    const stopCount = Object.values(kinds).reduce((sum, value) => sum + value, 0);
    const together = (kinds.chat ?? 0) + (kinds.sight ?? 0) + (kinds.apart ?? 0);
    const sizes = [1, 2, 3, 4].map((size) => share(world.parties, ({ people }) => people.length === size));
    return {
        'walking speed, average (m/s)': mean(speeds),
        'walking speed, slowest tenth': middle(speeds, 0.1),
        'walking speed, middle': middle(speeds, 0.5),
        'walking speed, fastest tenth': middle(speeds, 0.9),
        'parties of one (%)': sizes[0],
        'parties of two (%)': sizes[1],
        'parties of three (%)': sizes[2],
        'parties of four (%)': sizes[3],
        'stops, per party a minute': stopCount / partyCount / minutes,
        'stops alone, length (s)': mean(stops.alone),
        'stops together, length (s)': mean(stops.together),
        'group stops: chat (%)': 100 * (kinds.chat ?? 0) / (together || 1),
        'group stops: a sight (%)': 100 * (kinds.sight ?? 0) / (together || 1),
        'group stops: own thing (%)': 100 * (kinds.apart ?? 0) / (together || 1),
        'time spent walking (%)': 100 * walking / looks,
        'walkers on a phone (%)': 100 * onPhone / walking,
        ...Object.fromEntries(['talk', 'phone', 'look', 'hips', 'photo', 'shade', 'strap', 'bag', 'pocket', 'point', 'habit', 'nothing']
            .map((kind) => [`standing, hands: ${kind} (%)`, 100 * (doing[kind] ?? 0) / (stoodDoing || 1)])),
        'passes under 1.5 m, per person a minute': 2 * closest.length / count / minutes,
        'closest in a pass, average (m)': mean(closest),
        'closest in a pass, nearest tenth': middle(closest, 0.1),
        'passes under 0.46 m (%)': share(closest, (value) => value < 0.46),
        'unevenness along the path': mean(along),
        ...Object.fromEntries(across.map((sum, i) => [`people ${i * 2 - 6} to ${i * 2 - 4} m across (%)`, 100 * sum / looks])),
        'center of body inside something (% of time)': 100 * inside / (WATCH * RATE * count),
        'body overlapping something (% of time)': 100 * touching / (WATCH * RATE * count),
        'longest inside something (s)': longest / RATE,
    };
}

/** Walks along the path and counts who is met, by how long they take to get over it. */
function walkThrough(world, seed, count, name, keysAt) {
    world.start(seed, count, true);
    const met = { brush: 0, bump: 0, hard: 0 };
    const last = new Map();
    for (let step = 0; step < WALK * RATE; step++) {
        world.press(keysAt(step / RATE));
        world.face(Math.PI);
        world.step();
        for (const person of world.people) {
            if (person.lastBump === undefined || last.get(person) === person.lastBump) { continue; }
            last.set(person, person.lastBump);
            const { lasts } = person.reaction;
            met[lasts <= 1 ? 'brush' : lasts < 3 ? 'bump' : 'hard']++;
        }
    }
    const { meters } = world.player;
    return {
        [`${name}: brushes per 100 m`]: 100 * met.brush / meters,
        [`${name}: bumps per 100 m`]: 100 * met.bump / meters,
        [`${name}: hard bumps per 100 m`]: 100 * met.hard / meters,
        [`${name}: speed made (m/s)`]: meters / WALK,
    };
}

/** How the player handles with nobody about. There's no chance in this. */
function handling(world) {
    const { PI } = Math;
    const turned = (from, to) => Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));
    const begin = (keys, seconds) => {
        world.start(1, 0, true);
        world.face(PI);
        world.press(keys);
        go(seconds);
    };
    const go = (seconds) => { for (let i = 0; i < Math.round(seconds * RATE); i++) { world.step(); } };
    const until = (done) => {
        let steps = 0;
        while (!done() && steps < 600) {
            world.step();
            steps++;
        }
        return steps / RATE;
    };
    const result = {};
    for (const [name, keys] of [['walking', ['KeyW']], ['hurrying', ['KeyW', 'ShiftLeft']]]) {
        begin(keys, 3);
        const { speed, z } = world.player;
        go(1);
        result[`${name}: speed (m/s)`] = Math.abs(world.player.z - z);
        const from = { x: world.player.x, z: world.player.z };
        world.press([]);
        result[`${name}: time to stop (s)`] = until(() => world.player.v === 0);
        result[`${name}: distance to stop (m)`] = Math.hypot(world.player.x - from.x, world.player.z - from.z);
        begin([], 0.5);
        world.press(keys);
        result[`${name}: time to 90% of full speed (s)`] = until(() => world.player.speed > speed * 0.9);
        begin(keys, 2);
        const { head, x } = world.player;
        const turnZ = world.player.z;
        world.press(keys.map((key) => (key === 'KeyW' ? 'KeyD' : key)));
        result[`${name}: time to turn 80 degrees (s)`] = until(() => turned(head, world.player.head) > 80 * PI / 180);
        result[`${name}: ground covered in that turn (m)`] = Math.hypot(world.player.x - x, world.player.z - turnZ);
        begin(keys, 2);
        world.press(keys.map((key) => (key === 'KeyW' ? 'KeyS' : key)));
        const before = world.player.head;
        result[`${name}: time to turn right round (s)`] = until(() => turned(before, world.player.head) > 170 * PI / 180);
    }
    begin([], 0.5);
    world.press(['KeyS']);
    const { head } = world.player;
    result['standing: time to turn right round (s)'] = until(() => turned(head, world.player.head) > 170 * PI / 180);
    begin(['KeyW'], 3);
    world.press(['KeyW', 'KeyD']);
    go(3);
    result['camera: lag behind the player (m)'] = Math.hypot(world.player.x - world.view.x, world.player.z - world.view.z);
    begin(['KeyW'], 2);
    world.press(['KeyD']);
    go(1.5);
    result['camera: swing after 1.5 s of turning aside (radians)'] = turned(PI, world.view.yaw);
    return result;
}

const weave = (time) => ['KeyW', 'ShiftLeft', ...(time % 6 < 2 ? ['KeyA'] : time % 6 >= 3 && time % 6 < 5 ? ['KeyD'] : [])];

function table(now, was) {
    const show = ({ average, give }) => `${average.toFixed(3).padStart(9)} ± ${give.toFixed(3).padEnd(6)}`;
    for (const [group, numbers] of Object.entries(now)) {
        console.log(`\n${group}`);
        for (const [name, value] of Object.entries(numbers)) {
            const old = was?.[group]?.[name];
            const apart = old ? Math.abs(old.average - value.average) : 0;
            // both averages may be off, so this is about one in twenty by chance
            const odd = old && apart > Math.hypot(old.give, value.give) + 1e-6 ? '  <- differs' : '';
            console.log(`  ${name.padEnd(54)}${old ? `${show(old)}  ` : ''}${show(value)}${odd}`);
        }
    }
}

async function main() {
    const first = Number(process.argv.find((arg) => arg.startsWith('--first-seed='))?.split('=')[1] ?? 1);
    const jobs = COUNTS.flatMap((count) => Array.from({ length: RUNS }, (_, i) => ({ count, seed: first + i })));
    jobs.sort((a, b) => b.count - a.count);
    const results = [];
    let handled;
    const workers = Math.min(8, availableParallelism());
    await Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { measuring: true } });
        const next = () => worker.postMessage(handled === undefined ? (handled = null, { handling: true }) : jobs.shift() ?? null);
        worker.on('message', (message) => {
            if (message.handling) { handled = message.handling; } else if (message.result) { results.push(message); }
            next();
        });
        worker.on('error', reject);
        worker.on('exit', resolve);
    })));
    const now = {};
    for (const count of COUNTS) {
        const runs = results.filter((one) => one.count === count).map(({ result }) => result);
        now[`${count} people`] = Object.fromEntries(Object.keys(runs[0]).map((name) => {
            const values = runs.map((run) => run[name]);
            return [name, { average: mean(values), give: 2 * spread(values) / Math.sqrt(values.length - 1) }];
        }));
    }
    now['the player, alone'] = Object.fromEntries(Object.entries(handled).map(([name, average]) => [name, { average, give: 0 }]));
    if (process.argv.includes('--record')) {
        writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`);
        table(now);
    } else {
        table(now, JSON.parse(readFileSync(FILE, 'utf8')));
    }
}

if (isMainThread || !workerData?.measuring) {
    await main();
} else {
    const { makeWorld } = await import('../tests/js/crowd/world.ts');
    const world = await makeWorld();
    parentPort.on('message', (job) => {
        if (!job) {
            parentPort.close();
        } else if (job.handling) {
            parentPort.postMessage({ handling: handling(world) });
        } else {
            const { count, seed } = job;
            parentPort.postMessage({
                ...job,
                result: {
                    ...watchCrowd(world, seed, count),
                    ...walkThrough(world, seed, count, 'strolling straight on', () => ['KeyW']),
                    ...walkThrough(world, seed, count, 'hurrying from side to side', weave),
                },
            });
        }
    });
    parentPort.postMessage({ ready: true });
}
