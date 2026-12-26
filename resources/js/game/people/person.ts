// One person, ready to draw: their shape, their painted texture and their material, made from the parts that workshop.ts builds.
import { CanvasTexture, SRGBColorSpace, Texture, type BufferGeometry, type MeshToonMaterial } from 'three';
import type { SeeThrough } from '../shared/see-through.ts';
import type { Vec3 } from '../shared/vectors.ts';
import { BODY_TYPES } from './body-types.ts';
import { makeBody, type Body } from './body.ts';
import { levelsOf, type Levels } from './detail-levels.ts';
import { makePersonMaterial } from './material.ts';
import { geometryOf } from './person-geometry.ts';
import type { PersonParts } from './person-parts.ts';
import type { Recipe } from './recipe.ts';
import type { BoneName } from './skeleton.ts';

/** What everyone is drawn with. */
export interface Light {
    /** The steps light falls in; see shared/cel-ramp.ts. */
    ramp: Texture;
    seeThrough: SeeThrough;
}

/** Someone built and ready to draw. Everything that moves or draws people reads these by their short names. */
export interface Person {
    /** The recipe they were built from. */
    o: Recipe;
    geo: BufferGeometry;
    mat: MeshToonMaterial;
    tex: Texture;
    /** Where each bone starts, in the person's own space. */
    bp: Record<BoneName, Vec3>;
    B: Body;
    /** How far the arms must hang out to clear the hips and clothes, in radians. */
    armNeed: number;
}

/** Puts someone together. three.js draws materials in the order they were made, so the order people are put together in matters. */
export function assemble(recipe: Recipe, { shape, armNeed, simpler, paint }: PersonParts, { ramp, seeThrough }: Light): Person & Partial<Levels> {
    const body = makeBody(BODY_TYPES[recipe.type]);
    const geo = geometryOf(shape);
    const tex = textureOf(paint);
    return {
        o: recipe,
        geo,
        mat: makePersonMaterial(tex, ramp, seeThrough),
        tex,
        bp: body.joints,
        B: body,
        armNeed,
        ...(simpler && levelsOf(geo, simpler)),
    };
}

function textureOf(paint: PersonParts['paint']): Texture {
    const texture = paint instanceof HTMLCanvasElement ? new CanvasTexture(paint) : new Texture(paint);
    if (!(paint instanceof HTMLCanvasElement)) {
        // it was turned over when it was made, because a bitmap can't be on the way to the graphics chip
        texture.flipY = false;
        texture.needsUpdate = true;
    }
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}
