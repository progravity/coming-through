// The park is one stretch of path that repeats for ever. Places in it are given by how far along the path they are, which
// goes toward -z, and which side they're on.

/** The path and everything beside it repeat after this many meters. */
export const STRETCH = 120;

/** What's far away repeats less often. */
export const FAR_STRETCH = 360;

/** The stretch is drawn in sections this long, so that only the near ones need drawing in full. */
export const SECTION = 20;
export const SECTIONS = STRETCH / SECTION;

/** 1 is the right side of someone walking along the path, where x is positive. */
export type Side = 1 | -1;
export const SIDES: readonly Side[] = [1, -1];

/** The shortest way from one place to another, given the difference between them. */
export const shortest = (distance: number): number => distance - STRETCH * Math.round(distance / STRETCH);

/** The same place, from 0 up to the length of the stretch. */
export const withinStretch = (along: number): number => ((along % STRETCH) + STRETCH) % STRETCH;

/** The turn that makes something on this side face the path. */
export const facingPath = (side: Side): number => (side > 0 ? -Math.PI / 2 : Math.PI / 2);
