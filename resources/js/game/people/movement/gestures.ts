// The gestures. Each says where the wrist should be on this person's own body, which way the palm and fingers point, and where
// the elbow goes. gesturing.ts then solves the arm to fit, so one description works for every build and outfit.
import { norm, type Vec3 } from '../../shared/vectors.ts';
import type { SideSign } from '../body.ts';
import type { BoneName } from '../skeleton.ts';
import type { BodyGuide } from './body-guide.ts';

const { sin } = Math;

export type GestureName = 'hips' | 'pocket' | 'phone' | 'tap' | 'photo' | 'strap' | 'bag' | 'watch' | 'shade' | 'point'
    | 'whatup' | 'rub' | 'palm' | 'talk';

interface Hand {
    /** What the People lab calls it, for the ones it offers. */
    name?: string;
    /** Which way the palm faces and the elbow goes. `side` is 1 for the left arm: +x is to the person's left. */
    palm(side: SideSign): Vec3;
    elbow(side: SideSign): Vec3;
    /** How far the fingers curl, in radians. */
    curl: number;
    /** Holds a phone: 1 in this hand, 2 up in both. */
    prop?: 1 | 2;
}

/** A hand held somewhere on the body. */
export interface HeldGesture extends Hand {
    far?: false;
    /** The bone it moves with, and where the wrist goes. */
    on: BoneName;
    at(guide: BodyGuide, side: SideSign): Vec3;
    fingers(side: SideSign, guide: BodyGuide): Vec3;
    /** How the wrist moves about, by the time. */
    move?(time: number, side: SideSign): Vec3;
}

/** An arm stretched out toward something. */
export interface FarGesture extends Hand {
    far: true;
}

export type Gesture = HeldGesture | FarGesture;

/** A direction, at length 1. */
const way = (x: number, y: number, z: number): Vec3 => norm([x, y, z]);

