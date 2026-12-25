// What a tree, bush or flower bed is.
import { blend } from '../../shared/colors.ts';
import { clamp } from '../../shared/math.ts';
import type { ParkObject } from '../park-object.ts';

export interface Plant extends ParkObject {
    /** How much room it needs. */
    radius: number;
}

/** Leaves are darker lower down, where less light reaches them. `depth` is 1 for the darkest. */
export const inShade = (color: string, depth: number, darkest: number, toward = '#2f6a5a'): string => blend(color, toward, clamp(depth) * darkest);
