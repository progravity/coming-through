// Mixing CSS colors for painting on a canvas.
import { Color } from 'three';

const toCss = (color: Color): string => `#${color.getHexString()}`;

/** Any CSS color, written as #rrggbb. */
export const css = (color: string): string => toCss(new Color(color));

export const blend = (color: string, toward: string, amount: number): string => toCss(new Color(color).lerp(new Color(toward), amount));

/** The same color in shade. Shade leans purple rather than gray, unless told otherwise. */
export const tint = (color: string, amount: number, toward = '#3a2352'): string => blend(color, toward, amount);

/** The same color in warm light. */
export const light = (color: string, amount: number): string => blend(color, '#fff4e0', amount);

/** How bright a color looks, from 0 to 1. */
export function brightness(color: string): number {
    const { r, g, b } = new Color(color);
    return r * 0.3 + g * 0.59 + b * 0.11;
}
