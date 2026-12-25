// Every number that shapes how the player handles and what bumping into people does, in meters, seconds and radians unless it
// says otherwise. How the crowd behaves is in crowd/tuning.ts.

/** Where the player starts, facing down the path. */
export const START = { x: 0, z: 11, heading: Math.PI };

/** Meters a second. */
export const SPEED = {
    walking: 1.9,
    hurrying: 2.45,
    /** The share of it left while staggering from a bump. */
    staggering: 0.4,
    speedUp: 7,
    slowDown: 8,
    /** Slower than this with nothing pressed, they stand. */
    still: 0.03,
    /** Stopping for something in the way. */
    stopShort: 16,
};

/** Turning on the move and on the spot. */
export const TURN = {
    /** The fastest turn at full speed, for small and for big changes of direction, and standing still, in radians a second. */
    small: 1.4,
    big: 1.6,
    standing: 3.4,
    /** The changes of direction that count as small and big. */
    smallAngle: 0.7,
    bigAngle: 1.4,
    /** At this speed the moving turn rates apply in full. */
    fullSpeed: 1.5,
    /** How quickly a turn builds up and how closely it follows the direction asked for. */
    snap: 12,
    gain: 5,
    /** The path leads the body into a turn by a share of what's left of it, up to this much. */
    slip: 0.17,
    slipShare: 0.5,
    slipEase: 10,
    /** Big turns are slower: how much speed is lost, and over which angles. */
    slowerFrom: 0.7,
    slowerTo: 1.5,
    slowerBy: 0.35,
    muchSlowerFrom: 1.7,
    muchSlowerTo: 2.6,
    muchSlowerBy: 0.45,
    /** With more than this much staggering left, a turn dies away. */
    staggeringFrom: 0.3,
    staggerEase: 8,
};

/** Which way round to turn when it could be either. */
export const TURN_ROUND = {
    /** Turning by more than this, they go by way of where the camera faces, if that's this far off and the goal is near enough to it. */
    byView: 1.9,
    viewFrom: 0.1,
    viewTo: 2,
    goalWithin: 2,
    /** Nearly right round, they keep turning the way they already are, if they're turning this fast. */
    keepOn: 2.7,
    keepOnSpin: 0.3,
};

/** Sideways and diagonal walking bends the path rather than setting off at an angle, until it's been asked for a while. */
export const STEER = {
    /** Leaning less than this is standing still. */
    deadZone: 0.05,
    /** Asking for a direction this different counts as a new one. */
    newDirection: 0.35,
    follow: 0.1,
    /** Slower than this, a new direction is taken in full at once. */
    fromStanding: 0.5,
    /** The share of the angle that counts at first, and when it begins and finishes growing to all of it. */
    firstShare: 0.85,
    growFrom: 0.2,
    growTo: 0.6,
    /** Asked for more than this far round, they turn in full. */
    always: 2,
};

/** The player and solid things. */
export const OBSTACLES = {
    radius: 0.25,
    /** They feel for walls this far ahead, and for solid things this close. */
    wall: 0.3,
    wallExtra: 0.02,
    touch: 0.16,
    /** With less than `blocked` of the way left open they stop. Up to `clear` they slide, at this share of their speed or more. */
    blocked: 0.34,
    clear: 0.995,
    slideSpeed: 0.65,
    /** Overlapping by more than this counts as stuck, and the step is taken back. */
    stuck: 0.02,
    /** How much at a time someone stuck is moved toward the middle of the path. */
    unstick: 0.012,
};

/** Being held up by someone standing there. */
export const HELD_UP = {
    /** Falling this far short of their own speed, they slow to little more than what they make. */
    by: 0.25,
    allowed: 0.1,
    ease: 14,
    /** How quickly they pick up again, and the speed at which there's no limit left. */
    recover: 5,
    free: 2.6,
    /** Slower than this, they stop as if at a wall. */
    stopsAt: 1,
};

/** How hard two people meet, by how fast they close, in meters a second. Softer than a bump is only a brush. */
export const CLOSING = { any: 0.22, bump: 0.95, hard: 2.6 };

/** The strengths of a bump. */
export type Strength = 'brush' | 'bump' | 'hard';

/** What it does to the player: the share of speed they keep, and how long they stagger. */
export const PLAYER_BUMPED: Record<Strength, { keeps: number; staggersFor: number }> = {
    brush: { keeps: 0.85, staggersFor: 0.06 },
    bump: { keeps: 0.55, staggersFor: 0.28 },
    hard: { keeps: 0.3, staggersFor: 0.55 },
};

/** What it does to the other person, and how much of their speed is left. */
export const OTHER_BUMPED: Record<Strength, { looksFor: number; stopsFor: number; lasts: number; handsUntil: number; keeps: number; pushed: number }> = {
    brush: { looksFor: 0.9, stopsFor: 0.15, lasts: 1, handsUntil: 2, keeps: 0.7, pushed: 0.45 },
    bump: { looksFor: 2.4, stopsFor: 1.5, lasts: 2.6, handsUntil: 2, keeps: 0.25, pushed: 1 },
    hard: { looksFor: 3.4, stopsFor: 2.5, lasts: 3.6, handsUntil: 2.9, keeps: 0.25, pushed: 1 },
};

export const BUMP = {
    /** The same person can't be bumped again this soon. */
    again: 1.3,
    /** How long before they do something with their hands about it. */
    handsAfter: 0.55,
    /** The push each gets, shared out by weight. */
    push: [0.3, 3.2],
    /** How that push throws their balance, and spins them. */
    otherJolt: { share: 1.15, limits: [0.15, 1.7] },
    playerJolt: { share: 1.1, limits: [0.12, 1.6] },
    twist: 0.9,
    playerPush: 0.8,
    /** How the camera shakes. */
    shake: 0.035,
    mostShake: 0.1,
    /** How often someone turns to face the player after an ordinary bump, says something after a brush, and the player says sorry. */
    facesChance: 0.5,
    brushSpeaksChance: 0.5,
    sorryChance: 0.7,
    /** When each speaks. */
    speaksAfter: 0.12,
    sorryAfter: 0.55,
    /** How long the player holds up a hand and looks at them. */
    playerHand: 1.5,
    playerLooks: 1.1,
} as const;

/** The rest of a party looks round when one of them is bumped. The first two last up to a second longer. */
export const PARTY_LOOKS = { lookFor: 1.4, lasts: 1.9, stopFor: 0.8 };

/** Walking through the middle of people who are talking. */
export const CUT_THROUGH = { within: 0.55, again: 12, speaksAfter: 0.2, lookFor: 2, lasts: 2.2 };

/** In kilograms, and how much more for someone heavy. */
export const WEIGHT = { female: 64, male: 78, heavy: 1.7 };

/** How far someone's body reaches. */
export const GIRTH = { least: 0.2, byWidth: 0.052, heavy: 1.6 };

/** How a shove wears off, when it's over, and how far to the side anyone is moved by contact. */
export const SHOVED = { fade: 3.4, over: 0.03, edge: 5.9 };

/** Rubbing along someone too gently for a brush still slows them. */
export const RUBBING = 0.5;

/** How the camera follows. */
export const FOLLOW = {
    /** It swings round only while they walk faster than this. */
    from: 0.4,
    swing: 0.6,
    /** It starts for a change of direction between the first two, and leaves it between the others: they may be coming back toward it. */
    startAt: 0.6,
    fullAt: 1.4,
    lessFrom: 2,
    noneAt: 2.7,
    ease: 9,
    shakeFade: 7,
    /** The crowd's surroundings are centered this far ahead of the player. */
    crowdAhead: 20,
};
