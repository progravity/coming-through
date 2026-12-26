import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CAST, castName, castRecipe } from './people/cast.ts';
import { digest } from './people/fingerprint.ts';
import { moves } from './people/moves.ts';
import { RECORDED_ON_A_MAC } from './people/recorded-on-a-mac.ts';
import { chooseActivities, perform, ROUTINES } from './people/routines.ts';
import { rollOutfit, rollPerson } from '../../resources/js/game/people/recipe.ts';
import { rng } from '../../resources/js/game/shared/seeded-random.ts';

interface Recording {
    routines: Record<string, Record<string, string>>;
    activities: Record<string, string>;
}

// Recorded from the demo's own code. Each print is how many random numbers have been used and a hash of where every bone and
// both feet are. Node's sin and others differ in the last bit between processors, so each kind has its own.
const file = new URL(`./people/movement.${process.arch}.json`, import.meta.url);
const recorded: Recording = JSON.parse(readFileSync(file, 'utf8'));

test('everyone still moves exactly the same', RECORDED_ON_A_MAC, async (t) => {
    assert.deepEqual(ROUTINES.map(({ name }) => name), Object.keys(recorded.routines));
    for (const routine of ROUTINES) {
        await t.test(routine.name, async () => {
            assert.deepEqual(await perform(routine, moves, { rng, rollPerson, digest }), recorded.routines[routine.name]);
        });
    }
});

test('everyone still takes up the same habits, activities and pauses', async () => {
    const chosen: Record<string, string> = {};
    for (const [i, member] of CAST.entries()) {
        if (i % 4) { continue; }
        chosen[castName(member, i)] = await chooseActivities(castRecipe(member, { rng, rollPerson, rollOutfit }), member.seed, moves, { rng, digest });
    }
    assert.deepEqual(chosen, recorded.activities);
});
