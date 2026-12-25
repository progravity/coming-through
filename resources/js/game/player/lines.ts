// What people say. They are short, and friendly to all ages.
import type { Strength } from './tuning.ts';

/** What someone says when they're bumped. */
export const BUMPED: Record<Strength | 'distracted', readonly string[]> = {
    brush: ['Oh!', 'Excuse me', 'Whoops'],
    bump: ['Hey!', 'Watch it!', 'Oof!', 'Careful!'],
    hard: ['Hey!!', 'Slow down!', 'Seriously?!', 'What the…'],
    distracted: ['Huh?', 'Oh, sorry!', 'My bad'],
};

/** What someone says when the player walks through their conversation. */
export const CUT = ['Um…', 'Excuse you'];

/** What the player says. */
export const SORRY = ['Sorry!', 'Oops, sorry!', 'Pardon me'];
