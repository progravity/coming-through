// The texture atlas: one square sheet per person, with an area for each thing painted on them.
import type { Rect } from '../shared/canvas.ts';
import { clamp } from '../shared/math.ts';

/** A place on the finished sheet, 0 to 1 across and, as three.js has it, 0 to 1 up. */
export type UV = readonly [number, number];

export const SHEET = 1024;

export const AREAS = {
    head: [0, 0, 512, 512],
    top: [512, 0, 512, 288],
    topArm: [512, 288, 256, 160],
    outArm: [768, 288, 256, 160],
    out: [512, 448, 512, 288],
    hips: [0, 512, 512, 144],
    leg: [0, 656, 512, 240],
    blink: [0, 896, 342, 84],
    shoe: [512, 736, 256, 144],
    hair: [768, 736, 192, 144],
    hat: [768, 880, 256, 144],
    bag: [512, 880, 256, 144],
    swatches: [352, 896, 160, 128],
} as const satisfies Record<string, Rect>;

export type AreaName = keyof typeof AREAS;

/** A place inside an area: u runs left to right and v top to bottom, both 0 to 1. Keeps clear of the neighboring areas. */
export function inArea(name: AreaName, u: number, v: number): UV {
    const [x, y, width, height] = AREAS[name];
    return [(x + 1.5 + clamp(u) * (width - 3)) / SHEET, 1 - (y + 1.5 + clamp(v) * (height - 3)) / SHEET];
}

/** Plain colors, each a small square on the sheet, for whatever needs no painting. */
export const SWATCHES = [
    'skin', 'skinDark', 'hair', 'hairDark', 'sole',
    'white', 'metal', 'dark', 'accent', 'lens',
    'topTrim', 'outTrim', 'botTrim', 'shoe', 'hatTrim',
    'bagTrim',
] as const;

export type Swatch = (typeof SWATCHES)[number];

const SWATCH_SIZE = 32;
const SWATCHES_PER_ROW = 5;

/** The square on the sheet that holds a plain color. */
export function swatchRect(name: Swatch): Rect {
    const i = SWATCHES.indexOf(name);
    const [x, y] = AREAS.swatches;
    return [x + (i % SWATCHES_PER_ROW) * SWATCH_SIZE, y + Math.floor(i / SWATCHES_PER_ROW) * SWATCH_SIZE, SWATCH_SIZE, SWATCH_SIZE];
}

/** The middle of a plain color's square. */
export function swatch(name: Swatch): UV {
    const [x, y, width, height] = swatchRect(name);
    return [(x + width / 2) / SHEET, 1 - (y + height / 2) / SHEET];
}

// The face is painted straight from the front: 18 cm across and 24.5 cm up, starting half a centimeter below the chin.
const FACE_WIDTH = 0.18;
const FACE_HEIGHT = 0.245;
const BELOW_CHIN = 0.005;
const [, , headWidth, headHeight] = AREAS.head;

/** Pixels per meter on the painted face. */
export const FACE_PIXELS_X = 2844;
export const FACE_PIXELS_Y = 2090;

/** The pixel on the sheet for a place on the face, in meters to the side of its middle and above the chin. */
export const faceX = (x: number): number => (0.5 + x / FACE_WIDTH) * headWidth;
export const faceY = (y: number): number => (1 - (y + BELOW_CHIN) / FACE_HEIGHT) * headHeight;

/** The painted eyes, which a blink covers with the closed pair in the `blink` area. In meters on the face. */
export const EYES = { left: -0.06, top: 0.135, bottom: 0.095 };
