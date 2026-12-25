// What an object in the park is. Everything faces +z and stands on y = 0, measured in meters.
import type { Object3D } from 'three';
import type { Random } from '../shared/seeded-random.ts';
import type { ShapeKit } from './shape-kit.ts';

export interface ParkObject {
    /** What the Places view calls it. */
    name: string;
    /** Makes its shape. Objects that vary draw what they need from `random`. */
    build(kit: ShapeKit, random: Random): void;
    /** The pieces that move by themselves. */
    moving?: MovingPart[];
    /** How far from the middle, and how high, its moving pieces reach, so that the Places view can fit them in. */
    reach?: { radius?: number; height?: number };
}

/** Several copies of one shape that move, such as the cars of a ride. */
export interface MovingPart {
    copies: number;
    /** A color for each copy, starting again when they run out. It goes on white areas. */
    colors: readonly string[];
    build(kit: ShapeKit): void;
    /** Puts one copy where it is at a time in seconds. `copy` starts at the middle of the object, unturned. */
    place(i: number, time: number, copy: Object3D): void;
}
