// Every number that shapes how the crowd behaves, in meters, seconds and radians unless it says otherwise. How the player
// handles, and how hard bumps are, is in player/tuning.ts.

/** The stretch of path that people walk on. It goes along with the player, and whoever leaves one end comes back in at the other. */
export const SURROUNDINGS = {
    length: 60,
    /** Its middle when nobody is playing. */
    restingCenter: -15,
    /** Parties this far from its middle don't begin a stop, since they're about to be moved. */
    noStopsBeyond: 26,
    /** How fast it can keep up with the player, and with the way they look as the camera swings right round, in meters a second. */
    fastest: 60,
};

/** How far from the middle of the path things may be, to either side. */
export const PATH = {
    /** Nobody in the crowd gets further out than this, wherever they're pushed. */
    edge: 5.95,
    shovedEdge: 5.9,
    /** Where people start, and where they may choose to stand. */
    startEdge: 5.6,
    standingEdge: 5.4,
    /** Where parties walk. */
    partyEdge: 5.3,
    /** The lanes parties are given to begin with. Each person in one brings it in further. */
    firstLane: 5.2,
    lanePerPerson: 0.3,
    /** The lanes they take after a stop. */
    laneEdge: 5,
};

/** People arrive this far to each side, and this much larger or smaller than they were built. */
export const ARRIVAL = { aside: 5.4, smallest: 0.97, sizeRange: 0.06 };

/** The share of parties with no more than this many people. The rest have four. */
export const PARTY_SIZES = { one: 0.42, two: 0.8, three: 0.93 };

/** Where people walk in their party: side by side, a little staggered. Four walk in two rows. */
export const FORMATION = {
    apart: 0.76,
    stagger: 0.1,
    four: { aside: 0.4, ahead: 0.5 },
};

export const PARTY = {
    /** Together, people go a little slower than they would alone. */
    togetherPace: 0.93,
    /** The first stop comes after this long, and up to `firstStopRange` longer. */
    firstStop: 3,
    firstStopRange: 26,
    /** How long they walk between stops. */
    walkFor: [16, 48],
    speedUp: 1.1,
    slowDown: 1.4,
    /** They wait for whoever is behind: full speed until someone is half a meter back, and never slower than this share of it. */
    waitFrom: 1.5,
    slowestWait: 0.35,
    /** Nobody walks in a perfectly straight line. */
    wander: 0.3,
    wanderPerMeter: 0.17,
    /** How sharply they move over to where they want to be, and the most they do, in meters a second. */
    moveOver: 0.5,
    fastestMoveOver: 0.6,
    /** Slower than this, they move over less. */
    fullMoveOverSpeed: 0.6,
    /** How quickly they forget having moved over for something. */
    forgetAside: 1.2,
} as const;

/** How a party steers around solid things. */
export const PARTY_SOLIDS = { look: 7, behind: 0.8, room: 0.3, roomPerPerson: 0.24, extra: 0.2, push: 2.6, most: 2.2 };

/** How a party steers around others who have stopped. */
export const PARTY_STOPPED = {
    look: 5.5,
    behind: 0.6,
    room: 0.75,
    aroundOne: 0.1,
    aroundSeveral: 0.55,
    roomPerPerson: 0.18,
    extra: 0.15,
    push: 3.2,
    most: 2.4,
    /** This close to the edge, there is only one way round. */
    noWayRound: 4.6,
};

/** Coming to a stop. */
export const STOP = {
    /** How often a party pulls over to the edge first, and how far out that is. Otherwise it stops where it is. */
    pullOverChance: 0.66,
    pullOverTo: [3.6, 4.7],
    /** The longest it takes to get there, and how near is near enough. */
    pullOverFor: 7,
    closeEnough: 0.35,
    aloneFor: [5, 15],
    togetherFor: [9, 26],
    /** What a group does: chats, or looks at a sight together, or each their own thing. */
    chatChance: 0.68,
    sightChance: 0.55,
    /** After it, they go back toward the lane they had, give or take a little. */
    laneKept: 0.8,
    laneChange: 0.8,
} as const;

