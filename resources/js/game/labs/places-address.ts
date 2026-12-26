// The Places lab's address: an object and the seed of its colors, as ?object=cart-popcorn&colors=4.
import { COLLECTIONS } from '../places/catalog.ts';
import { type AddressFormat, readNumber } from './address.ts';

export interface PlaceShown {
    /** Its key in places/catalog.ts. */
    object: string;
    colors: number;
}

const FIRST = 'cart-ice-cream';
export const COLORS = { least: 0, most: 999_999, otherwise: 3 };

const isListed = (name: string): boolean => COLLECTIONS.some(({ objects }) => Object.hasOwn(objects, name));

export const PLACES_ADDRESS: AddressFormat<PlaceShown> = {
    read(search) {
        const object = search.get('object') ?? FIRST;
        return { object: isListed(object) ? object : FIRST, colors: readNumber(search.get('colors'), COLORS) };
    },
    write: ({ object, colors }) => ({ object, colors: String(colors) }),
};
