// Someone in the Wardrobe, as little as it takes to say who they are: the seed they were rolled from, the seed of a new outfit, and
// whatever was picked by hand since. That fits in an address, and always gives the same person.
import { rollPlayer } from '../dress-crowd.ts';
import { BODY_TYPES, type BodyTypeName } from '../people/body-types.ts';
import type { ActivityName } from '../people/movement/activities.ts';
import { GESTURES } from '../people/movement/gestures.ts';
import {
    type BeardName, DENIMS, HAIR_COLORS, HAIR_F, HAIR_M, type HairName, type Outfit, type Pattern, type Recipe, rollFace, rollOutfit, rollPerson, SKINS,
} from '../people/recipe.ts';
import { BAGS, BOTTOMS, type BottomName, GLASSES, HATS, OUTERS, SHOES, type ShoeName, type TopName, TOPS } from '../people/wardrobe.ts';
import { rng } from '../shared/seeded-random.ts';

export type Sex = 'f' | 'm';

/** What can be picked, in the order the Wardrobe lists it. */
export const ROW_NAMES = [
    'body', 'skin', 'hair', 'hair-color', 'beard', 'top', 'pattern', 'top-color', 'layer', 'layer-color', 'bottom', 'bottom-color',
    'shoes', 'hat', 'glasses', 'bag', 'doing',
] as const;
export type RowName = (typeof ROW_NAMES)[number];
export type Picks = Partial<Record<RowName, string>>;

/** A new outfit replaces all of these. */
const CLOTHES: RowName[] = ['top', 'pattern', 'top-color', 'layer', 'layer-color', 'bottom', 'bottom-color', 'shoes', 'hat', 'glasses', 'bag'];

export interface Someone {
    /** Null is the player, who isn't rolled quite like anyone else. */
    seed: number | null;
    /** Clothes are rolled for a man or a woman, so a later change of body leaves the rest of the outfit alone. */
    outfit: { seed: number; sex: Sex } | null;
    picks: Picks;
}

/** Someone worked out in full. */
export interface Look {
    recipe: Recipe;
    doing: ActivityName | null;
}

export interface Option {
    value: string;
    name: string;
    /** Shown as a dot of this color. */
    color?: string;
}

export interface Row {
    title: string;
    /** What they can have, which depends on the rest of them. A row without any isn't shown. */
    options(look: Look): Option[];
    /** What they have now, or null if it isn't one of the options. */
    worn(look: Look): string | null;
    wear(look: Look, value: string): void;
}

export const PLAYER: Someone = { seed: null, outfit: null, picks: {} };

const sexOf = ({ type }: Recipe): Sex => BODY_TYPES[type].sex;
const isWoman = (recipe: Recipe): boolean => sexOf(recipe) === 'f';
const wearsDress = ({ top }: Recipe): boolean => Boolean(TOPS[top].dress);
const titled = (name: string): string => name[0].toUpperCase() + name.slice(1);
const hairFor = (recipe: Recipe): HairName[] => (isWoman(recipe) ? HAIR_F : [...HAIR_M, 'afro']);

const NONE = 'none';
const PLAIN = 'plain';
const NOTHING = 'nothing';

const BEARDS: Option[] = [
    { value: NONE, name: 'None' }, { value: 'full', name: 'Short' }, { value: 'big', name: 'Big' }, { value: 'goatee', name: 'Goatee' }, { value: 'tash', name: 'Moustache' },
];
const PATTERNS: Option[] = [
    { value: PLAIN, name: 'Plain' }, { value: 'stripes', name: 'Stripes' }, { value: 'wide', name: 'Wide stripes' }, { value: 'block', name: 'Two-tone' },
    { value: 'graphic', name: 'Print' }, { value: 'raglan', name: 'Raglan' }, { value: 'plaid', name: 'Plaid' }, { value: 'dots', name: 'Dots' }, { value: 'floral', name: 'Floral' },
];
const CLOTH_COLORS = ['#f7f3ea', '#2f3440', '#e14b3c', '#ee8b3c', '#ffb63d', '#5a9e5c', '#3f9c95', '#3f6fa8', '#7a5aa8', '#d9477a', '#a98d63', '#6b4a32'];
const BOTTOM_COLORS = [...DENIMS.slice(0, 3), ...[0, 1, 2, 5, 10, 11].map((i) => CLOTH_COLORS[i])];

