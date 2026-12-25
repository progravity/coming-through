// Does one of the runs in Node and checks that it still comes out exactly as recorded, and that everyone keeps to the ground
// they may be on. Each run is a test file of its own, because Node runs files side by side.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PATH } from '../../../resources/js/game/crowd/tuning.ts';
import type { Walkable } from '../../../resources/js/game/places/park/walkable.ts';
import { rng } from '../../../resources/js/game/shared/seeded-random.ts';
import { digest } from '../people/fingerprint.ts';
import { crowdCode, type CrowdParts } from './code.ts';
import { record, type Recording, type RunName, RUNS } from './runs.ts';
import { makeScene } from './scene.ts';

// Recorded from the demo's own code. Node's sin and others differ in the last bit between processors, so each kind has its own.
const file = new URL(`./recordings.${process.arch}.json`, import.meta.url);
const recorded: Record<RunName, Recording> = JSON.parse(readFileSync(file, 'utf8'));

/**
 * The player is never inside anything solid, but the crowd sometimes is. People can be put down inside something when they arrive
 * or move to the other end, and now and then someone out by the railings walks into something. They are always moved out again:
 * at once as a rule, and within this many seconds where it's crowded.
 */
const LONGEST_INSIDE = 6;

/** Whether the middle of someone's body is inside something solid. */
export function isInside(walkable: Walkable, x: number, z: number): boolean {
    let inside = false;
    walkable.solidsNear(x, z, 0, (dx, dz, r) => { inside ||= Math.hypot(dx, dz) < r; });
    return inside;
}

/** Watches every frame of a run. */
function watchGround({ promenade: { crowd }, promenade, park: { walkable } }: CrowdParts): (time: number) => void {
    const insideSince = new Map<object, number>();
    return (time) => {
        for (const person of crowd.people) {
            assert.ok(Math.abs(person.x) <= PATH.edge, `someone is ${person.x} m from the middle of the path`);
            if (!isInside(walkable, person.x, person.z)) {
                insideSince.delete(person);
                continue;
            }
            const since = insideSince.get(person) ?? time;
            insideSince.set(person, since);
            assert.ok(time - since < LONGEST_INSIDE, `someone has been inside something since ${since} s, at ${person.x}, ${person.z}`);
        }
        const { player } = promenade;
        if (!player) { return; }
        assert.ok(walkable.open(player.x, player.z), `the player is off the ground at ${player.x}, ${player.z}`);
        assert.ok(!isInside(walkable, player.x, player.z), `the player is inside something at ${player.x}, ${player.z}`);
    };
}

export function checkRun(name: RunName): void {
    test(`${name}: everyone still does exactly the same, on ground they may be on`, async () => {
        const run = RUNS.find((one) => one.name === name)!;
        const scene = await makeScene();
        const seconds = run.secondsInNode ?? run.seconds;
        const now = await record({ ...run, seconds }, crowdCode(scene), { rng, digest }, watchGround(scene));
        assert.deepEqual(now, recorded[name]);
    });
}