/** How people stand once they've stopped. */
export const STANDING = {
    /** The space each needs from solid things. */
    alone: 0.4,
    inChat: 0.36,
    /** The space a whole party's middle needs. */
    party: 0.95,
    /** Two people chat at an open angle. More stand in a ring, which grows with each of them. */
    pairAngle: 2.35,
    pairRadius: 0.52,
    ringRadius: 0.6,
    ringPerPerson: 0.05,
    /** Someone alone turns away from the way they were going half of the time, by up to this much. */
    turnAwayChance: 0.5,
    turnAway: 1.2,
    ownThingTurn: 0.5,
    /** Looking at a sight, they don't all face it exactly. */
    sightTurn: 0.12,
};

/** Something to look at in the distance. It's usually across the path, and sometimes nearly straight on. */
export const SIGHT = { away: 14, acrossChance: 0.65, across: [0.5, 1.5], ahead: 0.8, pitch: -0.03, mostPointed: 1.2, stopPointing: 4 } as const;

/** Talking, with someone taking turns. */
export const TALK = {
    turnFor: [1.8, 5.5],
    nobodyChance: 0.16,
    /** How often people change what their hands do. */
    gestureFor: [1.6, 4.5],
    gestureChance: { standing: 0.75, walking: 0.4 },
    /** A listener rests their hands, or keeps them as they are up to the second, or else lets them hang. */
    restChance: 0.3,
    keepChance: 0.5,
    /** How often people look at whoever they walk with, from -1 for always to 1 for never. */
    glance: { talking: -0.1, listening: 0.35 },
    glanceRate: 0.9,
    /** While walking they turn their head only this share of the way. */
    glanceTurn: 0.8,
    glancePitch: 0.02,
    /** How quickly someone moves on to look at another of the party. */
    lookRoundRate: 0.37,
    nod: { size: 0.09, rate: 7, spellRate: 0.8, spellsApart: 3, spellAbove: 0.72 },
} as const;

/** How someone walks with their party. */
export const WALKING = {
    /** How hard they try to catch up with their place in it, and the fastest they go. */
    catchUp: 0.9,
    fastest: 1.95,
    speedUp: 1.15,
    slowDown: 1.6,
    /** How sharply they move to their lane, and the most they do, in meters a second. */
    toLane: 0.9,
    fastestAside: 0.62,
    asideEase: 2.6,
    /** Slower than this, they move aside less. */
    fullAsideSpeed: 0.5,
    /** They face where they're going, as if at least this fast. */
    facingSpeed: 0.5,
    /** Someone facing well away from where they're going slows down to turn. */
    turnedAway: 0.8,
    turnedAwaySpeed: 0.6,
};

/** How someone standing shuffles to their spot. */
export const SHUFFLING = { fastest: 0.62, rate: 1.6, arrived: 0.06, still: 0.03, speedUp: 1.2, slowDown: 1.8, ease: 5, faceSpotBeyond: 0.55, settle: 0.8, staggered: 0.85, staggeredFor: 0.9 };

/** How quickly people turn round, in radians a second. */
export const TURNING = { walking: 1.7, standing: 2.1, rate: 5, ease: 9, footsRate: 4, footsFastest: 1.9 };

/** Stepping around strangers. */
export const STRANGERS = {
    /** How far ahead, behind and to each side they notice someone. */
    ahead: 2.8,
    behind: 0.5,
    aside: 0.95,
    /** Closing at more than this, or this near, they step aside. */
    closing: 0.1,
    near: 0.7,
    push: 0.8,
    /** The rest of the party moves over with them. */
    partyPush: 1.1,
    mostPartyPush: 1.6,
    /** Straight behind someone this near, they slow to match them. */
    follow: { ahead: 1, aside: 0.5, speed: 0.9, pastStanding: 0.35 },
    /** Passing shoulder to shoulder. */
    beside: { aside: 0.8, push: 0.8 },
};

/** Keeping apart from others of the same party. */
export const OWN_PARTY = { aside: 0.5, ahead: 0.45, push: 1.4 };

