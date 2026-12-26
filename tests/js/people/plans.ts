// Has the player do something planned, from a steady walk or run, while their body is watched.
import type { BodyTypeName } from '../../../resources/js/game/people/body-types.ts';
import { SPEED } from '../../../resources/js/game/player/tuning.ts';
import { Played } from './played.ts';
import { Watch, type Worst } from './watch.ts';

const { max } = Math;

export const TYPES: BodyTypeName[] = ['average', 'big', 'petite', 'plus'];
/** Seconds at a steady speed first. */
const FIRST = 1.2;

export type Keys = string[];
/** What's held down, from when. */
export type Plan = [from: number, keys: Keys][];

/** `moment` is how many frames into a stride to begin. */
export function play(type: BodyTypeName, speed: number, plan: Plan, seconds: number, moment: number, every = 1 / 60): { played: Played; worst: Worst } {
    const played = new Played({ type, every }).at(speed);
    if (speed) { played.press('KeyW'); }
    const { player } = played;
    // kept to that speed, which would build otherwise
    const steady = () => { player.momentum = max(0, speed - SPEED.starting); };
    played.frames(FIRST + moment / 60, steady);
    steady();
    const { actor } = played;
    const watch = new Watch({ joint: (name) => played.joint(name), place: () => actor.mesh.position, hipsHeight: actor.legs.hipsHeight }, every);
    let steps = 0;
    for (let i = 0; i < seconds / every; i++) {
        watch.see(played.frame(() => {
            played.press(...plan.findLast(([at]) => steps / 60 >= at)![1]);
            steps++;
        }));
    }
    return { played, worst: watch.worst };
}
