// Which run the game shows. The address can ask for one, as /play?seed=pier, and otherwise every visit gets a new one. The same
// seed and the same number of people give the same run on every device.
import { parseSeed, randomSeed } from './core/rng.ts';

/** How many people are on the path: fewer to begin with on a small screen, which is likely a phone. */
const PEOPLE = { usual: 100, small: 60, most: 300 };

export interface Run {
    seed: number;
    /** The seed as it was asked for, which may be a word. */
    name: string;
    people: number;
}

function readPeople(search: URLSearchParams): number | null {
    const text = search.get('people') ?? '';
    if (!/^\d{1,3}$/.test(text)) { return null; }
    const people = Number(text);
    return people >= 1 && people <= PEOPLE.most ? people : null;
}

/** A run that's asked for never goes by the screen, or a link to it would mean something else on a phone. */
export function chooseRun(search: URLSearchParams, smallScreen: boolean): Run {
    const people = readPeople(search);
    const name = search.get('seed')?.trim();
    if (name) { return { seed: parseSeed(name), name, people: people ?? PEOPLE.usual }; }
    const seed = randomSeed();
    return { seed, name: String(seed), people: people ?? usualPeople(smallScreen) };
}

export const usualPeople = (smallScreen: boolean): number => (smallScreen ? PEOPLE.small : PEOPLE.usual);

/** What to call a run in the menu. */
export const describeRun = ({ name, people }: Run): string => (people === PEOPLE.usual ? `Seed ${name}` : `Seed ${name}, ${people} people`);

/** The address that repeats a run. */
export function linkToRun({ name, people }: Run, page: string): string {
    const link = new URL(page);
    link.search = '';
    link.hash = '';
    link.searchParams.set('seed', name);
    if (people !== PEOPLE.usual) { link.searchParams.set('people', String(people)); }
    return link.href;
}
