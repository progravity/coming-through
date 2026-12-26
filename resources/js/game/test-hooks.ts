// The way in for scripted checks, as window.D. Only loaded with ?test=1 in the address, so players never download it. When
// everything is ready, window.done is 1.
import * as exactMath from './core/dmath.ts';
import { Hasher } from './core/hash.ts';
import { makeStreams } from './core/rng.ts';
import type { GameOptions } from './options.ts';
import { doing, pickPause, rollHabit } from './people/movement/activities.ts';
import type { Foot } from './people/movement/motion.ts';
import { posePerson } from './people/movement/pose.ts';
import { catchUp, runUp } from './people/movement/run-up.ts';
import { type Recipe, rollOutfit, rollPerson } from './people/recipe.ts';
import { Workshop } from './people/workshop.ts';
import { COLLECTIONS } from './places/catalog.ts';
import { makeMovingCopies } from './places/moving-copies.ts';
import { Park } from './places/park/park.ts';
import { ShapeKit } from './places/shape-kit.ts';
import { makeShowcase } from './places/showcase.ts';
import { TILES } from './places/tiles/tiles.ts';
import type { Promenade } from './promenade.ts';
import type { Run } from './run.ts';
import { type Random, rng } from './shared/seeded-random.ts';
import { type Actor, type ActorBody, makeActor } from './stage/actor.ts';
import type { Engine } from './engine.ts';

declare global {
    interface Window {
        D?: object;
        done?: number;
    }
}

export interface GameHooks {
    promenade: Promenade;
    options: GameOptions;
    run: Run;
    /** The people the crowd is made up of. */
    pool: ActorBody[];
    join(): void;
    hold(on: boolean): void;
    fit(): void;
    step(seconds: number): void;
    draw(): void;
}

/** Where a foot is and is going. tests/js/people/moves.ts gives the recordings in Node the same numbers in the same order. */
const footNow = ({ planted, plant, yaw, base, pitch, toe, air, airHeight, airYaw, aim }: Foot): number[] => [
    planted ? 1 : 0, plant.x, plant.z, yaw, base, pitch, toe,
    ...(planted ? [0, 0, 0, 0, 0, 0] : [air.x, airHeight, air.z, airYaw, aim.x, aim.z]),
];

/** Pixels across each tile of the park that the scripts build for themselves. */
const TILE_SIZE = 512;

/** The code itself, for the scripts that take fingerprints. */
function code({ assemble, buildPersonNow, photographer, inkMaterial, screen, studio, workshop }: Engine) {
    const makeTestActor = (body: ActorBody, own: Random) => makeActor(body, inkMaterial, own, own);
    return {
        renderer: screen.renderer,
        exact: { ...exactMath, makeStreams, Hasher },
        rng,
        rollPerson,
        rollOutfit,
        assemble,
        workshop,
        /** Builds people as they're built where there are no workers. */
        workshopHere: new Workshop({ startWorker() { throw new Error('No workers.'); }, workers: 1, newCanvas: studio.newCanvas, photographer }),
        doing,
        makeActor: makeTestActor,
        moves: {
            make: (recipe: Recipe, own: Random) => makeTestActor(buildPersonNow(recipe, false), own),
            pose: posePerson,
            runUp,
            catchUp,
            habit: rollHabit,
            doing,
            pickPause,
            lastSeen: ({ motion }: Actor) => (motion ? { x: motion.seenX, z: motion.seenZ } : null),
            feet({ motion }: Actor) {
                const { x, z, facing, feet } = motion!;
                return [x, z, facing, ...footNow(feet.L), ...footNow(feet.R)];
            },
        },
        // a park of its own, as the page's is already built
        places: { park: new Park(studio, TILE_SIZE), COLLECTIONS, TILES, ShapeKit, makeMovingCopies, makeShowcase },
    };
}

/** `own` is what only this page has. */
export function expose(engine: Engine, own: object): void {
    const { cast, park, stage } = engine;
    window.D = { cast, park, stage, ...code(engine), ...own };
    window.done = 1;
}

export function exposeGame(engine: Engine, { fit, join, ...own }: GameHooks): void {
    const { promenade } = own;
    const quit = () => {
        if (!promenade.player) { return; }
        promenade.quit();
        fit();
    };
    expose(engine, {
        ...own,
        quit,
        join() {
            quit();
            join();
        },
    });
}
