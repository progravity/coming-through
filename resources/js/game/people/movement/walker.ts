// Someone who walks: a built person on bones, with a way of walking of their own. The crowd and the player tell them where
// to go through the fields below; what else they keep about someone is their own business, and stays in crowd/, player/ and stage/.
import type { Material } from 'three';
import type { Random } from '../../shared/seeded-random.ts';
import type { Person } from '../person.ts';
import { makeRig, type Rig } from '../rig.ts';
import type { Side } from '../skeleton.ts';
import type { BodyGuide } from './body-guide.ts';
import { newHold, type Arms, type Hold } from './gesturing.ts';
import { measureLegs, type Legs } from './legs.ts';
import type { Motion } from './motion.ts';
import { rollStyle, type Style } from './walks.ts';

/** Where someone will be, from where they are now, and the way they'll face. */
export interface Ahead {
    x: number;
    z: number;
    h: number;
}

/** A push from someone else. */
export interface Shove {
    /** Its direction in the park, at length 1. */
    x: number;
    z: number;
    /** How hard, and which way it spins them: above 0 is to the left. */
    k: number;
    twist: number;
}

/** Where the eyes go. Anything left out is up to them. */
export interface Gaze {
    /** To the left of straight ahead, and down, in radians. */
    yaw?: number;
    pitch?: number;
    /** A nod on top of that. */
    nod?: number;
    /** How much of it the shoulders do, for looking further round than the head goes. */
    shoulders?: number;
}

/** What the crowd, the player or a view tells someone. They're read and written on every step, and the movement recordings use them, so they keep their short names. */
interface Orders {
    /** The speed they're walking at, in meters a second. */
    v: number;
    /** The speed to step at instead, when they're shoved along or held up. */
    pv?: number;
    /** The speed they mean to get to, if anyone knows. Someone who runs then sets off at a run, instead of walking first. */
    vTo?: number;
    /** The way they face now, and the way they're turning to face. Neither is set for someone walking on the spot. */
    head?: number;
    headTo?: number;
    /** How fast they're turning, in radians a second. */
    spin: number;
    /** How fast they mean to go across the park, and how fast they really are, in meters a second. */
    wx?: number;
    wz?: number;
    rx?: number;
    rz?: number;
    /** How fast a shove is still pushing them. */
    kx?: number;
    kz?: number;
    /** A shove they haven't felt yet. */
    hit?: Shove | null;
    /** Where they'll be `seconds` from now, for their feet to land there. Without it they only follow `head`. */
    ahead?(seconds: number, out: Ahead): Ahead;
    /** Walks on the spot. */
    tread: boolean;
    /** Walks like the player: quicker steps, close to where the body points. */
    brisk?: boolean;
    /** Breaks into a run when they're going fast enough. Otherwise they walk, however fast that is. */
    runs?: boolean;
    /** Something is holding them up, so that their speed comes and goes. Someone who runs doesn't change to and fro with it. */
    heldUp?: boolean;
    /** Their detail level. Further off, they get a shorter run-up. */
    lod: number;
    /** How large they are against how they were built. */
    size: number;
    /** What each arm is doing, or nothing to let it swing. */
    act?: Arms | null;
    gaze?: Gaze | null;
    /** Where someone pointing points: to the left of straight ahead. */
    pointYaw?: number;
}

/** Moving someone needs everything about them but their painted texture. */
export type BuiltPerson = Omit<Person, 'tex'>;

export interface Walker extends Rig, Orders {
    body: BuiltPerson;
    style: Style;
    legs: Legs;
    /** How far the arms must hang out to clear the hips and clothes, in radians. */
    armNeed: number;
    /** Closes their eyes above 0.5. */
    blinkU: { value: number };
    /** Where in a step they start. */
    phase: number;
    /** Nobody has a motion until they're first seen. */
    motion?: Motion;
    /** How freely the hips can turn to each side before the legs would cross, 0 to 1. It outlasts a motion. */
    room: { left: number; right: number };

    /** Where they glance when nobody tells them, and the seconds until they glance somewhere else. */
    look: number;
    nod: number;
    lookIn: number;
    /** The nod as the head follows it. */
    nodNow: number;
    /** Seconds until they blink. */
    blink: number;

    hold: Record<Side, Hold>;
    /** Their landmarks, measured the first time they gesture. */
    guide?: BodyGuide;
    /** What's in their hands: 0 nothing, 1 a phone in the left, -1 in the right, 2 one held up in both. */
    prop: number;
}

/** Puts a person on their feet. The order of the rolls decides what everyone is like, so it must stay. */
export function makeWalker(body: BuiltPerson, inkMaterial: Material, random: Random): Walker {
    return {
        ...makeRig(body, inkMaterial),
        body,
        style: rollStyle(random, body.o),
        legs: measureLegs(body.bp),
        armNeed: body.armNeed,
        blinkU: body.mat.userData.blink,
        phase: random(),
        lookIn: random() * 3,
        blink: random() * 4,
        v: 0,
        spin: 0,
        tread: false,
        lod: 0,
        size: 1,
        room: { left: 1, right: 1 },
        look: 0,
        nod: 0,
        nodNow: 0,
        hold: { L: newHold(), R: newHold() },
        prop: 0,
    };
}
