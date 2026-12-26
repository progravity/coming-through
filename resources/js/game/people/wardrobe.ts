// Everything there is to wear. Heights and lengths are in meters on the common 1.75 m figure.

export type TopName = 'tee' | 'vneck' | 'polo' | 'shirt' | 'tucked' | 'long' | 'sweater' | 'tank' | 'dress';
export type OuterName = 'hoodie' | 'flannel' | 'denim' | 'bomber' | 'blazer' | 'vest';
export type TrousersName = 'slim' | 'straight' | 'chinos' | 'joggers' | 'leggings' | 'capris' | 'shorts' | 'cargo';
export type SkirtName = 'skirt' | 'pleated' | 'maxi';
export type BottomName = TrousersName | SkirtName;
export type ShoeName = 'sneaker' | 'hightop' | 'boot' | 'loafer';
export type HatName = 'cap' | 'beanie' | 'sunhat';
export type GlassesName = 'round' | 'square' | 'shades';
export type BagName = 'backpack' | 'crossbody' | 'waist';

/** Anything worn on the top half. */
export interface Upper {
    name: string;
    /** Room between the cloth and the body. */
    ease: number;
    /** How soon cloth comes back to the body below its widest point: near 0 hangs straight down, 1 follows the body. */
    fall: number;
    /** The height of the bottom edge. */
    hem: number;
    /** How far down the arm the sleeve ends. 0 is sleeveless. */
    sleeve: number;
    /** Room in the sleeve. */
    wide?: number;
    neck?: 'crew' | 'v' | 'scoop';
    collar?: 'soft' | 'shirt' | 'stand' | 'lapel' | null;
    /** How tightly the sleeve closes at the wrist, 0 to 1. */
    cuff?: number;
    /** How tightly the bottom edge closes, 0 to 1. */
    gather?: number;
    /** How thick the cloth looks at its edges. */
    thick?: number;
    /** Tucked in, so it narrows toward the waist. */
    tuck?: boolean;
    /** Half the angle it hangs open at the front, in radians. */
    open?: number;
    hood?: boolean;
    /** How far the quilting puffs out. */
    puff?: number;
    /** The skirt, for a dress. */
    dress?: Skirt;
}

export interface Skirt {
    name?: string;
    /** The height of the bottom edge. */
    skirt: number;
    /** How far it spreads by the bottom edge. */
    flare: number;
    waist: number;
    pleats?: number;
    /** Pleats that roll rather than fold. */
    soft?: boolean;
}

export interface Trousers {
    name: string;
    skirt?: undefined;
    hem: number;
    ease: number;
    /** How much of the thigh's width the leg keeps on the way down: 0 follows the leg, 1 hangs straight. */
    hold: number;
    waist: number;
    cuff?: number;
    /** Which details are painted on. */
    paint: 'denim' | 'chino' | 'jogger' | 'plain' | 'cargo';
}

interface Named {
    name: string;
}

/** Nothing worn there is 'none', which is null here. */
type Optional<Name extends string, Item> = Record<'none', null> & Record<Name, Item>;

// The People lab lists these in this order.
export const TOPS: Record<TopName, Upper> = {
    tee: { name: 'T-shirt', ease: 0.013, fall: 0.28, hem: 0.875, sleeve: 0.19, wide: 0.015, neck: 'crew' },
    vneck: { name: 'V-neck tee', ease: 0.009, fall: 0.5, hem: 0.89, sleeve: 0.15, wide: 0.01, neck: 'v' },
    polo: { name: 'Polo', ease: 0.012, fall: 0.35, hem: 0.88, sleeve: 0.19, wide: 0.012, neck: 'crew', collar: 'soft' },
    shirt: { name: 'Button-up', ease: 0.013, fall: 0.3, hem: 0.87, sleeve: 0.5, wide: 0.012, neck: 'crew', collar: 'shirt', cuff: 0.75 },
    tucked: { name: 'Tucked shirt', ease: 0.01, fall: 0.5, hem: 0.97, sleeve: 0.5, wide: 0.01, neck: 'crew', collar: 'shirt', cuff: 0.75, tuck: true },
    long: { name: 'Long sleeve', ease: 0.01, fall: 0.45, hem: 0.885, sleeve: 0.505, wide: 0.009, neck: 'crew', cuff: 0.5 },
    sweater: { name: 'Sweater', ease: 0.022, fall: 0.2, hem: 0.9, sleeve: 0.5, wide: 0.02, neck: 'crew', cuff: 0.85, gather: 0.7, thick: 0.006 },
    tank: { name: 'Tank top', ease: 0.009, fall: 0.45, hem: 0.885, sleeve: 0, neck: 'scoop' },
    dress: {
        name: 'Dress', ease: 0.009, fall: 0.8, hem: 0.98, sleeve: 0.12, wide: 0.012, neck: 'v', tuck: true,
        dress: { skirt: 0.5, flare: 0.075, waist: 1.08, pleats: 7, soft: true },
    },
};