/** Stepping around the player, unless they're looking at a phone. */
export const AROUND_PLAYER = { ahead: 3.6, behind: 0.2, aside: 0.8, mostUrgent: 2.4, push: 0.85, slow: { ahead: 1.1, aside: 0.45, speed: 0.7 } };

/** People this near each other ease apart, whoever they are. */
export const PERSONAL_SPACE = { near: 0.46, push: 2.6, sameSpot: 0.02, least: 0.12, forced: 0.5 };

/** Stepping around solid things. */
export const PERSON_SOLIDS = { look: 3.4, behind: 0.35, room: 0.42, straightOn: 0.12, extra: 0.25, reach: 3.6, push: 0.8 };

/** Never through solid things, and never put down in one: the space a walking body needs, and how fast it's moved out of one, in meters a second. */
export const SOLID_BODY = { radius: 0.25, pushOut: 1.6 };

/** Out near the railings, someone caught behind something solid is moved toward the middle this much at a time. */
export const RAILING_SIDE = { from: 4.9, further: 0.02, step: 0.03 };

/** How the measured speed follows the real one, and when to say someone is being held up. */
export const MEASURED_SPEED = { ease: 12, most: 3, heldUpBy: 0.12 };

/** How long after a bump someone is still too surprised to see the player coming. */
export const SURPRISED_FOR = 0.5;

/** How quickly a shove wears off, and when it's over. */
export const SHOVE = {
    fade: 3.4,
    over: 0.04,
    /** Their feet go as if they walked at least this fast, until they've caught up. */
    stepsAt: 2.6,
};

/** How far round someone who was bumped looks after the player. */
export const LOOK_ROUND = { most: 2.6, pitch: -0.02, handsAfter: 0.5 };

/** Looking round after the player, who only just missed them. */
export const LOOK_AFTER = {
    /** Whether anyone does, from 0 to 1, so that it can be tried without. */
    on: 1,
    /** Only when the player is running, in meters a second. */
    fromSpeed: 3.25,
    lookFor: 1.1,
    /** Someone on a phone looks up this much later, if they do at all. */
    late: 0.6,
    lateChance: 0.5,
    speaksChance: 0.25,
    speaksAfter: 0.25,
    /** How far round the head and shoulders go between them, and the shoulders' part of it. */
    head: 1.6,
    shoulders: 0.45,
    /** Further round than straight behind by this much is still looking behind. */
    pastBehind: 0.6,
};

/** Stepping aside when the player shouts. */
export const ASIDE = {
    /** How far from the middle of the player's way is clear of it, and the least that anyone moves. */
    clear: 0.95,
    least: 0.35,
    /** This near the middle, either side will do, unless one has this much more room. */
    middle: 0.15,
    more: 0.3,
    /** Nearer than this and with no more room, they turn sideways. */
    narrow: 0.75,
    /** How far to each side they look for room, and the room they keep to solid things and to others. */
    looks: 1.8,
    fromSolids: 0.05,
    fromOthers: 0.5,
    /** Seconds before they do anything: right beside the player, and at the far end of the reach. Someone facing away takes longer. */
    reactsIn: [0.15, 0.4] as [number, number],
    facesAway: 1.75,
    behindLater: 0.2,
    /** The fastest they step, for a player at top speed. For one who's only setting off it's this share of that. */
    fastest: 2.2,
    calm: 0.55,
    speedsUp: 9,
    slowsDown: 6,
    ease: 11,
    carriesOn: 0.09,
    arrived: 0.04,
    /** Their feet go as if they walked at least this fast, and to bring them together once they're there, this fast for this long. */
    stepsAt: 3,
    settlesAt: 2.4,
    settlesFor: 0.4,
    /** How far round they turn toward where they step. */
    turns: 0.6,
    /** They stand there for this long, and up to `standForRange` more, and then until the player is this far past, but no longer than `longest`. */
    standFor: 0.5,
    standForRange: 0.6,
    passed: 0.3,
    longest: 2,
};

/** How near the player people may be when the player joins, and how far they're moved. */
export const MAKE_ROOM = { within: 2.2, move: 2 };
