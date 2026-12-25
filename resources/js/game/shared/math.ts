// Small math the people, the park and the crowd share.

export const TAU = Math.PI * 2;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x));

/** The same angle in radians, between -π and π, so that turns go the short way round. */
export const wrapAngle = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Eases from 0 at `from` to 1 at `to`. `from` may be the larger, to ease the other way. */
export function smoothstep(from: number, to: number, x: number): number {
    const t = clamp((x - from) / (to - from));
    return t * t * (3 - 2 * t);
}

/** A bell shape: 1 at `center`, fading to almost nothing two widths away. */
export const bump = (x: number, center: number, width: number): number => Math.exp(-(((x - center) / width) ** 2));

/** |x| to a power, with the sign of x kept: how round shapes are squared off. */
export const signedPower = (x: number, power: number): number => Math.sign(x) * Math.abs(x) ** power;

type Values<T> = { -readonly [K in keyof T]: number };

/** A smooth curve through [x, values] points, for several values at once. Holds the end values beyond the ends. */
export function curves<const T extends readonly number[]>(points: readonly (readonly [number, T])[]): (x: number) => Values<T> {
    const last = points.length - 1;
    const width = points[0][1].length;
    const slopes = points.map((_, i) => {
        const [x0, before] = points[Math.max(0, i - 1)];
        const [x1, after] = points[Math.min(last, i + 1)];
        return Array.from({ length: width }, (_value, k) => (after[k] - before[k]) / (x1 - x0));
    });
    return (x) => {
        let i = 0;
        while (i < last - 1 && x > points[i + 1][0]) {
            i++;
        }
        const [x0, start] = points[i];
        const [x1, end] = points[i + 1];
        const span = x1 - x0;
        const t = clamp((x - x0) / span);
        const t2 = t * t;
        const t3 = t2 * t;
        return Array.from({ length: width }, (_, k) => (2 * t3 - 3 * t2 + 1) * start[k]
            + (t3 - 2 * t2 + t) * span * slopes[i][k]
            + (3 * t2 - 2 * t3) * end[k]
            + (t3 - t2) * span * slopes[i + 1][k]) as Values<T>;
    };
}

/** A smooth curve through [x, value] points. */
export function curve(points: readonly (readonly [number, number])[]): (x: number) => number {
    const through = curves(points.map(([x, value]) => [x, [value]] as const));
    return (x) => through(x)[0];
}
