// What the panel at /play?tune=1 can adjust: which numbers in player/tuning.ts, how far each may go, and how it's written. The game
// reads those numbers at every step, so a change counts at once.
import { CLOSE_CALL, FOLLOW, MOMENTUM, POWER_WALK, SPEED, TURN } from '../player/tuning.ts';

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
            ...valuesIn('SPEED', SPEED, [['starting', 'Starting speed', 'm/s', 1, 4, 0.1], ['top', 'Top speed', 'm/s', 4, 8, 0.1]]),
            ...valuesIn('MOMENTUM', MOMENTUM, [['buildsIn', 'Time to top speed', 's', 1, 15, 0.5]]),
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
        title: 'Close calls',
        values: valuesIn('CLOSE_CALL', CLOSE_CALL, [['gap', 'Widest gap', 'm', 0.05, 1, 0.05], ['adds', 'Adds', 'm/s', 0, 1, 0.05]]),
    },
    {
        title: 'Look',
        values: [
            ...valuesIn('POWER_WALK', POWER_WALK, [['shows', 'Power walk', '%', 0, 1.5, 0.05]]),
            ...valuesIn('FOLLOW', FOLLOW, [['pullBack', 'Camera pulls back', 'm', 0, 3, 0.1], ['swing', 'Camera swings', 'rad/s', 0, 4, 0.1]]),
        ],
    },
];

export const VALUES: TunedValue[] = GROUPS.flatMap(({ values }) => values);

/** Sliders add up steps, which leaves things like 2.6000000000000001. */
const tidy = (value: number): number => Number(value.toFixed(3));

/** With as many decimals as its steps have, so that it doesn't change width while it's dragged. */
export function describeValue({ step, unit }: TunedValue, value: number): string {
    if (unit === '%') { return `${Math.round(value * 100)}%`; }
    const decimals = (String(step).split('.')[1] ?? '').length;
    return `${value.toFixed(decimals)} ${unit}`;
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
