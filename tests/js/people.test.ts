import assert from 'node:assert/strict';
import test from 'node:test';
import { cast, expected } from './people/expected.ts';
import { digest, geometryPrint, recipePrint } from './people/fingerprint.ts';
import { RECORDED_ON_A_MAC } from './people/recorded-on-a-mac.ts';
import { recordingCanvas } from './people/recording-canvas.ts';
import { BODY_TYPES } from '../../resources/js/game/people/body-types.ts';
import { paintPerson } from '../../resources/js/game/people/paint-person.ts';
import { geometryOf } from '../../resources/js/game/people/person-geometry.ts';
import { LEVEL_TRIANGLES } from '../../resources/js/game/people/person-parts.ts';
import { HAIR_F, HAIR_M, type BeardName, type Pattern } from '../../resources/js/game/people/recipe.ts';
import { buildShape } from '../../resources/js/game/people/shape.ts';
import { simplify } from '../../resources/js/game/people/simplify.ts';
import { BAGS, BOTTOMS, GLASSES, HATS, OUTERS, SHOES, TOPS } from '../../resources/js/game/people/wardrobe.ts';

test('the cast wears everything there is', () => {
    const beards: BeardName[] = ['full', 'big', 'goatee', 'tash'];
    const patterns: Pattern[] = ['', 'stripes', 'wide', 'block', 'graphic', 'raglan', 'plaid', 'dots', 'floral', 'pin'];
    const recipes = cast.map(({ recipe }) => recipe);
    const choices: [string, string[], (string | null)[]][] = [
        ['body type', Object.keys(BODY_TYPES), recipes.map(({ type }) => type)],
        ['hairstyle', [...HAIR_M, ...HAIR_F], recipes.map(({ hair }) => hair)],
        ['beard', beards, recipes.map(({ beard }) => beard)],
        ['top', Object.keys(TOPS), recipes.map(({ top }) => top)],
        ['layer', Object.keys(OUTERS), recipes.map(({ outer }) => outer)],
        ['bottom', Object.keys(BOTTOMS), recipes.map(({ bottom }) => bottom)],
        ['shoes', Object.keys(SHOES), recipes.map(({ shoes }) => shoes)],
        ['hat', Object.keys(HATS), recipes.map(({ hat }) => hat)],
        ['glasses', Object.keys(GLASSES), recipes.map(({ glasses }) => glasses)],
        ['bag', Object.keys(BAGS), recipes.map(({ bag }) => bag)],
        ['pattern', patterns, recipes.map(({ colors }) => colors.top.pat)],
    ];
    for (const [kind, all, worn] of choices) {
        assert.deepEqual(all.filter((choice) => !worn.includes(choice)), [], `${kind} nobody in the cast has`);
    }
});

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

// Without a graphics chip to say which triangles can be seen, the levels here keep the hidden ones too.
test('everyone still has the same shape in the crowd, at every detail level', RECORDED_ON_A_MAC, async () => {
    for (const { name, recipe } of cast) {
        const { shape } = buildShape(recipe, false);
        assert.equal(await geometryPrint(geometryOf(shape)), expected[name].crowd, name);
        assert.equal(await digest(simplify(shape, null, LEVEL_TRIANGLES)), expected[name].levels, name);
    }
});