const named = (items: Record<string, { name?: string } | null>): Option[] => Object.entries(items).map(([value, item]) => ({ value, name: item?.name ?? 'None' }));

/** A row of colors. They're numbered from 1, in the address too. */
function colorRow(title: string, colorsFor: (look: Look) => string[], thing: (recipe: Recipe) => { get(): string; set(color: string): void }): Row {
    return {
        title,
        options: (look) => colorsFor(look).map((color, i) => ({ value: String(i + 1), name: `${title} ${i + 1}`, color })),
        worn(look) {
            const at = colorsFor(look).indexOf(thing(look.recipe).get());
            return at < 0 ? null : String(at + 1);
        },
        wear: (look, value) => thing(look.recipe).set(colorsFor(look)[Number(value) - 1]),
    };
}

const clothColor = (garment: 'top' | 'outer' | 'bottom') => ({ colors }: Recipe) => ({
    get: () => colors[garment].col,
    set(color: string) { colors[garment].col = color; },
});

/** What they can do: some of it needs a bag, pockets, or nothing on their head. */
function activitiesFor({ recipe }: Look): Option[] {
    const possible: Partial<Record<ActivityName, boolean>> = {
        strap: recipe.bag === 'backpack',
        pocket: !wearsDress(recipe) && !BOTTOMS[recipe.bottom].skirt,
        shade: recipe.hat === NONE,
    };
    const kinds = (['phone', 'photo', 'hips', 'pocket', 'strap', 'shade', 'point', 'talk'] as const).filter((kind) => possible[kind] !== false);
    return [{ value: NOTHING, name: 'Nothing' }, ...kinds.map((kind) => ({ value: kind, name: GESTURES[kind].name! }))];
}

export const ROWS: Record<RowName, Row> = {
    body: {
        title: 'Body',
        options: () => named(BODY_TYPES),
        worn: ({ recipe }) => recipe.type,
        wear({ recipe }, value) {
            recipe.type = value as BodyTypeName;
            recipe.face = rollFace(rng(recipe.seed * 31 + 7), BODY_TYPES[recipe.type]);
        },
    },
    skin: colorRow('Skin', () => SKINS, (recipe) => ({ get: () => recipe.skin, set(color) { recipe.skin = color; } })),
    hair: {
        title: 'Hair',
        options: ({ recipe }) => hairFor(recipe).map((value) => ({ value, name: value === 'sidepart' ? 'Side part' : titled(value) })),
        worn: ({ recipe }) => recipe.hair,
        wear({ recipe }, value) { recipe.hair = value as HairName; },
    },
    'hair-color': colorRow('Hair color', () => HAIR_COLORS, (recipe) => ({ get: () => recipe.hairColor, set(color) { recipe.hairColor = color; } })),
    beard: {
        title: 'Beard',
        options: ({ recipe }) => (isWoman(recipe) ? [] : BEARDS),
        worn: ({ recipe }) => recipe.beard ?? NONE,
        wear({ recipe }, value) { recipe.beard = value === NONE ? null : value as BeardName; },
    },
    top: {
        title: 'Top',
        options: ({ recipe }) => named(TOPS).filter(({ value }) => value !== 'dress' || isWoman(recipe)),
        worn: ({ recipe }) => recipe.top,
        wear({ recipe }, value) { recipe.top = value as TopName; },
    },
    pattern: {
        title: 'Pattern',
        options: () => PATTERNS,
        worn: ({ recipe: { colors } }) => colors.top.pat || PLAIN,
        wear({ recipe: { colors } }, value) { colors.top.pat = value === PLAIN ? '' : value as Pattern; },
    },
    'top-color': colorRow('Top color', () => CLOTH_COLORS, clothColor('top')),
    layer: {
        title: 'Layer',
        options: () => named(OUTERS),
        worn: ({ recipe }) => recipe.outer,
        wear({ recipe }, value) { recipe.outer = value as Outfit['outer']; },
    },
    'layer-color': colorRow('Layer color', ({ recipe }) => (recipe.outer === NONE ? [] : CLOTH_COLORS), clothColor('outer')),
    bottom: {
        title: 'Bottom',
        options: ({ recipe }) => (wearsDress(recipe) ? [] : named(BOTTOMS).filter(({ value }) => !BOTTOMS[value as BottomName].skirt || isWoman(recipe))),
        worn: ({ recipe }) => recipe.bottom,
        wear({ recipe }, value) { recipe.bottom = value as BottomName; },
    },
    'bottom-color': colorRow('Bottom color', ({ recipe }) => (wearsDress(recipe) ? [] : BOTTOM_COLORS), clothColor('bottom')),
    shoes: {
        title: 'Shoes',
        options: () => named(SHOES),
        worn: ({ recipe }) => recipe.shoes,
        wear({ recipe }, value) { recipe.shoes = value as ShoeName; },
    },
    hat: {
        title: 'Hat',
        options: () => named(HATS),
        worn: ({ recipe }) => recipe.hat,
        wear({ recipe }, value) { recipe.hat = value as Outfit['hat']; },
    },
    glasses: {
        title: 'Glasses',
        options: () => named(GLASSES),
        worn: ({ recipe }) => recipe.glasses,
        wear({ recipe }, value) { recipe.glasses = value as Outfit['glasses']; },
    },
    bag: {
        title: 'Bag',
        options: () => named(BAGS),
        worn: ({ recipe }) => recipe.bag,
        wear({ recipe }, value) { recipe.bag = value as Outfit['bag']; },
    },
    doing: {
        title: 'Doing',
        options: activitiesFor,
        worn: ({ doing }) => doing ?? NOTHING,
        wear(look, value) { look.doing = value === NOTHING ? null : value as ActivityName; },
    },
};

