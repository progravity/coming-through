// Everything there is in the park. To add something, write its file and list it here; the Places lab then shows it. To put it in
// the park, add it to layout.ts.
import type { Building } from './buildings/building.ts';
import { burger } from './buildings/burger.ts';
import { candy } from './buildings/candy.ts';
import { clothing } from './buildings/clothing.ts';
import { drinks } from './buildings/drinks.ts';
import { noodles } from './buildings/noodles.ts';
import { pizza } from './buildings/pizza.ts';
import { salad } from './buildings/salad.ts';
import { souvenir } from './buildings/souvenir.ts';
import { taco } from './buildings/taco.ts';
import { toy } from './buildings/toy.ts';
import { balloonCart } from './carts/balloons.ts';
import type { Cart } from './carts/cart.ts';
import { cottonCandy } from './carts/cotton-candy.ts';
import { drinksCart } from './carts/drinks.ts';
import { hotDog } from './carts/hot-dog.ts';
import { iceCream } from './carts/ice-cream.ts';
import { pinwheels } from './carts/pinwheels.ts';
import { popcorn } from './carts/popcorn.ts';
import { bench } from './fixtures/bench.ts';
import { bin } from './fixtures/bin.ts';
import type { EdgeFixture } from './fixtures/fixture.ts';
import { fountain } from './fixtures/fountain.ts';
import { lamp } from './fixtures/lamp.ts';
import { map } from './fixtures/map.ts';
import { planter } from './fixtures/planter.ts';
import { railing } from './fixtures/railing.ts';
import { sign } from './fixtures/sign.ts';
import { table } from './fixtures/table.ts';
import { blossom } from './plants/blossom.ts';
import { bush } from './plants/bush.ts';
import { flowerBed } from './plants/flower-bed.ts';
import { oak } from './plants/oak.ts';
import { pine } from './plants/pine.ts';
import type { Plant } from './plants/plant.ts';
import { bigTop } from './rides/big-top.ts';
import { carousel } from './rides/carousel.ts';
import { dropTower } from './rides/drop-tower.ts';
import { ferrisWheel } from './rides/ferris-wheel.ts';
import { hotAirBalloon } from './rides/hot-air-balloon.ts';
import type { Ride } from './rides/ride.ts';
import { rollerCoaster } from './rides/roller-coaster.ts';
import { swingRide } from './rides/swing-ride.ts';
import type { ParkObject } from './park-object.ts';

/** On the path, or right beside it. */
export const FIXTURES = { bench, lamp, bin, planter, sign, map, rail: railing, table, fountain } satisfies Record<string, ParkObject>;

export const CARTS = {
    'cotton-candy': cottonCandy,
    'hot-dog': hotDog,
    drinks: drinksCart,
    balloons: balloonCart,
    'ice-cream': iceCream,
    popcorn,
    pinwheel: pinwheels,
} satisfies Record<string, Cart>;

export const BUILDINGS = {
    candy,
    souvenir,
    toy,
    clothing,
    drinks,
    burger,
    pizza,
    taco,
    noodles,
    salad,
} satisfies Record<string, Building>;

export const RIDES = {
    carousel,
    ferris: ferrisWheel,
    coaster: rollerCoaster,
    swings: swingRide,
    drop: dropTower,
    tent: bigTop,
    balloon: hotAirBalloon,
} satisfies Record<string, Ride>;

export const PLANTS = {
    oak,
    pine,
    blossom,
    bush,
    bed: flowerBed,
} satisfies Record<string, Plant>;

export type FixtureName = keyof typeof FIXTURES;
export type CartName = keyof typeof CARTS;
export type BuildingName = keyof typeof BUILDINGS;
export type RideName = keyof typeof RIDES;
export type PlantName = keyof typeof PLANTS;

/** Fixtures that stand along the edge of the path. */
export type EdgeFixtureName = { [Name in FixtureName]: (typeof FIXTURES)[Name] extends EdgeFixture ? Name : never }[FixtureName];

/** What the Places lab lists, in order, in the groups of docs/specs/places.md. Every key is different, so one is enough to find an object. */
export const COLLECTIONS: { title: string; objects: Record<string, ParkObject> }[] = [
    {
        title: 'Fixtures',
        objects: { ...FIXTURES, ...Object.fromEntries(Object.entries(CARTS).map(([name, cart]) => [`cart-${name}`, cart])) },
    },
    { title: 'Buildings', objects: BUILDINGS },
    { title: 'Scenery', objects: { ...RIDES, ...PLANTS } },
];
