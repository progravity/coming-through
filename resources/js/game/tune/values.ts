// What the panel at /play?tune=1 can adjust: which numbers in player/tuning.ts and crowd/tuning.ts, how far each may go, and how it's written. The game
// reads those numbers at every step, so a change counts at once.
import { ASIDE, LOOK_AFTER } from '../crowd/tuning.ts';
import { CLOSE_CALL, FOLLOW, MOMENTUM, PLAYER_BUMPED, SHOUT, SPEED, TURN } from '../player/tuning.ts';

export interface TunedValue {
    /** As it's called in the tuning file. */
    name: string;
    label: string;
    unit: string;
    least: number;
    most: number;
    step: number;
    /** What it is without any adjusting. */
    usual: number;
    get(): number;
    set(value: number): void;
}

/** In place of a unit, for something that's only on or off: 1 or 0. */
export const ON_OR_OFF = 'on or off';

/** A name, what it's for, and the lowest and highest it goes, in steps of. */
type Entry<Numbers> = [key: keyof Numbers & string, label: string, unit: string, least: number, most: number, step: number];

function valuesIn<Numbers extends object>(name: string, numbers: Numbers, entries: Entry<Numbers>[]): TunedValue[] {
    return entries.map(([key, label, unit, least, most, step]) => ({
        name: `${name}.${key}`,
        label,
        unit,
        least,
        most,
        step,
        usual: numbers[key] as number,
        get: () => numbers[key] as number,
        set: (value) => { (numbers as Record<string, number>)[key] = value; },
    }));
}

export const GROUPS: { title: string; values: TunedValue[] }[] = [
    {
        title: 'Speed',
        values: [
            ...valuesIn('SPEED', SPEED, [['starting', 'Starting speed', 'm/s', 1, 2.4, 0.1]]),
            ...valuesIn('MOMENTUM', MOMENTUM, [['jogsIn', 'Time to a slow jog', 's', 0.2, 3, 0.1]]),
            ...valuesIn('SPEED', SPEED, [['top', 'Top speed', 'm/s', 4, 8, 0.1]]),
            ...valuesIn('MOMENTUM', MOMENTUM, [['buildsIn', 'Time to top speed', 's', 4, 15, 0.5]]),
        ],
    },
    {
        title: 'Handling',
        values: [
            ...valuesIn('TURN', TURN, [['fastest', 'Turning', 'rad/s', 2, 20, 0.5]]),
            ...valuesIn('SPEED', SPEED, [['speedUp', 'Starting', 'm/s²', 4, 40, 1], ['slowDown', 'Stopping', 'm/s²', 4, 40, 1]]),
        ],
    },
    {
        title: 'Shout',
        values: [
            ...valuesIn('SHOUT', SHOUT, [['reach', 'Reaches', 'm', 2, 16, 0.5], ['recharge', 'Recharges in', 's', 0.5, 10, 0.5]]),
            ...valuesIn('ASIDE', ASIDE, [['fastest', 'People move aside at', 'm/s', 1, 4, 0.1]]),
        ],
    },
    {
        title: 'Momentum kept',
        values: [
            ...valuesIn('PLAYER_BUMPED.brush', PLAYER_BUMPED.brush, [['keeps', 'After a brush', '', 0, 1, 0.05]]),
            ...valuesIn('PLAYER_BUMPED.bump', PLAYER_BUMPED.bump, [['keeps', 'After a bump', '', 0, 1, 0.05]]),
            ...valuesIn('PLAYER_BUMPED.hard', PLAYER_BUMPED.hard, [['keeps', 'After a hard bump', '', 0, 1, 0.05]]),
        ],
    },
    {
        title: 'Close calls',
        values: [
            ...valuesIn('CLOSE_CALL', CLOSE_CALL, [['gap', 'Widest gap', 'm', 0.05, 1, 0.05], ['adds', 'Adds', 'm/s', 0, 1, 0.05]]),
            ...valuesIn('LOOK_AFTER', LOOK_AFTER, [['on', 'They look round', ON_OR_OFF, 0, 1, 1]]),
        ],
    },
    {
        title: 'Camera',
        values: valuesIn('FOLLOW', FOLLOW, [['pullBack', 'Pulls back', 'm', 0, 3, 0.1], ['swing', 'Swings', 'rad/s', 0, 4, 0.1]]),
    },
];

export const VALUES: TunedValue[] = GROUPS.flatMap(({ values }) => values);

/** Sliders add up steps, which leaves things like 2.6000000000000001. */
const tidy = (value: number): number => Number(value.toFixed(3));

/** With as many decimals as its steps have, so that it doesn't change width while it's dragged. */
export function describeValue({ step, unit }: TunedValue, value: number): string {
    if (unit === ON_OR_OFF) { return value ? 'on' : 'off'; }
    const decimals = (String(step).split('.')[1] ?? '').length;
    return `${value.toFixed(decimals)} ${unit}`.trimEnd();
}

/** Sets a value to somewhere within its limits. */
export function adjust(value: TunedValue, to: number): void {
    value.set(tidy(Math.min(value.most, Math.max(value.least, to))));
}

export function resetAll(): void {
    for (const value of VALUES) { value.set(value.usual); }
}

/** Every value as plain text, to paste somewhere else. `run` says which run it was. */
export function valuesAsText(run: string): string {
    const lines = VALUES.map((value) => {
        const now = value.get();
        const was = now === value.usual ? '' : `  (was ${describeValue(value, value.usual)})`;
        return `${value.name} = ${tidy(now)}  // ${value.label}, ${describeValue(value, now)}${was}`;
    });
    return [`Coming Through! ${run}`, ...lines].join('\n');
}
