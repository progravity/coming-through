// The People lab's address: a cast of every body type, as ?cast=2, someone in the Wardrobe, as ?view=wardrobe&person=4821&hat=cap, or
// someone running, as ?view=running&speed=4.2&from=back&type=petite.
import { SPEED } from '../player/tuning.ts';
import { BODY_TYPES, type BodyTypeName } from '../people/body-types.ts';
import { type AddressFormat, readNumber } from './address.ts';
import { dress, type Picks, PLAYER, ROW_NAMES, type Sex, type Someone } from './someone.ts';

/** Where someone running is seen from. */
export const SIDES_SEEN = ['side', 'back', 'front', 'game'] as const;
export type SideSeen = (typeof SIDES_SEEN)[number];

export interface RunningShown {
    view: 'running';
    /** In meters a second, to a tenth. */
    speed: number;
    from: SideSeen;
    /** null is the player. */
    type: BodyTypeName | null;
}

export type PeopleShown = { view: 'types'; cast: number } | { view: 'wardrobe'; someone: Someone } | RunningShown;

export const TYPES = Object.keys(BODY_TYPES) as BodyTypeName[];
/** The speeds the running view goes up to, and starts at. */
export const RUN_SPEEDS = { most: SPEED.top, otherwise: 4 };

/** Seeds for people and outfits are below this. */
export const SEEDS = 1_000_000;
export const CASTS = { least: 1, most: 9999, otherwise: 1 };

const readSeed = (text: string | null): number | null => (text && /^\d{1,6}$/.test(text) ? Number(text) : null);

/** An outfit is its seed after an f or an m, for whom it was rolled. */
function readOutfit(text: string | null): Someone['outfit'] {
    const seed = readSeed(text?.slice(1) ?? null);
    const sex = text?.[0];
    return seed !== null && (sex === 'f' || sex === 'm') ? { seed, sex: sex satisfies Sex } : null;
}

function readSpeed(text: string | null): number {
    const speed = text && /^\d(\.\d)?$/.test(text) ? Number(text) : Infinity;
    return speed <= RUN_SPEEDS.most ? speed : RUN_SPEEDS.otherwise;
}

const readRunning = (search: URLSearchParams): RunningShown => ({
    view: 'running',
    speed: readSpeed(search.get('speed')),
    from: SIDES_SEEN.find((side) => side === search.get('from')) ?? 'side',
    type: TYPES.find((type) => type === search.get('type')) ?? null,
});

export const PEOPLE_ADDRESS: AddressFormat<PeopleShown> = {
    read(search) {
        if (search.get('view') === 'running') { return readRunning(search); }
        if (search.get('view') !== 'wardrobe') { return { view: 'types', cast: readNumber(search.get('cast'), CASTS) }; }
        const picks: Picks = {};
        for (const name of ROW_NAMES) {
            const value = search.get(name);
            if (value !== null) { picks[name] = value; }
        }
        const { someone } = dress({ seed: readSeed(search.get('person')) ?? PLAYER.seed, outfit: readOutfit(search.get('outfit')), picks });
        return { view: 'wardrobe', someone };
    },
    write(shown) {
        if (shown.view === 'types') { return { cast: String(shown.cast) }; }
        if (shown.view === 'running') {
            const { from, speed, type } = shown;
            return { view: 'running', speed: String(speed), from, ...(type && { type }) };
        }
        const { seed, outfit, picks } = shown.someone;
        const written: Record<string, string> = { view: 'wardrobe' };
        if (seed !== null) { written.person = String(seed); }
        if (outfit) { written.outfit = `${outfit.sex}${outfit.seed}`; }
        return Object.assign(written, picks);
    },
};
