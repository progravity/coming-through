// The graphics options, from docs/specs/graphics-options.md: the choices, the presets, and reading and saving what the
// player picked. Nothing here touches the page, so tests/js/options.test.ts can run it all. options-menu.ts is the menu,
// and stage/graphics.ts draws from `look`. The options only ever change what is drawn, never what the crowd or the player does.

export const PRESETS = ['automatic', 'low', 'medium', 'high'] as const;

/** Every option a preset sets, with its choices in the order the menu shows them. */
export const CHOICES = {
    shadows: ['off', 'simple', 'full'],
    sharpness: ['automatic', '1', '1.5', '2'],
    people: ['low', 'medium', 'high'],
    scenery: ['reduced', 'full'],
    surface: ['standard', 'fine'],
    outlines: ['off', 'on'],
} as const;

export type Preset = (typeof PRESETS)[number];
export type OptionKey = keyof typeof CHOICES;
export type Picks = { [K in OptionKey]: (typeof CHOICES)[K][number] };

/** What the options depend on: the screen's own sharpness, whether it is phone-sized, and whether it asks for less motion. */
export type Device = { sharpness: number; phone: boolean; reducedMotion: boolean };

/** What the player picked. `picks` is only there under Custom, and `shake` only once they have chosen it themselves. */
export type Saved = { preset: Preset | 'custom'; picks: Picks | null; shake: boolean | null; frameRate: boolean };

/** What the game draws from. A sharpness of null is Automatic: the screen's own, lowered while the game is slow. */
export type Look = Omit<Picks, 'sharpness' | 'outlines'> & { sharpness: number | null; outlines: boolean; shake: boolean; frameRate: boolean };

export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The browser's storage, or null where even asking for it is refused. */
export function browserStorage(): Store | null {
    try { return globalThis.localStorage ?? null; } catch { return null; }
}

const KEYS = Object.keys(CHOICES) as OptionKey[];
const SAVE_KEY = 'coming-through:options';
/** Raise this when saved choices stop meaning what they did. Older ones are then ignored. */
const VERSION = 1;

export function presetPicks(preset: Preset, device: Device): Picks {
    switch (preset) {
        case 'automatic':
            return { shadows: 'full', sharpness: 'automatic', people: 'high', scenery: 'full', surface: device.phone ? 'standard' : 'fine', outlines: 'off' };
        case 'low':
            return { shadows: 'simple', sharpness: '1', people: 'low', scenery: 'reduced', surface: 'standard', outlines: 'off' };
        case 'medium':
            return { shadows: 'full', sharpness: '1.5', people: 'medium', scenery: 'full', surface: 'fine', outlines: 'off' };
        case 'high':
            return { shadows: 'full', sharpness: '2', people: 'high', scenery: 'full', surface: 'fine', outlines: 'off' };
    }
}

/**
 * The sharpness choices worth offering on this screen. The last one is the screen's own when it falls between two
 * choices or under 1×, as on a 1.25× screen, so a preset asking for more always has somewhere to land.
 */
export function sharpnessChoices(device: Device): { value: Picks['sharpness']; ratio: number | null }[] {
    const offered: { value: Picks['sharpness']; ratio: number | null }[] = [{ value: 'automatic', ratio: null }];
    for (const value of CHOICES.sharpness) {
        if (value === 'automatic') { continue; }
        offered.push({ value, ratio: Math.min(Number(value), device.sharpness) });
        if (Number(value) >= device.sharpness) { break; }
    }
    return offered;
}

/** The offered choice that stands for a pick: itself, or the screen's own when the pick is sharper than that. */
export function fitSharpness(pick: Picks['sharpness'], device: Device): Picks['sharpness'] {
    const offered = sharpnessChoices(device);
    return offered.some((o) => o.value === pick) ? pick : offered[offered.length - 1].value;
}

const defaults = (): Saved => ({ preset: 'automatic', picks: null, shake: null, frameRate: false });

