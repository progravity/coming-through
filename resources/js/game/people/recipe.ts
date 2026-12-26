// Choosing who someone is: a recipe holds everything needed to build them. The same seed always gives the same recipe, so
// the order the dice are rolled in matters as much as the choices.
import { lerp } from '../shared/math.ts';
import { pick, rng, type Random } from '../shared/seeded-random.ts';
import { BODY_TYPES, type BodyType, type BodyTypeName } from './body-types.ts';
import { BOTTOMS, type BagName, type BottomName, type GlassesName, type HatName, type OuterName, type ShoeName, type TopName } from './wardrobe.ts';

export type HairName = 'buzz' | 'crop' | 'quiff' | 'sidepart' | 'messy' | 'curls' | 'afro' | 'pixie' | 'bob' | 'long' | 'wavy' | 'ponytail' | 'bun' | 'bald';
export type BeardName = 'full' | 'big' | 'goatee' | 'tash';
export type Pattern = '' | 'stripes' | 'wide' | 'block' | 'graphic' | 'raglan' | 'plaid' | 'dots' | 'floral' | 'pin';

/** The ways of walking someone can have, in the order they're rolled from. movement/walks.ts says what each one is like. */
const WALKS = ['bouncy', 'brisk', 'stroll', 'sway', 'amble', 'easy', 'swagger', 'light', 'loose', 'bustle', 'march', 'drift'] as const;
export type WalkName = (typeof WALKS)[number];

/** A face. Sizes are against the common face's unless they say meters. */
export interface Face {
    /** For scattering the freckles. */
    seed: number;
    full: number;
    jaw: number;
    chinW: number;
    /** Meters longer or shorter. */
    chinL: number;
    cheek: number;
    wide: number;
    /** 0 is young. From 0.35 up it shows. */
    age: number;
    /** Meters lower or higher the tip of the nose sits. */
    noseL: number;
    noseW: number;
    noseP: number;
    bridge: number;
    noseUp: number;
    /** Meters from the middle of the face to the middle of each eye. */
    eyeX: number;
    eyeS: number;
    eyeOpen: number;
    eyeTilt: number;
    gaze: number;
    /** Meters from the eye up to the brow, then how thick, arched and tilted it is. */
    browY: number;
    browT: number;
    browArch: number;
    browTilt: number;
    /** Meters: half the width of the mouth, and how far its corners rise. */
    mouthW: number;
    smile: number;
    lip: number;
    teeth: boolean;
    freckles: boolean;
    ear: number;
}

/** The colors of one thing worn: its main and second color, and its pattern. */
export interface Cloth {
    col: string;
    col2: string;
    pat: Pattern;
}

export interface Outfit {
    top: TopName;
    outer: OuterName | 'none';
    bottom: BottomName;
    shoes: ShoeName;
    hat: HatName | 'none';
    glasses: GlassesName | 'none';
    bag: BagName | 'none';
    colors: {
        top: Cloth & { trim: string | null };
        outer: Cloth;
        bottom: Cloth & { belt: string | null };
        shoes: { col: string; col2: string };
        hat: { col: string; col2: string };
        bag: { col: string };
    };
}

/** Who someone is, apart from their clothes. */
interface Looks {
    seed: number;
    type: BodyTypeName;
    skin: string;
    face: Face;
    hairColor: string;
    hair: HairName;
    eyes: string;
    beard: BeardName | null;
    stubble: boolean;
    walk: WalkName;
}

export type Recipe = Looks & Outfit;

export const SKINS = ['#fbdcc6', '#f3c5a4', '#e6ad83', '#d09566', '#b57a4e', '#925c3a', '#6f442c', '#512f20'];
export const HAIR_COLORS = ['#1b1619', '#2e1f1a', '#4a2f20', '#74482a', '#a5713c', '#dcb265', '#b4512b', '#a39c96', '#e4ded6'];
const GRAY_HAIR = ['#a39c96', '#e4ded6', '#8d8580'];
const EYE_COLORS = ['#5a3820', '#7a4e26', '#3f7ba8', '#4d8a5a', '#6d7a83', '#3a2a22'];
const BROWN_EYES = ['#5a3820', '#3a2a22', '#7a4e26'];
export const DENIMS = ['#3c5f93', '#2c4468', '#6f97c4', '#2b2f3a'];

/** The hairstyles the People lab offers. */
export const HAIR_M: HairName[] = ['buzz', 'crop', 'quiff', 'sidepart', 'messy', 'curls', 'bald'];
export const HAIR_F: HairName[] = ['pixie', 'bob', 'long', 'wavy', 'ponytail', 'bun', 'afro', 'curls'];

