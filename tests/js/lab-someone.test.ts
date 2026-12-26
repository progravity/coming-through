import assert from 'node:assert/strict';
import test from 'node:test';
import { rollPlayer } from '../../resources/js/game/dress-crowd.ts';
import { dress, pick, PLAYER, ROW_NAMES, ROWS, type RowName, type Someone, withOutfit } from '../../resources/js/game/labs/someone.ts';
import { rollOutfit, rollPerson } from '../../resources/js/game/people/recipe.ts';
import { rng } from '../../resources/js/game/shared/seeded-random.ts';

const MAN: Someone = PLAYER;
const recipeOf = (someone: Someone) => dress(someone).look.recipe;
const picking = (someone: Someone, picks: Partial<Record<RowName, string>>): Someone => Object.entries(picks).reduce((now, [name, value]) => pick(now, name as RowName, value), someone);
/** The first seed from which a woman is rolled, wearing something only women do. */
const inSkirt = (): Someone => {
    for (let seed = 0; ; seed++) {
        const { bottom, top } = rollPerson(seed);
        if (top === 'dress' || bottom === 'pleated') { return { seed, outfit: null, picks: {} }; }
    }
};

test('people are the ones the game rolls', () => {
    assert.deepEqual(recipeOf(PLAYER), rollPlayer());
    for (const seed of [0, 7, 4821, 999_999]) { assert.deepEqual(recipeOf({ seed, outfit: null, picks: {} }), rollPerson(seed)); }
    assert.deepEqual(recipeOf(withOutfit(PLAYER, 5)), rollOutfit(rollPlayer(), rng(5)));
});

test('everything the Wardrobe offers can be worn, and shows as worn', () => {
    for (const start of [MAN, inSkirt(), picking(MAN, { bag: 'backpack', layer: 'denim', hat: 'none' })]) {
        for (const name of ROW_NAMES) {
            for (const { value } of ROWS[name].options(dress(start).look)) {
                assert.equal(ROWS[name].worn(dress(pick(start, name, value)).look), value, `${name} ${value}`);
            }
        }
    }
});

test('picking what they had to begin with leaves nothing to remember', () => {
    const changed = picking(MAN, { body: 'plus', glasses: 'round' });
    assert.deepEqual(changed.picks, { body: 'plus', glasses: 'round' });
    const { type, glasses } = recipeOf(MAN);
    assert.deepEqual(picking(changed, { body: type, glasses }), MAN);
});

test('clothes, hair and beards suit the body', () => {
    const man = recipeOf(pick(inSkirt(), 'body', 'big'));
    assert.notEqual(man.top, 'dress');
    assert.ok(!['skirt', 'pleated', 'maxi'].includes(man.bottom));
    const woman = recipeOf(picking(MAN, { hair: 'quiff', beard: 'big', body: 'curvy' }));
    assert.equal(woman.hair, 'long');
    assert.equal(woman.beard, null);
});

test('nobody does what their clothes don’t allow', () => {
    const strapped = picking(MAN, { bag: 'backpack', doing: 'strap' });
    assert.equal(dress(strapped).look.doing, 'strap');
    assert.equal(dress(pick(strapped, 'bag', 'none')).look.doing, null);
});

test('a new outfit replaces the clothes that were picked, but not the person', () => {
    const before = picking(MAN, { body: 'big', skin: '7', hat: 'sunhat', top: 'tank', 'top-color': '9' });
    const after = withOutfit(before, 12);
    assert.deepEqual(after.picks, { body: 'big', skin: '7' });
    assert.deepEqual(after.outfit, { seed: 12, sex: 'm' });
});

test('an outfit stays the same when the body changes', () => {
    const before = withOutfit(MAN, 12);
    const { colors, shoes } = recipeOf(before);
    const after = recipeOf(pick(before, 'body', 'petite'));
    assert.deepEqual({ colors: after.colors, shoes: after.shoes }, { colors, shoes });
});
