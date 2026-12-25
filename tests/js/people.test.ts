import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CAST, castName, castRecipe } from './people/cast.ts';
import { digest, recipePrint } from './people/fingerprint.ts';
import { recordingCanvas } from './people/recording-canvas.ts';
import { paintPerson } from '../../resources/js/game/people/paint-person.ts';
import { rollOutfit, rollPerson } from '../../resources/js/game/people/recipe.ts';
import { rng } from '../../resources/js/game/shared/seeded-random.ts';

// Node's sin, cos and others can differ in the last bit between processors, so each kind has its own fingerprints.
const expected = JSON.parse(readFileSync(new URL(`./people/fingerprints.${process.arch}.json`, import.meta.url), 'utf8'));
const cast = CAST.map((member, i) => ({ name: castName(member, i), recipe: castRecipe(member, { rng, rollPerson, rollOutfit }) }));

test('everyone is still rolled the same', async () => {
    for (const { name, recipe } of cast) {
        assert.equal(await recipePrint(recipe), expected[name].recipe, name);
    }
});

test('everyone is still painted the same', async () => {
    for (const { name, recipe } of cast) {
        const { context, drawn } = recordingCanvas();
        paintPerson(context, recipe);
        assert.equal(await digest(drawn), expected[name].paint, name);
    }
});
