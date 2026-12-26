// Plays the same run with the same input, shown in different ways, for the repeatable-*.test.ts files. Whatever the way, every
// step must come out exactly the same.
import type { Preset, Picks } from '../../../resources/js/game/options.ts';
import { CHOICES, GameOptions, type OptionKey, PRESETS } from '../../../resources/js/game/options.ts';
import { runCode } from './code.ts';
import { makeScene, type Scene } from './scene.ts';

const RATE = 60;
const SECONDS = 14;
const PEOPLE = 80;

export interface Showing {
    /** How long each frame takes, in seconds. */
    frame?: (i: number) => number;
    /** Called before each frame. */
    before?: (scene: Scene, i: number) => void;
}

/** What's pressed at each step: walking, turning aside and round, stopping, looking elsewhere and shouting. */
function press({ promenade }: Scene, step: number): void {
    const { input, view } = promenade;
    const time = step / RATE;
    input.keys.clear();
    if (time < 9 || time > 10) { input.keys.add('KeyW'); }
    if (time % 4 > 3) { input.keys.add('KeyD'); }
    if (time % 6 > 5) { input.keys.add('KeyA'); }
    if (time > 12) { input.keys.add('KeyS').delete('KeyW'); }
    if (step === 7 * RATE) { view.yaw += 0.7; }
    // the third comes too soon
    if ([2, 6.5, 8, 11].includes(time)) { input.shout(); }
}

/** The hashes after every second of a run. The number of steps in a frame varies, so it's taken after each step. */
export function play(scene: Scene, seed: number, { frame = () => 1 / RATE, before }: Showing = {}): string[] {
    const { promenade } = scene;
    const code = runCode(scene);
    const hashes: string[] = [];
    let done = false;
    code.start(seed, PEOPLE);
    code.join();
    promenade.beforeStep = () => {
        if (done) { return; }
        const { steps } = promenade;
        if (steps && steps % RATE === 0) { hashes.push(code.hash()); }
        done = steps >= SECONDS * RATE;
        press(scene, steps);
    };
    for (let i = 0; !done; i++) {
        before?.(scene, i);
        promenade.move(frame(i));
    }
    promenade.beforeStep = null;
    return hashes;
}

/** A run with plenty of bumps in it, some close calls, and people who hear the shouts. */
export const SEED = 24;

export function applyOptions({ cast, park, promenade }: Scene, options: GameOptions): void {
    const { look } = options;
    cast.detail.look = look;
    cast.detail.outlines = look.outlines;
    park.setScenery(look.scenery === 'reduced');
    park.setShadows(look.shadows !== 'off');
    promenade.shakes = look.shake;
}

const newOptions = (): GameOptions => new GameOptions({ sharpness: 2, phone: false, reducedMotion: false }, null);

/** Every preset, and every choice of every option on its own. */
export function everyOption(): [name: string, options: GameOptions][] {
    const all: [string, GameOptions][] = PRESETS.map((preset: Preset) => {
        const options = newOptions();
        options.usePreset(preset);
        return [preset, options];
    });
    for (const key of Object.keys(CHOICES) as OptionKey[]) {
        for (const value of CHOICES[key]) {
            const options = newOptions();
            options.set(key, value as Picks[OptionKey]);
            all.push([`${key}: ${value}`, options]);
        }
    }
    const still = newOptions();
    still.setShake(false);
    all.push(['no camera shake', still]);
    return all;
}

export { makeScene };