type Palette = readonly [top: string, second: string, layer: string, bottom: string, shoes: string, accent: string];

/** Colors that go together, two sets to a mood. */
const PALETTES: Record<string, Palette[]> = {
    sunny: [['#ffb63d', '#fff4dc', '#3f6fa8', '#3b5f8f', '#f7f4ec', '#e8553d'], ['#f0604d', '#ffe3b8', '#e9dcc3', '#4a6d9c', '#fbf6ea', '#2f9c95']],
    fresh: [['#4cb7ae', '#fdf5e2', '#f2c14e', '#e6d6b8', '#fffaf0', '#ee6c4d'], ['#7cc6e8', '#fffbf0', '#2f4b73', '#d9c7a3', '#f7f4ec', '#f0604d']],
    street: [['#f7f3ea', '#e14b3c', '#3a3f4d', '#2d3340', '#f4efe4', '#e14b3c'], ['#2f3440', '#ffc94d', '#c8553d', '#3f4654', '#ffffff', '#ffc94d']],
    berry: [['#d9477a', '#ffe0e4', '#5a3d7a', '#33425e', '#f7f0ea', '#ffb63d'], ['#8f6bc4', '#f6ecff', '#e9e2d4', '#44506b', '#faf5ea', '#ef7d9d']],
    earth: [['#c4673c', '#f5dfbd', '#6d7a4a', '#a98d63', '#6b4a32', '#e9b44c'], ['#e9dcc0', '#8a4b32', '#8a5a3a', '#54603f', '#5a3e2c', '#c4673c']],
    navy: [['#f8f5ee', '#2f5d9b', '#27395c', '#cdb48a', '#8a5a3a', '#d9483b'], ['#8fb4dc', '#ffffff', '#2c3c5a', '#4b5568', '#5b3c2b', '#d9a441']],
    leaf: [['#5a9e5c', '#f7f1d8', '#2f5544', '#d8c8a4', '#f5f1e6', '#f2b134'], ['#f3efe2', '#3f8a5f', '#d0803a', '#3e5a80', '#fffaf0', '#3f8a5f']],
};

/** The patterns each top comes in. Listing one twice makes it twice as likely. */
const TOP_PATTERNS: Record<TopName, Pattern[]> = {
    tee: ['', 'graphic', 'graphic', 'stripes', 'block', 'raglan', 'wide'],
    vneck: ['', '', 'stripes', 'dots'],
    polo: ['', 'wide', 'block'],
    shirt: ['', 'plaid', 'pin', 'floral', 'dots'],
    tucked: ['', '', 'pin'],
    long: ['stripes', '', 'raglan', 'wide'],
    sweater: ['', 'wide', 'block', 'stripes'],
    tank: ['', 'graphic', 'stripes'],
    dress: ['floral', 'dots', '', 'floral', 'stripes'],
};

export function rollFace(random: Random, type: BodyType): Face {
    const female = type.sex === 'f';
    const between = (low: number, high: number) => lerp(low, high, random());
    const age = random() < 0.3 ? between(0.35, 1) : 0;
    return {
        seed: Math.floor(random() * 1e6),
        full: type.fullFace,
        jaw: female ? between(-0.55, 0.05) : between(-0.15, 0.8),
        chinW: between(-0.5, 0.6),
        chinL: between(-0.004, 0.005),
        cheek: between(-0.3, 0.8),
        wide: between(0.96, 1.04),
        age,
        noseL: between(-0.003, 0.003),
        noseW: female ? between(0.82, 1.05) : between(0.95, 1.28),
        noseP: female ? between(0.75, 1.05) : between(0.9, 1.3),
        bridge: between(0.6, 1.35),
        noseUp: female ? between(-0.1, 0.8) : between(-0.6, 0.5),
        eyeX: between(0.0305, 0.0335),
        eyeS: female ? between(1.02, 1.16) : between(0.92, 1.04),
        eyeOpen: between(0.88, 1.08),
        eyeTilt: between(-0.0008, 0.0022),
        gaze: 0,
        browY: female ? between(0.0195, 0.023) : between(0.0165, 0.0205),
        browT: female ? between(0.0011, 0.0019) : between(0.002, 0.0033),
        browArch: female ? between(0.0025, 0.005) : between(0.0008, 0.003),
        browTilt: between(-0.0018, 0.001),
        mouthW: between(0.0195, 0.0245),
        smile: between(0.0028, 0.0066),
        lip: female ? between(0.95, 1.4) : between(0.6, 1),
        teeth: random() < 0.2,
        freckles: random() < 0.14,
        ear: between(0.88, 1.1),
    };
}

