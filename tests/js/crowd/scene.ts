// The whole game in Node, for the runs and the tests of its rules: everything but the page, the graphics chip and paint.
import { type CanvasTexture, MeshToonMaterial, Texture, Vector4 } from 'three';
import { makeInkMaterial } from '../../../resources/js/game/people/material.ts';
import { doing } from '../../../resources/js/game/people/movement/activities.ts';
import { type Recipe, rollPerson } from '../../../resources/js/game/people/recipe.ts';
import { buildShape } from '../../../resources/js/game/people/shape.ts';
import { GameOptions } from '../../../resources/js/game/options.ts';
import { Park } from '../../../resources/js/game/places/park/park.ts';
import { Promenade } from '../../../resources/js/game/promenade.ts';
import { makeCelRamp } from '../../../resources/js/game/shared/cel-ramp.ts';
import type { ActorBody } from '../../../resources/js/game/stage/actor.ts';
import { Cast } from '../../../resources/js/game/stage/cast.ts';
import { Stage } from '../../../resources/js/game/stage/stage.ts';
import { recordingCanvas } from '../people/recording-canvas.ts';
import type { CrowdParts } from './code.ts';

/** What main.js starts with: this many bodies in the crowd, dressed from its first seed, and its first player. */
const BODIES = 36;
const SEED = 1;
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
export function unpainted(recipe: Recipe): ActorBody {
    const { body, geometry, armNeed } = buildShape(recipe, false);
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

/** The game as main.js puts it together, in a window of 1280 by 800. */
export async function makeScene(): Promise<CrowdParts> {
    let dice = (): number => { throw new Error('Give it random numbers first, with useRandom.'); };
    const random = () => dice();
    const seeThrough = { value: new Vector4() };
    const viewport = { clientWidth: 1280, clientHeight: 800 };
    const park = new Park({ newCanvas: blankCanvas, ramp: makeCelRamp(), seeThrough }, 8);
    const stage = new Stage(viewport, null);
    stage.camera.aspect = viewport.clientWidth / viewport.clientHeight;
    const { look } = new GameOptions({ sharpness: 1, phone: false, reducedMotion: false }, null);
    const cast = new Cast(stage, { inkMaterial: makeInkMaterial(), newCanvas: blankCanvas, random, look });
    const promenade = new Promenade({ stage, cast, park, seeThrough, random });
    await park.build(() => {});
    stage.watchCrowd();
    const bodies = Array.from({ length: BODIES }, (_, i) => unpainted(rollPerson(SEED * 1000 + i)));
    const state = { count: 100 };
    return {
        promenade,
        cast,
        stage,
        park,
        state,
        fill: () => promenade.fill(bodies, state.count, SEED + 9),
        join() {
            promenade.quit();
            promenade.join(unpainted(rollPerson(PLAYER_SEED, { type: 'average' })), PLAYER_SEED + 1);
        },
        quit() {
            if (!promenade.player) { return; }
            promenade.quit();
            stage.watchCrowd();
        },
        step: (dt) => promenade.step(dt),
        follow: (dt) => promenade.follow(dt),
        useRandom(other) { dice = other; },
        doing,
    };
}
