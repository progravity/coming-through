// The demo's own seeded random numbers. The same seed gives the same person, so this has to stay as it is: people
// and the park are rolled with it. A run's own random numbers are in core/rng.ts.
import type { Rng } from '../core/rng.ts';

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

/** The next numbers of one of the run's own streams, or of a fork of it; see core/rng.ts. */
export const rollsOf = (stream: Rng): Random => () => stream.next();

export const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length) % list.length];
