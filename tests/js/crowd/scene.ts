// The whole game in Node, for the runs and the tests of its rules: everything but the page, the graphics chip and paint.
import { type CanvasTexture, MeshToonMaterial, Texture } from 'three';
import * as exactMath from '../../../resources/js/game/core/dmath.ts';
import { Hasher } from '../../../resources/js/game/core/hash.ts';
import { makeStreams } from '../../../resources/js/game/core/rng.ts';
import { makeInkMaterial } from '../../../resources/js/game/people/material.ts';
import { doing } from '../../../resources/js/game/people/movement/activities.ts';
import { geometryOf } from '../../../resources/js/game/people/person-geometry.ts';
import { type Recipe, rollPerson } from '../../../resources/js/game/people/recipe.ts';
import { buildShape } from '../../../resources/js/game/people/shape.ts';
import { GameOptions } from '../../../resources/js/game/options.ts';
import { Park } from '../../../resources/js/game/places/park/park.ts';
import { Promenade } from '../../../resources/js/game/promenade.ts';
import { makeCelRamp } from '../../../resources/js/game/shared/cel-ramp.ts';
import { makeSeeThrough } from '../../../resources/js/game/shared/see-through.ts';
import { rng } from '../../../resources/js/game/shared/seeded-random.ts';
import type { ActorBody } from '../../../resources/js/game/stage/actor.ts';
import { Cast } from '../../../resources/js/game/stage/cast.ts';
import { Stage } from '../../../resources/js/game/stage/stage.ts';
import { recordingCanvas } from '../people/recording-canvas.ts';
import type { CrowdParts } from './code.ts';

/** What dress-crowd.ts makes: this many bodies in the crowd, and its player. */
const BODIES = 36;
const PLAYER_SEED = 23;

/** Stands in for a canvas. Whatever is painted on it comes out blank, which nothing here looks at. */
function blankCanvas(): HTMLCanvasElement {
    const { context } = recordingCanvas();
    const answers: Record<string, unknown> = {
        getImageData: (_x: number, _y: number, width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
        measureText: (text: string) => ({ width: text.length * 27 }),
        createRadialGradient: () => ({ addColorStop() {} }),
    };
    const getContext = () => new Proxy(context, {
        get: (target, name) => answers[String(name)] ?? Reflect.get(target, name),
        set: (target, name, value) => Reflect.set(target, name, value),
    });
    return { getContext } as unknown as HTMLCanvasElement;
}

/** Someone unpainted, and the same at every detail level: working those out needs a graphics chip, and only changes how they look. */
function unpainted(recipe: Recipe): ActorBody {
    const { body, shape, armNeed } = buildShape(recipe, false);
    const geometry = geometryOf(shape);
    const mat = new MeshToonMaterial();
    mat.userData.blink = { value: 0 };
    return {
        o: recipe,
        geo: geometry,
        mat,
        tex: new Texture() as CanvasTexture,
        bp: body.joints,
        B: body,
        armNeed,
        lods: [geometry, geometry, geometry, geometry],
        shades: [geometry, geometry, geometry],
    };
}

/** The 36 people a seed's crowd is made up of. */
export const dress = (seed: number): ActorBody[] => {
    const { recipe } = makeStreams(seed);
    return Array.from({ length: BODIES }, (_, i) => unpainted(rollPerson(recipe.fork(`person:${i}`).seed)));
};

export interface Scene extends CrowdParts {
    cast: Cast;
    stage: Stage;
}

/** The game as main.ts puts it together, in a window of 1280 by 800 or another size. Everyone is dressed from one seed. */
export async function makeScene({ seed = 1, width = 1280, height = 800 } = {}): Promise<Scene> {
    const seeThrough = makeSeeThrough();
    const viewport = { clientWidth: width, clientHeight: height };
    const park = new Park({ newCanvas: blankCanvas, ramp: makeCelRamp(), seeThrough }, 8);
    const stage = new Stage(viewport, null);
    stage.camera.aspect = width / height;
    const { look } = new GameOptions({ sharpness: 1, phone: false, reducedMotion: false }, null);
    const cast = new Cast(stage, { inkMaterial: makeInkMaterial(), newCanvas: blankCanvas, look });
    const promenade = new Promenade({ stage, cast, park, seeThrough });
    await park.build(() => {});
    stage.watchCrowd();
    return {
        promenade,
        cast,
        stage,
        park,
        pool: dress(seed),
        join() {
            promenade.quit();
            promenade.join(unpainted(rollPerson(PLAYER_SEED, { type: 'average' })), rng(PLAYER_SEED + 1));
        },
        quit() {
            if (!promenade.player) { return; }
            promenade.quit();
            stage.watchCrowd();
        },
        doing,
        exact: { ...exactMath, makeStreams, Hasher },
    };
}