/** Hair colors go with the skin: 0 is the lightest skin and 7 the darkest. */
function rollHairColor(random: Random, skin: number, gray: boolean): string {
    if (gray) { return pick(random, GRAY_HAIR); }
    if (skin >= 5) { return pick(random, HAIR_COLORS.slice(0, 3)); }
    if (skin >= 3) { return pick(random, HAIR_COLORS.slice(0, 5)); }
    return pick(random, HAIR_COLORS.slice(1, 7));
}

function rollHair(random: Random, female: boolean, dark: boolean, old: boolean): HairName {
    if (female) {
        return pick<HairName>(random, dark
            ? ['afro', 'curls', 'bun', 'ponytail', 'long', 'bob', 'wavy']
            : ['long', 'wavy', 'bob', 'ponytail', 'bun', 'pixie', 'long', 'wavy']);
    }
    return pick<HairName>(random, dark
        ? ['buzz', 'crop', 'curls', 'afro', 'bald', 'buzz']
        : ['crop', 'quiff', 'sidepart', 'messy', 'buzz', 'curls', old ? 'bald' : 'messy']);
}

/** Rolls a whole person. Anything in `fixed` is used as it is, and the body type also shapes the rest of the roll. */
export function rollPerson(seed: number, fixed: Partial<Recipe> = {}): Recipe {
    const random = rng(seed * 7919 + 13);
    const chance = (share: number) => random() < share;
    const type = fixed.type || pick(random, Object.keys(BODY_TYPES) as BodyTypeName[]);
    const female = BODY_TYPES[type].sex === 'f';
    const skin = Math.floor(random() * 8);
    const face = rollFace(random, BODY_TYPES[type]);
    const old = face.age > 0.55;
    const hairColor = rollHairColor(random, skin, old);
    const hair = rollHair(random, female, skin >= 5, old);
    const eyes = pick(random, skin < 3 ? EYE_COLORS : BROWN_EYES);
    const beard = !female && chance(0.42) ? pick<BeardName>(random, ['full', 'full', 'goatee', 'tash', 'big']) : null;
    const walk = pick(random, WALKS.filter((name) => name !== (female ? 'swagger' : 'sway')));
    const stubble = !female && !beard && chance(0.45);
    const looks: Looks = { seed, type, skin: SKINS[skin], face, hairColor, hair, eyes, beard, walk, stubble };
    return { ...looks, ...rollClothes(type, random), ...fixed };
}

/** Rolls new clothes for someone, and changes their recipe to match. */
export function rollOutfit(recipe: Recipe, random: Random): Recipe {
    return Object.assign(recipe, rollClothes(recipe.type, random));
}

type GarmentSet = Pick<Outfit, 'top' | 'outer' | 'bottom' | 'shoes'>;

/** Clothes that look right together. */
function rollSet(random: Random, female: boolean): GarmentSet {
    const chance = (share: number) => random() < share;
    const from = <T extends string>(...choices: T[]): T => pick(random, choices);
    const sets: (() => GarmentSet)[] = [
        () => ({ top: 'tee', outer: 'none', bottom: from('shorts', 'cargo', 'slim', 'straight', 'chinos'), shoes: from('sneaker', 'sneaker', 'hightop') }),
        () => ({ top: 'tee', outer: from('flannel', 'denim', 'bomber', 'vest'), bottom: from('slim', 'straight', 'chinos', 'joggers'), shoes: from('sneaker', 'hightop', 'boot') }),
        () => ({ top: 'tee', outer: 'hoodie', bottom: from('joggers', 'slim', 'shorts', 'straight'), shoes: from('sneaker', 'hightop') }),
        () => ({ top: from('polo', 'shirt'), outer: 'none', bottom: from('chinos', 'shorts', 'straight'), shoes: from('loafer', 'sneaker') }),
        () => ({ top: 'tucked', outer: chance(0.55) ? 'blazer' : 'none', bottom: from('chinos', 'chinos', 'slim'), shoes: 'loafer' }),
        () => ({ top: 'sweater', outer: 'none', bottom: from('chinos', 'straight', 'slim'), shoes: from('boot', 'loafer', 'sneaker') }),
        () => ({ top: 'long', outer: chance(0.45) ? 'vest' : 'none', bottom: from('straight', 'chinos', 'slim'), shoes: from('boot', 'sneaker') }),
    ];
    if (female) {
        sets.push(
            () => ({ top: 'dress', outer: chance(0.4) ? 'denim' : 'none', bottom: 'skirt', shoes: from('sneaker', 'loafer') }),
            () => ({
                top: from('vneck', 'tank', 'tucked'),
                outer: chance(0.35) ? from('denim', 'bomber') : 'none',
                bottom: from('skirt', 'pleated', 'maxi'),
                shoes: from('sneaker', 'loafer', 'boot'),
            }),
            () => ({ top: from('tank', 'vneck'), outer: chance(0.4) ? 'hoodie' : 'none', bottom: from('leggings', 'shorts', 'capris', 'slim'), shoes: 'sneaker' }),
        );
    } else {
        sets.push(() => ({ top: 'tank', outer: 'none', bottom: from('shorts', 'cargo', 'joggers'), shoes: 'sneaker' }));
    }
    const set = pick(random, sets)();
    if (set.top === 'tucked' && BOTTOMS[set.bottom].skirt) {
        set.top = 'vneck';
    }
    return set;
}

