// The Crowd lab's address: a seed and a number of people, which mean the same as at /play, and where it's seen from, as
// ?seed=pier&people=200&from=above.
import { chooseRun, type Run } from '../run.ts';
import type { AddressFormat } from './address.ts';

export type SeenFrom = 'path' | 'above';

export interface CrowdShown {
    run: Run;
    from: SeenFrom;
}

const FIRST_SEED = '1';

export const CROWD_ADDRESS: AddressFormat<CrowdShown> = {
    read(search) {
        const asked = new URLSearchParams({ seed: search.get('seed')?.trim() || FIRST_SEED, people: search.get('people') ?? '' });
        return { run: chooseRun(asked, false), from: search.get('from') === 'above' ? 'above' : 'path' };
    },
    write: ({ run: { name, people }, from }) => ({
        seed: name,
        people: String(people),
        ...(from === 'above' ? { from } : {}),
    }),
};