export const GESTURES: Record<GestureName, Gesture> = {
    hips: {
        name: 'Hands on hips',
        on: 'hips',
        at: (guide, s) => guide.beside(s, 1.78, 1.035, 0.03),
        fingers: (s) => way(-s * 0.3, -0.3, 0.9),
        palm: (s) => way(-s, -0.1, 0.2),
        elbow: (s) => way(s, -0.05, -0.55),
        curl: 0.1,
    },
    // a hoodie has one big pocket at the front
    pocket: {
        name: 'Hands in pockets',
        on: 'hips',
        at: (guide, s) => (guide.hoodie ? guide.beside(s, 0.62, 1.0, -0.006) : guide.pocket(s)),
        fingers: (s, guide) => (guide.hoodie ? way(-s * 0.85, -0.35, -0.25) : way(s * 0.04, -1, -0.06)),
        palm: (s) => way(-s * 0.8, 0, -0.6),
        elbow: (s) => way(s, -0.1, -0.42),
        curl: 0.15,
    },
    phone: {
        name: 'Phone',
        on: 'chest',
        at: (guide, s) => [s * 0.045, guide.heightOf(1.135), guide.front(1.16) + 0.17],
        fingers: (s) => way(-s * 0.3, 0.62, 0.7),
        palm: (s) => way(-s * 0.1, 0.62, -0.75),
        elbow: (s) => way(s * 0.55, -1, -0.25),
        curl: 0.55,
        prop: 1,
    },
    // the other hand, tapping at a phone in bursts
    tap: {
        on: 'chest',
        at: (guide, s) => [s * 0.075, guide.heightOf(1.16), guide.front(1.16) + 0.13],
        fingers: (s) => way(-s * 0.75, 0.3, 0.6),
        palm: (s) => way(-s * 0.3, -0.55, 0.6),
        elbow: (s) => way(s * 0.6, -1, -0.2),
        curl: 0.35,
        move: (t) => [0, 0.008 * sin(t * 9) * (sin(t * 1.3) > 0 ? 1 : 0), 0],
    },
    photo: {
        name: 'Taking a photo',
        on: 'chest',
        at: (guide, s) => [s * 0.098, guide.chin, guide.front(1.3) + 0.27],
        fingers: (s) => way(-s * 0.12, 0.97, 0.12),
        palm: (s) => way(-s, -0.05, -0.2),
        elbow: (s) => way(s * 0.7, -1, 0),
        curl: 0.32,
        prop: 2,
    },
    strap: {
        name: 'Holding straps',
        on: 'chest',
        at: (guide, s) => [s * (guide.strapX + 0.035), guide.heightOf(1.2), guide.front(1.27, s * 0.62) + 0.04],
        fingers: (s) => way(-s * 0.3, 0.95, 0.05),
        palm: (s) => way(-s * 0.55, 0.05, -0.85),
        elbow: (s) => way(s * 0.6, -1, -0.35),
        curl: 0.95,
    },
    // a crossbody bag hangs on the left, whichever hand rests on it
    bag: {
        on: 'hips',
        at: (guide) => [guide.beside(1, 1.45, 1.03, 0.05)[0], guide.heightOf(1.045), 0.03],
        fingers: (s) => way(-s * 0.1, -0.55, 0.85),
        palm: (s) => way(-s, -0.3, 0),
        elbow: (s) => way(s * 0.7, -0.1, -0.8),
        curl: 0.3,
    },
    watch: {
        on: 'chest',
        at: (guide, s) => [s * 0.035, guide.heightOf(1.2), guide.front(1.2) + 0.15],
        fingers: (s) => way(-s, 0.06, 0.2),
        palm: () => way(0, -0.8, -0.6),
        elbow: (s) => way(s * 0.8, -0.75, 0),
        curl: 0.5,
    },
    shade: {
        name: 'Shading eyes',
        on: 'head',
        at: (guide, s) => [s * 0.125, guide.chin + 0.152, 0.1],
        fingers: (s) => way(-s * 0.95, 0.12, 0.3),
        palm: () => way(0, -0.95, -0.25),
        elbow: (s) => way(s, -0.45, 0.25),
        curl: 0.02,
    },
    point: {
        name: 'Pointing',
        far: true,
        palm: (s) => way(-s, -0.2, 0),
        elbow: (s) => way(s * 0.5, -1, 0),
        curl: 0.12,
    },
    // palms up and out: what was that for?
    whatup: {
        on: 'chest',
        at: (guide, s) => [s * 0.37, guide.heightOf(1.12), guide.front(1.16) + 0.13],
        fingers: (s) => way(s * 0.5, 0.12, 0.85),
        palm: (s) => way(-s * 0.1, 1, 0.05),
        elbow: (s) => way(s * 0.4, -1, -0.45),
        curl: 0.12,
    },
    // rubbing the other shoulder
    rub: {
        on: 'chest',
        at: (guide, s) => [-s * 0.13, guide.heightOf(1.345), guide.front(1.34) + 0.075],
        fingers: (s) => way(-s, 0.3, -0.25),
        palm: (s) => way(-s * 0.2, -0.2, -1),
        elbow: (s) => way(s * 0.5, -1, 0.3),
        curl: 0.3,
    },
    // a hand held up: sorry
    palm: {
        on: 'chest',
        at: (guide, s) => [s * 0.17, guide.heightOf(1.25), guide.front(1.2) + 0.25],
        fingers: (s) => way(-s * 0.05, 1, 0.12),
        palm: () => way(0, -0.05, 1),
        elbow: (s) => way(s * 0.6, -1, -0.2),
        curl: 0.02,
    },
    talk: {
        name: 'Talking',
        on: 'chest',
        at: (guide, s) => [s * 0.2, guide.heightOf(1.13), guide.front(1.16) + 0.19],
        fingers: (s) => way(-s * 0.15, 0.28, 0.95),
        palm: (s) => way(-s * 0.65, 0.75, 0),
        elbow: (s) => way(s * 0.5, -1, -0.4),
        curl: 0.22,
        move: (t, s) => [
            0.05 * sin(t * 2.1 + s) + 0.02 * sin(t * 5.3),
            0.055 * sin(t * 2.9 + s * 2) + 0.03 * sin(t * 4.7),
            0.04 * sin(t * 2.4 + s),
        ],
    },
};