function rollHat(random: Random, female: boolean): Outfit['hat'] {
    if (random() < 0.2) { return 'cap'; }
    if (random() < 0.09) { return female ? 'sunhat' : 'beanie'; }
    return random() < 0.05 ? 'beanie' : 'none';
}

function rollGlasses(random: Random): Outfit['glasses'] {
    if (random() < 0.16) { return pick<GlassesName>(random, ['round', 'square']); }
    return random() < 0.12 ? 'shades' : 'none';
}

function rollBag(random: Random): Outfit['bag'] {
    if (random() < 0.2) { return 'backpack'; }
    if (random() < 0.16) { return 'crossbody'; }
    return random() < 0.08 ? 'waist' : 'none';
}

function rollClothes(type: BodyTypeName, random: Random): Outfit {
    const female = BODY_TYPES[type].sex === 'f';
    const palette = pick(random, PALETTES[pick(random, Object.keys(PALETTES))]);
    const denim = pick(random, DENIMS);
    const set = rollSet(random, female);
    const hat = rollHat(random, female);
    const glasses = rollGlasses(random);
    const bag = rollBag(random);
    return { ...set, hat, glasses, bag, colors: rollColors(random, set, hat, palette, denim) };
}

function rollColors(random: Random, { top, outer, bottom, shoes }: GarmentSet, hat: Outfit['hat'], palette: Palette, denim: string): Outfit['colors'] {
    const [main, second, layer, lower, shoe, accent] = palette;
    const chance = (share: number) => random() < share;
    const from = (...choices: string[]) => pick(random, choices);
    const smart = top === 'tucked';

    const outerColor = () => {
        if (outer === 'denim') { return from('#5b83b5', '#3d5f92', '#87a9cf'); }
        if (outer === 'flannel') { return from('#c8463a', '#3f7a5c', '#3c5f93', layer); }
        return layer;
    };
    const bottomColor = () => {
        if (bottom === 'slim' || bottom === 'straight') { return denim; }
        if (bottom === 'leggings') { return from('#2f3440', lower, '#4b3f5e'); }
        if (BOTTOMS[bottom].skirt) { return from(lower, accent, layer); }
        if (bottom === 'cargo') { return from('#a8946a', '#6d7a4a', '#c9b68c'); }
        return lower;
    };
    const bottomPattern = (): Pattern => {
        if (bottom === 'pleated' && chance(0.5)) { return 'plaid'; }
        if (bottom === 'maxi' && chance(0.5)) { return 'floral'; }
        return '';
    };
    const shoeColor = () => {
        if (shoes === 'boot') { return from('#9a6236', '#5a3e2c', '#3a3236'); }
        if (shoes === 'loafer') { return from('#6b432c', '#3a2c2c', '#a5713c'); }
        return from(shoe, shoe, accent, '#3a3f4d');
    };

    const topColor = smart ? from('#fbf8f0', '#cfe0f2', '#f7dcd6') : main;
    const colors: Outfit['colors'] = {
        top: { col: topColor, col2: smart ? '#8fa9cc' : second, pat: pick(random, TOP_PATTERNS[top]), trim: !smart && chance(0.3) ? second : null },
        outer: { col: outerColor(), col2: outer === 'flannel' ? '#2b2f3a' : accent, pat: outer === 'flannel' ? 'plaid' : '' },
        bottom: { col: bottomColor(), col2: accent, pat: bottomPattern(), belt: smart ? '#5b3c2b' : null },
        shoes: { col: shoeColor(), col2: accent },
        hat: { col: from(accent, layer, '#2f3440'), col2: '#fff4dc' },
        bag: { col: from(accent, layer, '#8a5a3a', '#4a5264') },
    };
    if (hat === 'sunhat') {
        colors.hat = { col: '#ecd3a0', col2: accent };
    }
    return colors;
}
