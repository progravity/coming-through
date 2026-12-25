// What a building is, and the two sizes they come in. The front is at z = 0, and the building runs back from it.
import type { ParkObject } from '../park-object.ts';

interface Front extends ParkObject {
    /** Where the middle of its door is, from the middle of the front. The way to it is kept clear. */
    door: number;
}

export interface Shop extends Front {
    kind: 'shop';
    /** How much further out than usual benches and signs stand in front of it, clear of window boxes and the like. */
    clearance: number;
}

/** Stands further back than a shop, behind a patio. */
export interface Restaurant extends Front {
    kind: 'restaurant';
    /** The color of the parasols, stools and drinks outside. */
    tables: string;
}

export type Building = Shop | Restaurant;

export const SHOP = { width: 7, depth: 6, height: 3.2 } as const;
export const RESTAURANT = { width: 8.5, depth: 8, height: 4.2 } as const;

/** Room for window boxes and shrubs. */
export const USUAL_CLEARANCE = 0.42;
