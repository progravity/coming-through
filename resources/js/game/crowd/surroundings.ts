// The stretch of path around the player where the crowd is. People are never made or removed as the player goes along: whoever
// falls behind one end is moved to the other.
import { clamp } from '../shared/math.ts';
import { SURROUNDINGS } from './tuning.ts';

const { round } = Math;
const { length, restingCenter } = SURROUNDINGS;

/** How fast its middle may move, in meters a second. */
const FASTEST = 26;

export class Surroundings {
    /** Its middle, along z. */
    center = restingCenter;
    /** Where that is when nobody is playing. */
    readonly resting = restingCenter;

    /** The same way along the path, but by the shorter way round. */
    shortest(distance: number): number {
        return distance - length * round(distance / length);
    }

    /** Where someone at z is, once they've been moved to be within it. */
    wrap(z: number): number {
        return this.center + this.shortest(z - this.center);
    }

    /** Goes along with the player. */
    follow(z: number, dt: number): void {
        this.center += clamp(z - this.center, -dt * FASTEST, dt * FASTEST);
    }

    rest(): void {
        this.center = this.resting;
    }
}
