// The roller coaster's track, and how fast its train goes round.
import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp } from '../../shared/math.ts';

const { floor, max, min, sqrt } = Math;

export const UP = new Vector3(0, 1, 0);

export const TRACK = new CatmullRomCurve3([
    [-17, 2.2, 8], [-8, 2.0, 10], [2, 2.4, 9.5], [9, 6.5, 8.4], [14.5, 13.5, 4.5], [16.5, 16, -2], [13, 11.5, -7.5], [6.5, 3.4, -8.6],
    [-0.5, 6.8, -6], [-5.5, 11.2, -3.5], [-10.5, 7.2, -4.2], [-13.5, 3, -8.4], [-18, 5.6, -7.6], [-20.5, 7.6, -1], [-20, 4.2, 5],
].map(([x, y, z]) => new Vector3(x, y, z)), true, 'catmullrom', 0.5);

/** Which way is sideways at a point of the track, leaning into the turn. `ahead` is the way it goes a little further on. */
export function sideways(direction: Vector3, ahead: Vector3): Vector3 {
    const bank = clamp(direction.clone().cross(ahead).y * 5.5, -0.75, 0.75);
    return UP.clone().cross(direction).normalize().applyAxisAngle(direction, -bank);
}

/** Seconds between entries in the timetable. */
const TICK = 0.1;

interface Timetable {
    length: number;
    /** How far round the front of the train is at each tick, from 0 to 1. */
    places: number[];
}

let timetable: Timetable | null = null;

/** The first time round, works out where the train is at every moment. It's the same for every coaster. */
function getTimetable(): Timetable {
    if (timetable) { return timetable; }
    const length = TRACK.getLength();
    const places = [0];
    let at = 0;
    while (at < 1) {
        const { y } = TRACK.getPointAt(at % 1);
        const climb = TRACK.getTangentAt(at % 1).y;
        // a chain pulls it up the big hill; after that it's faster the lower it is, as if it had fallen from 16.8 meters
        const onChain = climb > 0.12 && y < 15.6 && at < 0.42;
        const speed = onChain ? 4.2 : max(3.4, sqrt(max(0, 2 * 7.2 * (16.8 - y))));
        at += speed * TICK / length;
        places.push(min(1, at));
    }
    timetable = { length, places };
    return timetable;
}

/** How far round the track something is, from 0 to 1, when it's `behind` meters behind the front of the train. */
export function trainAt(time: number, behind: number): number {
    const { length, places } = getTimetable();
    const lap = (places.length - 1) * TICK;
    const tick = ((time % lap) + lap) % lap / TICK;
    const last = floor(tick);
    const front = lerp(places[last], places[min(places.length - 1, last + 1)], tick - last);
    return ((front - behind / length) % 1 + 1) % 1;
}
