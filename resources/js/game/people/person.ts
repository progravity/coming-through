// Building one person: their shape, their painted texture and their material.
import { CanvasTexture, SRGBColorSpace, type BufferGeometry, type MeshToonMaterial, type Texture } from 'three';
import type { SeeThrough } from '../shared/see-through.ts';
import type { Vec3 } from '../shared/vectors.ts';
import type { Body } from './body.ts';
import { makePersonMaterial } from './material.ts';
import { paintPerson } from './paint-person.ts';
import type { Recipe } from './recipe.ts';
import { buildShape } from './shape.ts';
import type { BoneName } from './skeleton.ts';

/** What building people needs from the page. */
export interface Studio {
    newCanvas(size: number): HTMLCanvasElement;
    /** A canvas of SHEET pixels square that everyone is painted on before their texture is copied from it. */
    scratch: CanvasRenderingContext2D;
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
    tex: CanvasTexture;
    /** Where each bone starts, in the person's own space. */
    bp: Record<BoneName, Vec3>;
    B: Body;
    /** How far the arms must hang out to clear the hips and clothes, in radians. */
    armNeed: number;
}

/** The size of a texture for close up, and in the crowd. */
const CLOSE_TEXTURE = 1024;
const CROWD_TEXTURE = 512;

export function buildPerson(recipe: Recipe, studio: Studio, close = true): Person {
    const { body, geometry, armNeed } = buildShape(recipe, close);
    const texture = paintTexture(recipe, studio, close ? CLOSE_TEXTURE : CROWD_TEXTURE);
    const material = makePersonMaterial(texture, studio.ramp, studio.seeThrough);
    return { o: recipe, geo: geometry, mat: material, tex: texture, bp: body.joints, B: body, armNeed };
}

function paintTexture(recipe: Recipe, { scratch, newCanvas }: Studio, size: number): CanvasTexture {
    paintPerson(scratch, recipe);
    const canvas = newCanvas(size);
    canvas.getContext('2d')!.drawImage(scratch.canvas, 0, 0, size, size);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}
