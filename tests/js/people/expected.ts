// The cast with their recipes, and the fingerprints recorded from them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshBasicMaterial, MeshToonMaterial } from 'three';
import { geometryOf } from '../../../resources/js/game/people/person-geometry.ts';
import { rollOutfit, rollPerson, type Recipe } from '../../../resources/js/game/people/recipe.ts';
import { makeRig } from '../../../resources/js/game/people/rig.ts';
import { buildShape } from '../../../resources/js/game/people/shape.ts';
import { rng } from '../../../resources/js/game/shared/seeded-random.ts';
import { CAST, castName, castRecipe } from './cast.ts';
import { geometryPrint, skeletonPrint } from './fingerprint.ts';

type Print = Record<'recipe' | 'paint' | 'skeleton' | 'closeUp' | 'crowd' | 'levels', string>;

// Node's sin, cos and others can differ in the last bit between processors, so each kind has its own fingerprints.
export const expected: Record<string, Print> = JSON.parse(readFileSync(new URL(`./fingerprints.${process.arch}.json`, import.meta.url), 'utf8'));

export const cast: { name: string; recipe: Recipe }[] = CAST.map((member, i) => ({
    name: castName(member, i),
    recipe: castRecipe(member, { rng, rollPerson, rollOutfit }),
}));

/** Checks some of the cast close up, which is slow. Each part is a test file of its own, because Node runs files side by side. */
export async function checkCloseUp(part: number, parts: number): Promise<void> {
    const ink = new MeshBasicMaterial();
    for (const { name, recipe } of cast.filter((_, i) => i % parts === part)) {
        const { body, shape, armNeed } = buildShape(recipe, true);
        const geometry = geometryOf(shape);
        assert.equal(await geometryPrint(geometry), expected[name].closeUp, name);
        const rig = makeRig({ geo: geometry, mat: new MeshToonMaterial(), bp: body.joints, B: body }, ink);
        assert.equal(await skeletonPrint(rig, armNeed), expected[name].skeleton, name);
    }
}
