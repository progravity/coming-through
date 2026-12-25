// What stands where in the park. set-out.ts puts it there. Everything is given by how many meters `along` the path it is, from
// 0 to 120, where the park repeats, and `out` from the middle of the path.
import type { BuildingName, CartName, EdgeFixtureName, PlantName, RideName } from '../catalog.ts';
import type { Side } from './stretch.ts';

const RIGHT: Side = 1;
const LEFT: Side = -1;

/** The path is paved this far out, and the player may walk almost as far. */
export const PATH_EDGE = 6;
export const WALKABLE = 5.84;

/** Buildings, by the middle of their fronts. */
export const LOTS: { side: Side; along: number; building: BuildingName }[] = [
    { side: RIGHT, along: 7, building: 'candy' },
    { side: RIGHT, along: 19, building: 'burger' },
    { side: RIGHT, along: 44, building: 'toy' },
    { side: RIGHT, along: 56, building: 'noodles' },
    { side: RIGHT, along: 82, building: 'clothing' },
    { side: RIGHT, along: 94, building: 'salad' },
    { side: LEFT, along: 19, building: 'pizza' },
    { side: LEFT, along: 31, building: 'souvenir' },
    { side: LEFT, along: 57, building: 'drinks' },
    { side: LEFT, along: 69, building: 'taco' },
];

/** How far out the fronts of buildings are. Restaurants leave room for a patio. */
export const FRONTS = { shop: 6.25, restaurant: 8.7 };

/** Outside each restaurant: a table on each side of the door, and a railing at each end. */
export const PATIO = {
    tablesOut: 7.08,
    /** From the middle of the front to each table. */
    tablesApart: 2.5,
    tableRadius: 0.8,
    railingsOut: 7.4,
    railingLength: 2.56,
    /** How far out the player may walk there. */
    walkable: 7.9,
};

export const CARTS_OUT = 4.55;
export const CART_SPOTS: { side: Side; along: number; cart: CartName }[] = [
    { side: RIGHT, along: 31.5, cart: 'cotton-candy' },
    { side: RIGHT, along: 70, cart: 'hot-dog' },
    { side: RIGHT, along: 108, cart: 'balloons' },
    { side: LEFT, along: 6, cart: 'popcorn' },
    { side: LEFT, along: 44, cart: 'ice-cream' },
    { side: LEFT, along: 84, cart: 'drinks' },
    { side: LEFT, along: 100, cart: 'pinwheel' },
];

/** Railings fill the edge wherever there is no building, in pieces about this long. */
export const RAILINGS = { out: 6.12, longest: 4.2 };

// Lamps, benches and the rest go as near to these places as there is room for. See edge.ts.

export const LAMPS = { count: 10, apart: 12, first: { [RIGHT]: 1, [LEFT]: 7 } };

/** Every other bench has a trash can beside it. */
export const BENCHES = { count: 9, apart: 13.3, first: { [RIGHT]: 13, [LEFT]: 1 }, binAlong: 1.5 };

export const EDGE_SPOTS: { side: Side; along: number; fixture: EdgeFixtureName }[] = [
    { side: RIGHT, along: 34.6, fixture: 'map' },
    { side: LEFT, along: 40.2, fixture: 'sign' },
    { side: RIGHT, along: 66.4, fixture: 'sign' },
    { side: LEFT, along: 80.2, fixture: 'map' },
    { side: RIGHT, along: 104.6, fixture: 'fountain' },
    { side: LEFT, along: 48.6, fixture: 'fountain' },
    { side: LEFT, along: 111, fixture: 'sign' },
];

/** These go last, so benches get the better places. */
export const PLANTER_SPOTS: { side: Side; along: number }[] = [
    { side: RIGHT, along: 73.6 },
    { side: LEFT, along: 88 },
    { side: LEFT, along: 9.6 },
    { side: RIGHT, along: 28.2 },
    { side: RIGHT, along: 111.6 },
    { side: LEFT, along: 53 },
];

/** Trees, bushes and flower beds are scattered behind the railings, thinning out with distance. */
export const PLANTING = {
    most: 96,
    /** How many places to try. Many have something in them already. */
    tries: 520,
    nearest: 7.4,
    /** From the nearest to the farthest. */
    depth: 27,
    /** Listed more than once to come up more often. Tall trees stay further back than `tallFrom`. */
    near: ['bush', 'bed', 'blossom', 'oak', 'bush'] as PlantName[],
    far: ['oak', 'oak', 'pine', 'blossom', 'pine', 'bush'] as PlantName[],
    tallFrom: 10,
    /** Reduced scenery leaves out what's further away than this. */
    optionalFrom: 18,
};

export interface RideSpot {
    side: Side;
    along: number;
    out: number;
    ride: RideName;
    /** Which way it's turned, in radians. */
    turn?: number;
    /** How high off the ground. */
    up?: number;
}

/** Rides that repeat with the path. */
export const NEAR_RIDES: RideSpot[] = [
    { side: LEFT, along: 97, out: 15.5, ride: 'carousel' },
    { side: RIGHT, along: 32, out: 17, ride: 'swings' },
    { side: RIGHT, along: 109, out: 21, ride: 'tent' },
];

/** Rides on the skyline, which repeat every 360 meters. */
export const FAR_RIDES: RideSpot[] = [
    { side: LEFT, along: 38, out: 46, ride: 'ferris', turn: 0.5 },
    { side: RIGHT, along: 118, out: 50, ride: 'coaster', turn: -Math.PI / 2 },
    { side: LEFT, along: 158, out: 34, ride: 'drop' },
    { side: LEFT, along: 232, out: 52, ride: 'coaster', turn: Math.PI / 2 },
    { side: RIGHT, along: 292, out: 48, ride: 'ferris', turn: -0.5 },
    { side: RIGHT, along: 205, out: 38, ride: 'drop' },
    { side: RIGHT, along: 70, out: 30, ride: 'balloon', up: 17 },
    { side: LEFT, along: 255, out: 36, ride: 'balloon', up: 22 },
];