const isPick = <K extends OptionKey>(key: K, value: unknown): value is Picks[K] => (CHOICES[key] as readonly unknown[]).includes(value);

/** Reads saved choices. Whatever can't be used falls back to Automatic: all of it, or just the option that is damaged. */
export function parseSaved(text: string | null, device: Device): Saved {
    const saved = defaults();
    let data: unknown;
    try { data = JSON.parse(text ?? 'null'); } catch { return saved; }
    if (typeof data !== 'object' || data === null) { return saved; }
    const from = data as Record<string, unknown>;
    if (from.version !== VERSION) { return saved; }

    if (typeof from.shake === 'boolean') { saved.shake = from.shake; }
    if (typeof from.frameRate === 'boolean') { saved.frameRate = from.frameRate; }
    if ((PRESETS as readonly unknown[]).includes(from.preset)) { saved.preset = from.preset as Preset; }
    if (from.preset === 'custom' && typeof from.picks === 'object' && from.picks !== null) {
        const given = from.picks as Record<string, unknown>;
        const good = KEYS.filter((key) => isPick(key, given[key]));
        if (good.length) {
            saved.preset = 'custom';
            saved.picks = { ...presetPicks('automatic', device), ...Object.fromEntries(good.map((key) => [key, given[key]])) };
        }
    }
    return saved;
}

export class GameOptions {
    readonly device: Device;
    #store: Store | null;
    #saved: Saved;
    #listeners: (() => void)[] = [];

    /** Without a store, saved choices are neither read nor written. */
    constructor(device: Device, store: Store | null) {
        this.device = device;
        this.#store = store;
        let text: string | null = null;
        try { text = store?.getItem(SAVE_KEY) ?? null; } catch { /* Storage is switched off: play on Automatic. */ }
        this.#saved = parseSaved(text, device);
    }

    get preset(): Saved['preset'] { return this.#saved.preset; }

    /** The choices in force, whichever preset they come from. */
    get picks(): Picks {
        const { preset, picks } = this.#saved;
        return preset === 'custom' && picks ? { ...picks } : presetPicks(preset === 'custom' ? 'automatic' : preset, this.device);
    }

    get shake(): boolean { return this.#saved.shake ?? !this.device.reducedMotion; }

    get frameRate(): boolean { return this.#saved.frameRate; }

    get look(): Look {
        const { sharpness, outlines, ...rest } = this.picks;
        return {
            ...rest,
            sharpness: sharpness === 'automatic' ? null : Math.min(Number(sharpness), this.device.sharpness),
            outlines: outlines === 'on',
            shake: this.shake,
            frameRate: this.frameRate,
        };
    }

    usePreset(preset: Preset): void {
        if (!PRESETS.includes(preset)) { throw new RangeError(`No such preset: ${preset}`); }
        this.#change({ preset, picks: null });
    }

    /** Changes one option, which makes the preset Custom. */
    set<K extends OptionKey>(key: K, value: Picks[K]): void {
        if (!Object.hasOwn(CHOICES, key) || !isPick(key, value)) { throw new RangeError(`No such choice: ${key} ${value}`); }
        this.#change({ preset: 'custom', picks: { ...this.picks, [key]: value } });
    }

    setShake(on: boolean): void { this.#change({ shake: on }); }

    setFrameRate(on: boolean): void { this.#change({ frameRate: on }); }

    reset(): void { this.#change(defaults()); }

    onChange(listener: () => void): void { this.#listeners.push(listener); }

    #change(changes: Partial<Saved>): void {
        this.#saved = { ...this.#saved, ...changes };
        try { this.#store?.setItem(SAVE_KEY, JSON.stringify({ version: VERSION, ...this.#saved })); } catch { /* Full or switched off: the choice still holds until the page closes. */ }
        for (const listener of this.#listeners) { listener(); }
    }
}
