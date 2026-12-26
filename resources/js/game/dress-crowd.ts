// Who is in the crowd, and who the player is.
import type { Streams } from './core/rng.ts';
import { type Recipe, rollPerson } from './people/recipe.ts';
import type { ActorBody } from './stage/actor.ts';
import type { World } from './world.ts';

/** How many different people a crowd is made up of. */
const CROWD_BODIES = 36;
/** The page gets a moment after this many. */
const PAUSE_EVERY = 2;

/** The player is always the same person. */
const PLAYER = { seed: 23, type: 'average' } as const;

export const rollPlayer = (): Recipe => rollPerson(PLAYER.seed, { type: PLAYER.type });

const pause = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

/**
 * Builds the people a crowd is made up of into `bodies`, going on from however many are there. `tell` is given messages for the
 * page. It stops, and says false, as soon as they're no longer `wanted`.
 */
export async function dressCrowd(
    { buildPerson, detailLevels }: World, { recipe }: Streams, bodies: ActorBody[], tell: (message: string) => void, wanted = () => true,
): Promise<boolean> {
    for (let i = bodies.length; i < CROWD_BODIES; i++) {
        tell(`Dressing ${i + 1} of ${CROWD_BODIES} people`);
        if (i % PAUSE_EVERY === 0) { await pause(); }
        if (!wanted()) { return false; }
        bodies.push(detailLevels.addTo(buildPerson(rollPerson(recipe.fork(`person:${i}`).seed), false)));
    }
    return true;
}
