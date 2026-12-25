import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHOICES, GameOptions, PRESETS, fitSharpness, parseSaved, presetPicks, sharpnessChoices } from '../../resources/js/game/options.ts';
import type { Device, OptionKey, Store } from '../../resources/js/game/options.ts';

const computer: Device = { sharpness: 2, phone: false, reducedMotion: false };
const phone: Device = { ...computer, phone: true };

function memoryStore(text: string | null = null): Store & { text: string | null } {
    return { text, getItem() { return this.text; }, setItem(_key, value) { this.text = value; } };
}

test('presets follow the table in the spec', () => {
    const row = (preset: (typeof PRESETS)[number], device = computer) => Object.values(presetPicks(preset, device)).join(' ');
    assert.equal(row('automatic'), 'full automatic high full fine off');
    assert.equal(row('automatic', phone), 'full automatic high full standard off');
    assert.equal(row('low'), 'simple 1 low reduced standard off');
    assert.equal(row('medium'), 'full 1.5 medium full fine off');
    assert.equal(row('high'), 'full 2 high full fine off');
});

test('the game starts on Automatic, with shake on unless the device asks for reduced motion', () => {
    const options = new GameOptions(computer, memoryStore());
    assert.equal(options.preset, 'automatic');
    assert.deepEqual(options.look, { shadows: 'full', sharpness: null, people: 'high', scenery: 'full', surface: 'fine', outlines: false, shake: true, frameRate: false });
    assert.equal(new GameOptions({ ...computer, reducedMotion: true }, null).shake, false);
});

test('changing any single option switches to Custom and keeps the rest of the preset', () => {
    for (const key of Object.keys(CHOICES) as OptionKey[]) {
        for (const value of CHOICES[key]) {
            const options = new GameOptions(computer, null);
            options.usePreset('low');
            options.set(key, value);
            assert.equal(options.preset, 'custom');
            assert.deepEqual(options.picks, { ...presetPicks('low', computer), [key]: value });
        }
    }
});

test('camera shake and the frame rate leave the preset alone, and presets leave them alone', () => {
    const options = new GameOptions(computer, null);
    options.setShake(false);
    options.setFrameRate(true);
    assert.equal(options.preset, 'automatic');
    options.usePreset('high');
    assert.equal(options.look.shake, false);
    assert.equal(options.look.frameRate, true);
});

test('sharpness never goes past the screen', () => {
    const offered = (sharpness: number) => sharpnessChoices({ ...computer, sharpness }).map((c) => c.ratio);
    assert.deepEqual(offered(2), [null, 1, 1.5, 2]);
    assert.deepEqual(offered(1.5), [null, 1, 1.5]);
    assert.deepEqual(offered(1.25), [null, 1, 1.25]);
    assert.deepEqual(offered(1), [null, 1]);
    assert.deepEqual(offered(0.8), [null, 0.8]);
    for (const [sharpness, value] of [[2, '2'], [1.5, '1.5'], [1.25, '1.5'], [1, '1']] as const) {
        const device = { ...computer, sharpness }, options = new GameOptions(device, null);
        options.usePreset('high');
        assert.equal(options.look.sharpness, sharpness);
        assert.equal(fitSharpness(options.picks.sharpness, device), value);
    }
    assert.equal(fitSharpness('automatic', computer), 'automatic');
});

test('choices are saved and read back', () => {
    const store = memoryStore(), options = new GameOptions(computer, store);
    options.usePreset('medium');
    assert.equal(new GameOptions(computer, store).preset, 'medium');
    options.set('outlines', 'on');
    options.setShake(false);
    options.setFrameRate(true);
    const again = new GameOptions(computer, store);
    assert.equal(again.preset, 'custom');
    assert.deepEqual(again.look, options.look);
});

test('damaged, outdated or missing saved values fall back to Automatic', () => {
    for (const text of [null, '', '{', 'null', '7', '"low"', '[]', '{}', '{"preset":"low"}', '{"version":0,"preset":"low"}', '{"version":1,"preset":"ultra"}',
        '{"version":1,"preset":["low"]}', '{"version":1,"preset":"custom"}', '{"version":1,"preset":"custom","picks":null}', '{"version":1,"preset":"custom","picks":{"shadows":"huge"}}', '{"version":1,"shake":"no","frameRate":1}']) {
        assert.deepEqual(parseSaved(text, computer), { preset: 'automatic', picks: null, shake: null, frameRate: false }, String(text));
    }
});

test('one damaged option falls back on its own', () => {
    const saved = parseSaved('{"version":1,"preset":"custom","picks":{"shadows":"off","people":"enormous","extra":1},"shake":false}', phone);
    assert.deepEqual(saved, { preset: 'custom', picks: { ...presetPicks('automatic', phone), shadows: 'off' }, shake: false, frameRate: false });
});

test('the options still work when storage is missing or refuses', () => {
    const refuses: Store = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
    for (const store of [null, refuses]) {
        const options = new GameOptions(computer, store);
        assert.equal(options.preset, 'automatic');
        options.usePreset('low');
        assert.equal(options.look.shadows, 'simple');
    }
});

test('reset puts everything back, including shake and the frame rate, and saves that', () => {
    const store = memoryStore(), options = new GameOptions(computer, store), start = options.look;
    let changes = 0;
    options.onChange(() => changes++);
    options.set('shadows', 'off');
    options.setShake(false);
    options.setFrameRate(true);
    options.reset();
    assert.equal(changes, 4);
    assert.equal(options.preset, 'automatic');
    assert.deepEqual(options.look, start);
    assert.deepEqual(new GameOptions(computer, store).look, start);
});

test('unknown choices are refused', () => {
    const options = new GameOptions(computer, null);
    assert.throws(() => options.set('shadows', 'huge' as 'off'), RangeError);
    assert.throws(() => options.set('nope' as 'shadows', 'off'), RangeError);
    assert.throws(() => options.usePreset('custom' as 'low'), RangeError);
    assert.equal(options.preset, 'automatic');
});
