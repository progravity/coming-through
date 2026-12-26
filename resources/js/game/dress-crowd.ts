// Who is in the crowd, and who the player is.
import type { Streams } from './core/rng.ts';
import { type Recipe, rollPerson } from './people/recipe.ts';
import type { ActorBody } from './stage/actor.ts';
import type { Engine } from './engine.ts';

/** How many different people a crowd is made up of. */
const CROWD_BODIES = 36;
/** How much of the wait is for the people. The rest is for the park. */
const PEOPLE_SHARE = 0.6;

/** The player is always the same person. */
const PLAYER = { seed: 23, type: 'average' } as const;

export const rollPlayer = (): Recipe => rollPerson(PLAYER.seed, { type: PLAYER.type });

export interface Preparing {
    /** Told how much is done so far, from 0 to 1. */
    tell(share: number): void;
    /** Whether to go on. */
    wanted?(): boolean;
    /** Told what's being built in the park, and an empty message at the end. */
    said?(message: string): void;
}

/**
 * Builds the park, if it isn't there yet, and at the same time the people a crowd is made up of, into `bodies`, going on from
 * however many are there. It stops, and says false, as soon as they're no longer `wanted`.
 */
export async function prepareRun(
    { assemble, park, workshop }: Engine, { recipe }: Streams, bodies: ActorBody[], { tell, wanted = () => true, said = () => {} }: Preparing,
): Promise<boolean> {
    let dressed = bodies.length;
    let built = 0;
    const report = () => {
        if (wanted()) { tell(built * (1 - PEOPLE_SHARE) + dressed / CROWD_BODIES * PEOPLE_SHARE); }
    };
    report();
    const orders = Array.from({ length: CROWD_BODIES }, (_, i) => rollPerson(recipe.fork(`person:${i}`).seed)).slice(dressed).map((who) => {
        const parts = workshop.make({ recipe: who, close: false, simpler: true, wanted }).then((made) => {
            dressed++;
            report();
            return made;
        });
        return { who, parts };
    });
    // three.js draws materials in the order they were made: the park's first, then each person's in turn, whoever was finished first
    await Promise.all([
        park.build(said, { progress: (share) => { built = share; report(); } }),
        ...orders.map(({ parts }) => parts),
    ]);
    for (const { who, parts } of orders) {
        const made = await parts;
        if (!made || !wanted()) { return false; }
        bodies.push(assemble(who, made));
    }
    return true;
}
