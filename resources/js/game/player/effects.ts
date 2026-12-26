// What affects the player for a while, and then wears off. Each effect has a name, and there's never more than one of a name: the same
// thing happening again makes it last, and never makes it stronger than either was. For now there's only stumbling after a bump.
import { SPEED } from './tuning.ts';

const { max, min } = Math;

export interface Effect {
    name: 'stumble';
    /** Seconds until it has worn off. */
    left: number;
    /** The share of their speed, and of how fast they turn, that it leaves them. */
    speed: number;
    turning: number;
}

interface Affected {
    effects: Effect[];
}

export function affect({ effects }: Affected, effect: Effect): void {
    const already = effects.find(({ name }) => name === effect.name);
    if (!already) {
        effects.push({ ...effect });
        return;
    }
    already.left = max(already.left, effect.left);
    already.speed = min(already.speed, effect.speed);
    already.turning = min(already.turning, effect.turning);
}

export function wearOff(player: Affected, dt: number): void {
    if (!player.effects.length) { return; }
    for (const effect of player.effects) { effect.left -= dt; }
    // what's left of a step's rounding isn't another step
    player.effects = player.effects.filter(({ left }) => left > dt / 2);
}

export const isStumbling = ({ effects }: Affected): boolean => effects.some(({ name }) => name === 'stumble');

/** How fast they can go under everything that affects them, when they'd go at `speed`. Nothing takes them below a normal walk that they weren't below already. */
export const speedUnder = ({ effects }: Affected, speed: number): number => (
    max(min(speed, SPEED.starting), effects.reduce((left, effect) => left * effect.speed, speed))
);

export const turningUnder = ({ effects }: Affected): number => effects.reduce((share, { turning }) => share * turning, 1);
