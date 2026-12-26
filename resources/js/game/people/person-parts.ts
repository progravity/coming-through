// The steps of building one person. Nothing here needs the page or the graphics chip, so background workers can take them:
// person-worker.ts does them there, and workshop.ts on the page if there are no workers.
import type { Vec3 } from '../shared/vectors.ts';
import { SHEET } from './atlas.ts';
import { paintPerson } from './paint-person.ts';
import type { PersonShape } from './person-mesh.ts';
import type { Recipe } from './recipe.ts';
import type { Indices } from './simplify.ts';

/** Everything about a person that takes time to work out. person.ts makes it into something to draw. */
export interface PersonParts {
    shape: PersonShape;
    armNeed: number;
    /** The triangles of the simpler versions, for someone in the crowd. */
    simpler: Indices[] | null;
    /** The painted texture. As a bitmap it's already upside down, the way the graphics chip wants it. */
    paint: ImageBitmap | HTMLCanvasElement;
}

/** How many triangles each of the simpler versions has. */
export const LEVEL_TRIANGLES = [6500, 2300, 850];

/** The size of a texture for close up, and in the crowd. */
const CLOSE_TEXTURE = 1024;
const CROWD_TEXTURE = 512;

/** Every triangle with three vertices of its own, for pictures.ts to number, and two opposite corners of the box they're in. */
export interface LooseTriangles {
    positions: Float32Array<ArrayBuffer>;
    low: Vec3;
    high: Vec3;
}

export function loosen({ positions: from, indices }: PersonShape): LooseTriangles {
    const positions = new Float32Array(indices.length * 3);
    const low: Vec3 = [Infinity, Infinity, Infinity];
    const high: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < indices.length; i++) {
        for (let k = 0; k < 3; k++) {
            const value = from[indices[i] * 3 + k];
            positions[i * 3 + k] = value;
            if (value < low[k]) { low[k] = value; }
            if (value > high[k]) { high[k] = value; }
        }
    }
    return { positions, low, high };
}

/** Every pixel is the number of the triangle that shows there, from 1, with a full byte above it. 0 where there's nobody. */
export type Pictures = Uint32Array<ArrayBuffer>;

const NUMBER = 0xFFFFFF;

/** Marks each triangle that shows up in any of someone's pictures. */
export function markSeen(pictures: Pictures, { indices }: PersonShape): Uint8Array {
    const seen = new Uint8Array(indices.length / 3);
    let last = 0;
    for (let i = 0; i < pictures.length; i++) {
        const pixel = pictures[i];
        // most pixels are the same as the one before
        if (pixel !== last) {
            last = pixel;
            if (pixel) { seen[(pixel & NUMBER) - 1] = 1; }
        }
    }
    return seen;
}

/** Paints people's textures, one after another over the same large sheet, which each one is then copied from. */
export class Painter<C extends HTMLCanvasElement | OffscreenCanvas> {
    private readonly newCanvas: (size: number) => C;
    private sheet: CanvasRenderingContext2D | null = null;

    constructor(newCanvas: (size: number) => C) {
        this.newCanvas = newCanvas;
    }

    paint(recipe: Recipe, close: boolean): C {
        this.sheet ??= contextOf(this.newCanvas(SHEET), { willReadFrequently: true });
        paintPerson(this.sheet, recipe);
        const size = close ? CLOSE_TEXTURE : CROWD_TEXTURE;
        const canvas = this.newCanvas(size);
        contextOf(canvas).drawImage(this.sheet.canvas, 0, 0, size, size);
        return canvas;
    }
}

/** A worker's canvas paints just as the page's does, so nothing else has to know which it is. */
const contextOf = (canvas: HTMLCanvasElement | OffscreenCanvas, options?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D => (
    canvas.getContext('2d', options) as CanvasRenderingContext2D
);
