// What the game and the labs both need before anything can be shown: the stage and the park, people's materials, and what builds
// them. Nothing is built yet.
import { type Material, Vector4 } from 'three';
import type { Device, GameOptions } from './options.ts';
import { SHEET } from './people/atlas.ts';
import { DetailLevels } from './people/detail-levels.ts';
import { makeInkMaterial } from './people/material.ts';
import { buildPerson as buildPersonIn, type Person, type Studio } from './people/person.ts';
import type { Recipe } from './people/recipe.ts';
import { Park, type ParkStudio } from './places/park/park.ts';
import { makeCelRamp } from './shared/cel-ramp.ts';
import type { SeeThrough } from './shared/see-through.ts';
import { Cast } from './stage/cast.ts';
import { Screen } from './stage/screen.ts';
import { Stage } from './stage/stage.ts';

/** Nothing is drawn sharper than this many pixels to each of the page's. */
const SHARPEST = 2;
/** A page narrower than this is likely a phone. */
const PHONE = 700;
/** Pixels across each of the park's tiles, to begin with. */
const TILES = { phone: 256, other: 512 };

export interface World {
    screen: Screen;
    stage: Stage;
    cast: Cast;
    park: Park;
    detailLevels: DetailLevels;
    inkMaterial: Material;
    /** What people and the park are built with. */
    studio: Studio & ParkStudio;
    /** Where the player is, seen from the camera, so that whatever is in between turns see-through. */
    seeThrough: SeeThrough;
    /** Builds someone for close up, or for the crowd. */
    buildPerson(recipe: Recipe, close: boolean): Person;
}

export const readDevice = (): Device => ({
    sharpness: Math.min(SHARPEST, devicePixelRatio),
    phone: innerWidth < PHONE,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
});

function newCanvas(width: number, height = width): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

export function makeWorld(viewport: HTMLElement, { device, look }: GameOptions): World {
    const seeThrough: SeeThrough = { value: new Vector4(0, 0, 0, 0) };
    const scratch = newCanvas(SHEET).getContext('2d', { willReadFrequently: true })!;
    const studio = { newCanvas, scratch, ramp: makeCelRamp(), seeThrough };

    // three.js draws materials in the order they were made, so keep the order of these.
    const inkMaterial = makeInkMaterial();
    const park = new Park(studio, device.phone ? TILES.phone : TILES.other);
    const screen = new Screen(viewport);
    const detailLevels = new DetailLevels(screen.renderer);
    const stage = new Stage(viewport, screen.renderer.domElement);
    stage.plaza.add(park.group);
    const cast = new Cast(stage, { inkMaterial, newCanvas, look });

    return { screen, stage, cast, park, detailLevels, inkMaterial, studio, seeThrough, buildPerson: (recipe, close) => buildPersonIn(recipe, studio, close) };
}
