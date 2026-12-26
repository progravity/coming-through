// Every number that shapes how the player handles and what bumping into people does, in meters, seconds and radians unless it
// says otherwise. How the crowd behaves is in crowd/tuning.ts.

/** Where the player starts, facing down the path. */
export const START = { x: 0, z: 11, heading: Math.PI };

/** Meters a second, and how quickly that changes, in meters a second each second. */
export const SPEED = {
    /** Without any momentum, at a slow jog, and with all of it. */
    starting: 1.4,
    jogging: 2.5,
    top: 6.5,
    speedUp: 18,
    slowDown: 18,
    /** Slower than this with nothing pressed, they stand. */
    still: 0.03,
    /** Stopping for something in the way. */
    stopShort: 22,
};

/** What to call how someone is moving, by the speed each is at its most typical. stages.ts has the curve that leads through them. */
export const STAGES = [
    { name: 'Normal walk', speed: 1.4 },
    { name: 'Brisk walk', speed: 2 },
    { name: 'Slow jog', speed: 2.5 },
    { name: 'Run', speed: 4 },
    { name: 'Sprint', speed: 6.5 },
] as const;

/** What moving cleanly adds to their speed. It's kept in meters a second above the starting speed. */
export const MOMENTUM = {
    /** Seconds of moving without a bump to get to a slow jog and to build all of it, and of standing still to lose it. */
    jogsIn: 1,
    buildsIn: 7,
    losesIn: 1,
    /** Getting on more slowly than this, in meters a second, is standing still. */
    still: 0.5,
    /** Turning by less than the first angle is free. From there the cost grows, up to this share of it for turning right round. */
    freeTurn: Math.PI / 3,
    fullTurn: Math.PI,
    turnLoses: 0.8,
};

/** Passing someone closely without touching them. */
export const CLOSE_CALL = {
    /** The widest gap between the two bodies, in meters, and the meters a second it adds. */
    gap: 0.4,
    adds: 0.3,
    /** Only at more than this share of the top speed. */
    fromShare: 0.5,
    /** The same person can't give another this soon, nor for this long after being touched. */
    again: 3,
    touched: 1,
    /** Going past each other more slowly than this is walking side by side. */
    passing: 1.5,
};

/** Turning, on the move and on the spot. */
export const TURN = {
    /** The fastest turn, in radians a second, and how quickly it gets there. */
    fastest: 11,
    snap: 170,
    /** How closely it follows what's left of the turn, so that it ends without going past. */
    gain: 17,
    /** Big turns are taken slower, so that turning right round doesn't swing out wide: the share of speed lost, and over which angles. */
    slowerBy: 0.6,
    slowerFrom: 1.6,
    slowerTo: 2.8,
    /** Turning by more than this could go either way round. They go on the way they're turning, or else by way of where the camera faces. */
    eitherWay: 2.8,
};

/** What counts as asking for something. */
export const STEER = {
    /** Leaning less than this is standing still. */
    deadZone: 0.05,
    /** Asking for a direction this different counts as a new one, and a thumb that moves less than the second is being held still. */
    newDirection: 0.35,
    heldStill: 0.08,
};

/** How far a thumb is pushed, from 0 to 1, and what that keeps them to. In between it's smooth. */
export const THUMB = {
    /** A light push, from and to: a normal walk. Less is slower. */
    walks: [0.2, 0.35],
    /** About halfway: a slow jog. */
    jogs: [0.45, 0.55],
    /** From here on nothing holds them back. */
    free: 0.75,
} as const;

/** The player and solid things. */
export const OBSTACLES = {
    radius: 0.25,
    /** The room they need turned sideways, in between two things. */
    sideways: 0.2,
    /** They feel for walls this far ahead, and for solid things this close. */
    wall: 0.3,
    wallExtra: 0.02,
    touch: 0.16,
    /** With less than `blocked` of the way left open they stop. Up to `clear` they slide, at this share of their speed or more. */
    blocked: 0.34,
    clear: 0.995,
    slideSpeed: 0.65,
    /** They slow down for what's straight ahead so as to stop this far from it. */
    stopAway: { solid: 0.12, wall: 0.28 },
    /** Overlapping by more than this counts as stuck, and the step is taken back. */
    stuck: 0.02,
    /** How much at a time someone stuck is moved free. */
    unstick: 0.012,
};

