// The demo's own seeded random numbers. The same seed gives the same person, so this has to stay as it is until people
// move to the named streams in core/rng.ts, which would change who everyone is.

/** Gives the next number, from 0 up to but not including 1. */
export type Random = () => number;

export function rng(seed: number): Random {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length) % list.length];
