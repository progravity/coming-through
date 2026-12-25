// Building one person's shape from their recipe, from the skin out.
import type { BufferGeometry } from 'three';
import { clamp } from '../shared/math.ts';
import { addBag } from './bags.ts';
import { addBareSkin } from './bare-skin.ts';
import { addBeard } from './beard.ts';
import { BODY_TYPES } from './body-types.ts';
import { makeBody, type Body } from './body.ts';
import { addGlasses } from './glasses.ts';
import { addHair, coversEars } from './hair.ts';
import { addHat } from './hats.ts';
import { addEars, addHead, makeHead } from './head.ts';
import { addSkirt, addTrousers } from './lower.ts';
import { PersonMesh } from './person-mesh.ts';
import type { HairName, Recipe } from './recipe.ts';
import { addShoes } from './shoes.ts';
import { addUpper, drape } from './upper.ts';
import { BOTTOMS, OUTERS, TOPS, type Skirt, type Trousers, type Upper } from './wardrobe.ts';

export interface Shape {
    body: Body;
    geometry: BufferGeometry;
    /** How far the arms must hang out to clear the hips and clothes, in radians. */
    armNeed: number;
}

/** `close` is for looking at someone close up. In the crowd they have about a quarter of the triangles. */
export function buildShape(recipe: Recipe, close: boolean): Shape {
    const body = makeBody(BODY_TYPES[recipe.type]);
    const mesh = new PersonMesh();
    addClothes(mesh, body, recipe, close ? 2 : 1);
    if (recipe.bag && recipe.bag !== 'none') {
        addBag(mesh, body, recipe.bag, close);
    }
    addEverythingOnHead(mesh, body, recipe, close);
    return { body, geometry: mesh.toGeometry(), armNeed: armRoom(body, TOPS[recipe.top], OUTERS[recipe.outer]) };
}

function addClothes(mesh: PersonMesh, body: Body, recipe: Recipe, level: number): void {
    const top = TOPS[recipe.top];
    const outer = OUTERS[recipe.outer];
    const lower = top.dress ?? BOTTOMS[recipe.bottom];
    const skirt = lower.skirt !== undefined;
    /** The room the hips take up under a top. */
    const under = lower.skirt === undefined ? lower.ease : 0.012;

    addBareSkin(mesh, body, recipe, level);
    if (lower.skirt === undefined) {
        addTrousers(mesh, body, lower, level);
    } else {
        addSkirt(mesh, body, lower, level);
    }
    const tucked = Boolean(top.tuck || (skirt && !top.dress));
    addUpper(mesh, body, fitTop(top, lower, outer), { areas: { body: 'top', arm: 'topArm' }, level, under: tucked ? 0 : under });
    if (outer) {
        addUpper(mesh, body, outer, { areas: { body: 'out', arm: 'outArm' }, level, layer: 0.006, under: under + 0.004 });
    }
    addShoes(mesh, body, recipe.shoes, level);
}

/** A top as it's worn: tucked into a skirt, and slimmed down with only its body left under a jacket with sleeves. */
function fitTop(top: Upper, lower: Skirt | Trousers, outer: Upper | null): Upper {
    const worn = { ...top };
    const tuckIn = lower.skirt !== undefined && !top.dress;
    if (tuckIn) {
        worn.tuck = true;
        worn.hem = 1.0;
        worn.gather = 0;
        worn.ease = Math.min(top.ease, 0.01);
    }
    if (outer?.sleeve) {
        worn.sleeve = 0;
        worn.ease = Math.min(top.ease, 0.009);
        worn.gather = 0;
        if (outer.hood || outer.collar === 'shirt') {
            worn.collar = null;
        }
        if (!top.dress && !tuckIn) {
            worn.hem = Math.max(top.hem, outer.hem + 0.008); // never peeking out below
        }
    }
    return worn;
}

function addEverythingOnHead(mesh: PersonMesh, body: Body, recipe: Recipe, detailed: boolean): void {
    const head = makeHead(recipe.face, body);
    const hat = recipe.hat && recipe.hat !== 'none' ? recipe.hat : null;
    const hair = hat ? hairUnderHat(recipe.hair) : recipe.hair;
    addHead(mesh, head, detailed);
    if (!coversEars(hair)) {
        addEars(mesh, head, detailed);
    }
    addHair(mesh, head, hair, detailed, hat !== null);
    if (recipe.beard) {
        addBeard(mesh, head, recipe.beard, detailed);
    }
    if (hat) {
        addHat(mesh, head, hat, detailed);
    }
    if (recipe.glasses && recipe.glasses !== 'none') {
        addGlasses(mesh, head, recipe.glasses, detailed);
    }
}

/** Some hair doesn't fit under a hat, so it's worn another way. */
function hairUnderHat(hair: HairName): HairName {
    if (hair === 'afro') { return 'curls'; }
    return hair === 'bun' ? 'ponytail' : hair;
}

function armRoom(body: Body, top: Upper, outer: Upper | null): number {
    const { fall, ease } = outer ?? top;
    const thick = ease + (outer?.sleeve ? outer.wide ?? 0 : 0);
    const cloth = drape(body, fall);
    const shoulderHeight = 1.417;
    let need = 0;
    for (let y = 0.92; y < 1.2; y += 0.04) {
        const below = shoulderHeight - y;
        need = Math.max(need, (cloth(y)![0] + thick + body.armRadius(below)[0] + 0.004 - body.type.shoulder) / below);
    }
    return clamp(need, 0, 0.42);
}