export const OUTERS: Optional<OuterName, Upper> = {
    none: null,
    hoodie: { name: 'Hoodie', ease: 0.03, fall: 0.16, hem: 0.87, sleeve: 0.5, wide: 0.027, neck: 'crew', cuff: 0.85, gather: 0.6, hood: true, thick: 0.007 },
    flannel: { name: 'Open shirt', ease: 0.026, fall: 0.1, hem: 0.85, sleeve: 0.5, wide: 0.021, open: 0.3, collar: 'shirt', cuff: 0.7 },
    denim: { name: 'Denim jacket', ease: 0.028, fall: 0.22, hem: 0.93, sleeve: 0.51, wide: 0.023, open: 0.24, collar: 'shirt', cuff: 0.7, thick: 0.006 },
    bomber: { name: 'Bomber', ease: 0.034, fall: 0.1, hem: 0.915, sleeve: 0.5, wide: 0.031, open: 0.2, collar: 'stand', cuff: 0.92, gather: 0.75, thick: 0.008 },
    blazer: { name: 'Blazer', ease: 0.026, fall: 0.3, hem: 0.83, sleeve: 0.51, wide: 0.02, open: 0.19, thick: 0.006, collar: 'lapel' },
    vest: { name: 'Puffer vest', ease: 0.037, fall: 0.15, hem: 0.9, sleeve: 0, open: 0.22, collar: 'stand', puff: 0.013, thick: 0.01 },
};

export const BOTTOMS: Record<TrousersName, Trousers> & Record<SkirtName, Skirt> = {
    slim: { name: 'Slim jeans', hem: 0.07, ease: 0.0065, hold: 0.1, waist: 1.02, paint: 'denim' },
    straight: { name: 'Straight jeans', hem: 0.045, ease: 0.011, hold: 0.75, waist: 1.02, paint: 'denim' },
    chinos: { name: 'Chinos', hem: 0.075, ease: 0.012, hold: 0.5, waist: 1.03, paint: 'chino' },
    joggers: { name: 'Joggers', hem: 0.09, ease: 0.018, hold: 0.55, waist: 1.02, cuff: 0.9, paint: 'jogger' },
    leggings: { name: 'Leggings', hem: 0.1, ease: 0.003, hold: 0, waist: 1.05, paint: 'plain' },
    capris: { name: 'Capris', hem: 0.27, ease: 0.011, hold: 0.6, waist: 1.03, paint: 'chino' },
    shorts: { name: 'Shorts', hem: 0.53, ease: 0.019, hold: 1, waist: 1.02, paint: 'chino' },
    cargo: { name: 'Cargo shorts', hem: 0.47, ease: 0.024, hold: 1, waist: 1.02, paint: 'cargo' },
    skirt: { name: 'A-line skirt', skirt: 0.5, flare: 0.07, waist: 1.07 },
    pleated: { name: 'Pleated skirt', skirt: 0.58, flare: 0.085, waist: 1.07, pleats: 16 },
    maxi: { name: 'Long skirt', skirt: 0.22, flare: 0.085, waist: 1.07, pleats: 9, soft: true },
};

export const SHOES: Record<ShoeName, Named> = {
    sneaker: { name: 'Sneakers' },
    hightop: { name: 'High-tops' },
    boot: { name: 'Boots' },
    loafer: { name: 'Loafers' },
};

export const HATS: Optional<HatName, Named> = {
    none: null,
    cap: { name: 'Cap' },
    beanie: { name: 'Beanie' },
    sunhat: { name: 'Sun hat' },
};

export const GLASSES: Optional<GlassesName, Named> = {
    none: null,
    round: { name: 'Round' },
    square: { name: 'Square' },
    shades: { name: 'Sunglasses' },
};

export const BAGS: Optional<BagName, Named> = {
    none: null,
    backpack: { name: 'Backpack' },
    crossbody: { name: 'Crossbody' },
    waist: { name: 'Waist pack' },
};