/** Being held up by someone standing there. */
export const HELD_UP = {
    /** Falling short of their own speed by more than this, and this share of it, they slow to little more than what they make. */
    by: 0.25,
    byShare: 0.13,
    allowed: 0.1,
    ease: 14,
    /** How quickly they pick up again. */
    recover: 14,
    /** Slower than this, they stop as if at a wall. */
    stopsAt: 1,
};

/** How hard two people meet, by how fast they close, in meters a second. Softer than a bump is only a brush. */
export const CLOSING = { any: 0.22, bump: 1.5, hard: 4 };

/** The strengths of a bump. */
export type Strength = 'brush' | 'bump' | 'hard';

/** What it does to the player: the share of momentum they keep, and how long they stumble, with what share of their speed and turning. */
export const PLAYER_BUMPED: Record<Strength, { keeps: number; stumblesFor: number; speed: number; turning: number }> = {
    brush: { keeps: 0.9, stumblesFor: 0.05, speed: 0.9, turning: 1 },
    bump: { keeps: 0.6, stumblesFor: 0.2, speed: 0.7, turning: 0.7 },
    hard: { keeps: 0.25, stumblesFor: 0.4, speed: 0.5, turning: 0.5 },
};

/** Getting past someone who is in the way. Nobody holds the player up. */
export const SQUEEZE = {
    /** Only people this near can be moved. */
    near: 2.2,
    /** Two bodies touch from where they reach, and this much further, so that they don't come and go. */
    touching: 0.03,
    /** Someone the player has slowed for counts as touched until they're this much further, so that the player doesn't surge. */
    letsGo: 0.12,
    /** How near the player gets to someone while they give way, and if they can't, as a share of how far the two reach. */
    closest: 0.86,
    least: 0.76,
    /** How near two people are pushed to each other. */
    apart: 0.42,
    /** How fast someone in the way steps to the side, in meters a second, and more slowly when the player only follows them. */
    aside: 1.5,
    asideFollowed: 0.5,
    /** The fastest anyone is moved, and how fast the player goes round someone who can't be. */
    fastest: 3.2,
    round: 1.3,
    /** Nearer the middle of the player's way than this, they go where there's more room, if it's this much more, as far as they look. */
    middle: 0.12,
    more: 0.15,
    looks: 1.2,
    /** This much of the way they are must be ahead for them to slow the player. */
    straightAhead: 0.6,
    /** They stay out of the way for this long, in seconds. */
    givesWayFor: 0.6,
    rounds: 4,
};

/** "Coming through!" */
export const SHOUT = {
    /** How far ahead people hear it, and how far to each side: beside the player, and at the end of that. */
    reach: 8,
    aside: [1, 2.5] as [number, number],
    /** Seconds until the next one. */
    recharge: 4,
    /** How long the player holds up a hand. */
    hand: 0.8,
    /** How often someone who makes way says something, how many do at most, and how long after they begin to move. */
    answersChance: 0.3,
    mostAnswers: 2,
    answersAfter: 0.25,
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
    /** Someone right in front is shoved this much to the side for each bit of straight on. */
    aside: 1.2,
    /** How much of their own push the player gets: to the side, going past, or back, when standing. */
    playerAside: 0.5,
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
export const GIRTH = { least: 0.2, byWidth: 0.052, heavy: 1.6, sideways: 0.8 };

/** How a shove wears off, and when it's over. */
export const SHOVED = { fade: 3.4, over: 0.03 };

/** How the camera follows. */
export const FOLLOW = {
    /** It swings round only while they walk faster than this. */
    from: 0.4,
    /** How fast it swings round behind them, in radians a second. */
    swing: 1.5,
    /** It leaves a direction this near its own alone, and swings at its fastest from the second on. */
    behind: 0.08,
    fullAt: 0.9,
    /** It starts only once they've kept to one side for this long, in seconds, so that stepping round someone doesn't move it. */
    waits: 0.2,
    fullAfter: 0.55,
    /** This nearly toward it, it keeps swinging the way it was. */
    eitherWay: 2.6,
    ease: 9,
    /** How many meters it pulls back by at top speed, and how quickly. */
    pullBack: 0.9,
    pullEase: 1.6,
    shakeFade: 7,
    /** The crowd's surroundings are centered this far ahead of the player. */
    crowdAhead: 20,
};
