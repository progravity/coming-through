// What stands along the edge of the path, and how much of the edge it needs.
import type { ParkObject } from '../park-object.ts';

export interface EdgeFixture extends ParkObject {
    /** Meters from the middle of the path. */
    out: number;
    /** Half the length of edge it keeps to itself. */
    room: number;
    /** The circles people walk around. */
    solid: SolidPart[];
}

export interface SolidPart {
    /** Meters from the middle of the path. */
    out: number;
    /** Further along the path than the middle of the object. */
    along: number;
    radius: number;
}

/** One circle in the middle. */
export const oneCircle = (out: number, radius: number): SolidPart[] => [{ out, along: 0, radius }];

/** Three circles in a row, for something long. */
export const threeCircles = (out: number, radius: number): SolidPart[] => [-0.55, 0, 0.55].map((along) => ({ out, along, radius }));