/** Clothes are rolled the same for every body of one sex. */
function rollOutfitFor(recipe: Recipe, { seed, sex }: NonNullable<Someone['outfit']>): void {
    const { type } = recipe;
    recipe.type = sex === 'f' ? 'slender' : 'average';
    rollOutfit(recipe, rng(seed));
    recipe.type = type;
}

/** Changes what doesn't go with their body. */
function suitBody(recipe: Recipe): void {
    const woman = isWoman(recipe);
    if (!hairFor(recipe).includes(recipe.hair)) { recipe.hair = woman ? 'long' : 'crop'; }
    if (woman) {
        recipe.beard = null;
        recipe.stubble = false;
        return;
    }
    if (wearsDress(recipe)) { recipe.top = 'tee'; }
    if (BOTTOMS[recipe.bottom].skirt) { recipe.bottom = 'chinos'; }
}

/** Works someone out in full. Picks that they can't have, or have already, are left out of the `someone` it gives back. */
export function dress({ seed, outfit, picks }: Someone): { look: Look; someone: Someone } {
    const look: Look = { recipe: seed === null ? rollPlayer() : rollPerson(seed), doing: null };
    const kept: Picks = {};
    for (const name of ROW_NAMES) {
        const row = ROWS[name];
        const value = picks[name];
        if (value !== undefined && value !== row.worn(look) && row.options(look).some((option) => option.value === value)) {
            row.wear(look, value);
            kept[name] = value;
        }
        if (name === 'body') {
            if (outfit) { rollOutfitFor(look.recipe, outfit); }
            suitBody(look.recipe);
        }
    }
    return { look, someone: { seed, outfit, picks: kept } };
}

/** The same person with one thing changed. */
export const pick = (someone: Someone, name: RowName, value: string): Someone => dress({ ...someone, picks: { ...someone.picks, [name]: value } }).someone;

export function withOutfit(someone: Someone, seed: number): Someone {
    const picks = { ...someone.picks };
    for (const name of CLOTHES) { delete picks[name]; }
    return dress({ ...someone, outfit: { seed, sex: sexOf(dress(someone).look.recipe) }, picks }).someone;
}
