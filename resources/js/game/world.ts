// What the game and the labs both need before anything can be shown: the stage and the park, people's materials, and what builds
// them. Nothing is built yet.
import { type Material, Vector4 } from 'three';
import type { Device, GameOptions } from './options.ts';
import { makeInkMaterial } from './people/material.ts';
import { assemble, type Light } from './people/person.ts';
import type { LooseTriangles, PersonParts, Pictures } from './people/person-parts.ts';
import type { Recipe } from './people/recipe.ts';
import { Photographer } from './people/pictures.ts';
import { type Order, workersFor, Workshop } from './people/workshop.ts';
import { Park, type ParkStudio } from './places/park/park.ts';
import { makeCelRamp } from './shared/cel-ramp.ts';
import type { SeeThrough } from './shared/see-through.ts';
import type { ActorBody } from './stage/actor.ts';
import { Cast } from './stage/cast.ts';
import { Screen } from './stage/screen.ts';
import { Stage } from './stage/stage.ts';
import { startPersonWorker } from './start-worker.ts';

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
    /** Where people are built. */
    workshop: Workshop;
    /** Takes pictures of someone that show which of their triangles can be seen. */
    takePictures(loose: LooseTriangles): Promise<Pictures>;
    inkMaterial: Material;
    /** What people and the park are built with. */
    studio: Light & ParkStudio;
    /** Where the player is, seen from the camera, so that whatever is in between turns see-through. */
    seeThrough: SeeThrough;
    /** Puts someone together from what the workshop made. */
    assemble(recipe: Recipe, parts: PersonParts): ActorBody;
    /** Builds someone in the background. null if they were no longer wanted by the time they were finished. */
    buildPerson(order: Order): Promise<ActorBody | null>;
    /** Builds someone at once, while the page waits. */
    buildPersonNow(recipe: Recipe, close: boolean): ActorBody;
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
    const studio = { newCanvas, ramp: makeCelRamp(), seeThrough };

    // three.js draws materials in the order they were made, so keep the order of these.
    const inkMaterial = makeInkMaterial();
    const park = new Park(studio, device.phone ? TILES.phone : TILES.other);
    const screen = new Screen(viewport);
    const photographer = new Photographer(screen.renderer);
    const { hardwareConcurrency: cores, deviceMemory: memory } = navigator as Navigator & { deviceMemory?: number };
    const takePictures = (loose: LooseTriangles) => photographer.take(loose);
    const workshop = new Workshop({ startWorker: startPersonWorker, workers: workersFor({ cores, memory, phone: device.phone }), newCanvas, takePictures });
    const stage = new Stage(viewport, screen.renderer.domElement);
    stage.plaza.add(park.group);
    const cast = new Cast(stage, { inkMaterial, newCanvas, look });

    const putTogether = (recipe: Recipe, parts: PersonParts) => assemble(recipe, parts, studio);
    return {
        screen,
        stage,
        cast,
        park,
        workshop,
        takePictures,
        inkMaterial,
        studio,
        seeThrough,
        assemble: putTogether,
        async buildPerson(order) {
            const parts = await workshop.make(order);
            return parts && (order.wanted?.() ?? true) ? putTogether(order.recipe, parts) : null;
        },
        buildPersonNow: (recipe, close) => putTogether(recipe, workshop.makeHere(recipe, close)),
    };
}
