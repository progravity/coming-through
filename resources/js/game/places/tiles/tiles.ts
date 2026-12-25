// Every painted tile. All of them go into one texture, one after another, so anything can be drawn with the same material.
// Each tile's random numbers come from its place in the list, so add new ones at the end: the rest then stay as they are.
import type { Paint } from './painting.ts';
import { glass, map, menu } from './pictures.ts';
import { candyWindow, clothingWindow, dinerWindow, drinksWindow, souvenirWindow, toyWindow } from './shop-windows.ts';
import { bark, bloom, brick, check, glow, grass, leaf, metal, paving, plain, planks, shingle, siding, slats, soil, stone, stripe, stucco, waffle } from './surfaces.ts';

interface Tile {
    /** The length it covers, in meters, before it repeats. 0 stretches it over the whole of whatever wears it. */
    meters: number;
    paint: Paint;
}

const LIST = {
    plain: { meters: 2, paint: plain },
    planks: { meters: 1.28, paint: planks },
    siding: { meters: 1.6, paint: siding },
    brick: { meters: 1.6, paint: brick },
    shingle: { meters: 1.8, paint: shingle },
    stucco: { meters: 2.4, paint: stucco },
    stone: { meters: 1.8, paint: stone },
    stripe: { meters: 1, paint: stripe },
    metal: { meters: 1, paint: metal },
    slats: { meters: 0.8, paint: slats },
    pave: { meters: 4, paint: paving },
    grass: { meters: 5, paint: grass },
    leaf: { meters: 1.9, paint: leaf },
    bark: { meters: 0.9, paint: bark },
    check: { meters: 1.2, paint: check },
    bloom: { meters: 1, paint: bloom },
    waffle: { meters: 0.22, paint: waffle },
    soil: { meters: 1, paint: soil },
    glow: { meters: 1, paint: glow },
    glass: { meters: 0, paint: glass },
    'show-candy': { meters: 0, paint: candyWindow },
    'show-souvenir': { meters: 0, paint: souvenirWindow },
    'show-toy': { meters: 0, paint: toyWindow },
    'show-clothing': { meters: 0, paint: clothingWindow },
    'show-drinks': { meters: 0, paint: drinksWindow },
    'show-diner': { meters: 0, paint: dinerWindow },
    menu: { meters: 0, paint: menu },
    map: { meters: 0, paint: map },
} satisfies Record<string, Tile>;

export type TileName = keyof typeof LIST;

export const TILES: Record<TileName, Tile> = LIST;

const numbers = new Map(Object.keys(LIST).map((name, i) => [name, i]));

/** Where a tile is in the texture. */
export const tileNumber = (name: TileName): number => numbers.get(name)!;

export const tileMeters = (name: TileName): number => TILES[name].meters;
