// The people the fingerprints are taken from. Between them they wear every body type, hairstyle, beard, garment, hat,
// pair of glasses, bag and pattern. scripts/people-fingerprints.mjs sends these functions into the page as text, so
// nothing here may use anything from outside itself.

/** Someone to build: rolled from a seed, then changed where the cast needs something in particular. */
export interface CastMember {
    seed: number;
    fixed?: Record<string, string | null>;
    /** Rolls new clothes from this seed, as the Wardrobe's "New outfit" button does. */
    outfit?: number;
    /** The pattern on their top and, where one is worn, their bottom half. */
    pattern?: string;
}

interface Choosing<R> {
    rng(seed: number): () => number;
    rollPerson(seed: number, fixed?: object): R;
    rollOutfit(recipe: R, random: () => number): R;
}

export function castRecipe<R>(member: CastMember, choosing: Choosing<R>): R {
    const recipe = choosing.rollPerson(member.seed, member.fixed);
    if (member.outfit !== undefined) {
        choosing.rollOutfit(recipe, choosing.rng(member.outfit));
    }
    if (member.pattern !== undefined) {
        const { colors } = recipe as { colors: { top: { pat: string }; bottom: { pat: string } } };
        colors.top.pat = member.pattern;
        colors.bottom.pat = member.pattern;
    }
    return recipe;
}

const TYPES = ['lean', 'average', 'athletic', 'stocky', 'big', 'petite', 'slender', 'sporty', 'curvy', 'plus'];
const HAIR = ['buzz', 'crop', 'quiff', 'sidepart', 'messy', 'curls', 'afro', 'pixie', 'bob', 'long', 'wavy', 'ponytail', 'bun', 'bald'];
const BEARDS = [null, 'full', 'big', 'goatee', 'tash'];
const TOPS = ['tee', 'vneck', 'polo', 'shirt', 'tucked', 'long', 'sweater', 'tank', 'dress'];
const OUTERS = ['none', 'hoodie', 'flannel', 'denim', 'bomber', 'blazer', 'vest'];
const BOTTOMS = ['slim', 'straight', 'chinos', 'joggers', 'leggings', 'capris', 'shorts', 'cargo', 'skirt', 'pleated', 'maxi'];
const SHOES = ['sneaker', 'hightop', 'boot', 'loafer'];
const HATS = ['none', 'cap', 'beanie', 'sunhat'];
const GLASSES = ['none', 'round', 'square', 'shades'];
const BAGS = ['none', 'backpack', 'crossbody', 'waist'];
const PATTERNS = ['', 'stripes', 'wide', 'block', 'graphic', 'raglan', 'plaid', 'dots', 'floral', 'pin'];

/** The game's first 36 people, exactly as /play rolls them. */
const crowd: CastMember[] = Array.from({ length: 36 }, (_, i) => ({ seed: 1000 + i }));

/** One of each body type, as in the demo's Body types view. */
const bodies: CastMember[] = TYPES.map((type, i) => ({ seed: 100 + i, fixed: { type } }));

const outfits: CastMember[] = Array.from({ length: 6 }, (_, i) => ({ seed: 23 + i, outfit: 500 + i }));

/** Every choice at least twice, in combinations the dice would rarely or never give. */
const everything: CastMember[] = Array.from({ length: 28 }, (_, i) => ({
    seed: 9000 + i,
    fixed: {
        type: TYPES[i % 10],
        hair: HAIR[i % 14],
        beard: BEARDS[i % 5],
        top: TOPS[i % 9],
        outer: i % 9 === 8 ? 'none' : OUTERS[i % 7],
        bottom: BOTTOMS[i % 11],
        shoes: SHOES[i % 4],
        hat: HATS[Math.floor(i / 2) % 4],
        glasses: GLASSES[Math.floor(i / 3) % 4],
        bag: BAGS[(i + Math.floor(i / 4)) % 4],
    },
    pattern: PATTERNS[i % 10],
}));

export const CAST: CastMember[] = [...crowd, ...bodies, ...outfits, ...everything];

export const castName = (member: CastMember, i: number): string => `${i}: seed ${member.seed}`;
