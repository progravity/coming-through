// The park for the tests, and the fingerprints recorded from it.
import { readFileSync } from 'node:fs';
import { COLLECTIONS } from '../../../resources/js/game/places/catalog.ts';
import { makeMovingCopies } from '../../../resources/js/game/places/moving-copies.ts';
import { Park } from '../../../resources/js/game/places/park/park.ts';
import { ShapeKit } from '../../../resources/js/game/places/shape-kit.ts';
import { makeShowcase } from '../../../resources/js/game/places/showcase.ts';
import { makeSeeThrough } from '../../../resources/js/game/shared/see-through.ts';
import { TILES } from '../../../resources/js/game/places/tiles/tiles.ts';
import { makeCelRamp } from '../../../resources/js/game/shared/cel-ramp.ts';
import { recordingCanvas } from '../people/recording-canvas.ts';
import { parkCode } from './park-code.ts';
import type { ParkCode } from './record.ts';

interface Recorded {
    objects: Record<string, Record<string, string>>;
    tiles: Record<string, string>;
    park: Record<string, string | Record<string, string>>;
}

// Node's sin and others differ in the last bit between processors.
const file = new URL(`./fingerprints.${process.arch}.json`, import.meta.url);
export const expected = JSON.parse(readFileSync(file, 'utf8')) as Recorded;

/** Stands in for a canvas. The tiles come out blank, which these tests don't look at. */
function blankCanvas(): HTMLCanvasElement {
    const { context } = recordingCanvas();
    const getContext = () => new Proxy(context, {
        get: (target, name) => (name === 'getImageData'
            ? (_x: number, _y: number, width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) })
            : Reflect.get(target, name)),
        set: (target, name, value) => Reflect.set(target, name, value),
    });
    return { getContext } as unknown as HTMLCanvasElement;
}

export const makePark = (): Park => new Park({ newCanvas: blankCanvas, ramp: makeCelRamp(), seeThrough: makeSeeThrough() }, 8);

export const makeParkCode = (): ParkCode => parkCode({ park: makePark(), COLLECTIONS, TILES, ShapeKit, makeMovingCopies, makeShowcase });
