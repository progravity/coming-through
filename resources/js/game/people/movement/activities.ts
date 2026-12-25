// What people do when they stop, and out of habit while they walk.
import { pick, type Random } from '../../shared/seeded-random.ts';
import type { Outfit } from '../recipe.ts';
import type { Side } from '../skeleton.ts';
import { BOTTOMS, OUTERS, TOPS } from '../wardrobe.ts';
import type { Arms } from './gesturing.ts';
import type { Walker } from './walker.ts';

/** Something a person keeps doing as they go, and how far down they look for it. */
export type Habit = Arms & { pitch?: number };

/** What someone can stop to do. */
export type Pause = 'phone' | 'look' | 'hips' | 'photo' | 'shade' | 'strap' | 'bag' | 'pocket';
export type ActivityName = Pause | 'watch' | 'point' | 'talk';

/** A named activity: what each arm does and where the eyes go. */
export interface Activity extends Arms {
    kind: ActivityName;
    /** How far down they look. */
    pitch?: number;
    yaw?: number;
    /** They keep their eyes on it. */
    still?: boolean;
}

type Dressed = Pick<Walker, 'body'>;

const wearsSkirt = ({ top, bottom }: Outfit): boolean => Boolean(TOPS[top].dress || BOTTOMS[bottom].skirt);

/** Skirts have no pockets, and open jackets and vests would be in the way of them. */
const hasPockets = (outfit: Outfit): boolean => !wearsSkirt(outfit) && !OUTERS[outfit.outer]?.open && outfit.outer !== 'vest';

export function rollHabit({ body: { o: outfit } }: Dressed, random: Random): Habit | null {
    const roll = random();
    if (outfit.bag === 'backpack' && roll < 0.4) {
        if (roll < 0.22) { return { L: 'strap', R: 'strap' }; }
        return roll < 0.31 ? { L: 'strap' } : { R: 'strap' };
    }
    if (outfit.bag === 'crossbody' && roll < 0.3) { return { L: 'bag' }; }
    if (roll > 0.93) { return { R: 'phone', pitch: 0.42 }; }
    if (roll > 0.78 && hasPockets(outfit)) { return { L: 'pocket', R: 'pocket' }; }
    return null;
}

/** Turns a named activity into what this person does for it. Some use their favored hand, and some one hand or both. */
export function doing({ body, style }: Pick<Walker, 'body' | 'style'>, kind: ActivityName): Activity;
export function doing({ body, style }: Pick<Walker, 'body' | 'style'>, kind: string): Activity | null;
export function doing({ body, style }: Pick<Walker, 'body' | 'style'>, kind: string): Activity | null {
    const { idleArm } = style;
    const left = style.side > 0;
    const favored: Side = left ? 'L' : 'R';
    const other: Side = left ? 'R' : 'L';
    switch (kind) {
        case 'phone': return { kind, [other]: 'phone', [favored]: idleArm > 0.5 ? 'tap' : null, pitch: 0.5, still: true };
        case 'hips': return idleArm > 0.4 ? { kind, L: 'hips', R: 'hips' } : { kind, [favored]: 'hips' };
        case 'pocket': return wearsSkirt(body.o) ? { kind } : { kind, L: 'pocket', R: 'pocket' };
        case 'photo': return { kind, L: 'photo', R: 'photo', pitch: -0.04, still: true };
        case 'strap': return { kind, L: 'strap', R: 'strap' };
        case 'bag': return { kind, L: 'bag', pitch: 0.25 };
        case 'watch': return { kind, [favored]: 'watch', pitch: 0.42, yaw: 0 };
        case 'shade': return { kind, [other]: 'shade', pitch: -0.06 };
        case 'point': return { kind, [other]: 'point' };
        case 'talk': return idleArm > 0.45 ? { kind, L: 'talk', R: 'talk' } : { kind, [other]: 'talk' };
        case 'look': return { kind };
        default: return null;
    }
}

/** Picks what someone on their own stops to do. Listing something twice makes it twice as likely. */
export function pickPause({ body: { o: outfit } }: Dressed, random: Random): Pause {
    const choices: Pause[] = ['phone', 'phone', 'look', 'look', 'hips', 'photo'];
    if (!outfit.hat || outfit.hat === 'none') { choices.push('shade'); }
    if (outfit.bag === 'backpack') { choices.push('strap', 'strap'); }
    if (outfit.bag === 'crossbody') { choices.push('bag'); }
    if (hasPockets(outfit)) { choices.push('pocket', 'pocket'); }
    return pick(random, choices);
}
