// The Graphics Options menu: the button in the corner, the panel it opens, and the frame rate display. It only shows and
// changes a GameOptions (options.ts). The game stands still while the panel is open. At the
// bottom is the run's seed, with a link to it.
import { CHOICES, PRESETS, fitSharpness, sharpnessChoices } from './options.ts';
import type { GameOptions, OptionKey, Picks, Preset } from './options.ts';
import { describeRun, linkToRun, type Run } from './run.ts';

const LABELS: Record<OptionKey, string> = { shadows: 'Shadows', sharpness: 'Sharpness', people: 'People detail', scenery: 'Scenery', surface: 'Surface detail', outlines: 'Outlines' };
const ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M3 7h7M18 7h3M3 17h3M14 17h7"/><circle cx="14" cy="7" r="3"/><circle cx="10" cy="17" r="3"/></svg>';

const titled = (value: string) => value[0].toUpperCase() + value.slice(1);
const times = (ratio: number) => `${Math.round(ratio * 100) / 100}×`;

type Choice = { value: string; label: string };
type Group = { root: HTMLElement; show: (value: string) => void };

function element<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
    const made = Object.assign(document.createElement(tag), props);
    made.append(...children);
    return made;
}

/** A row of buttons where one is chosen. They are radio buttons underneath, so keys and screen readers work as usual. */
function choiceGroup(name: string, label: string, choices: Choice[], pick: (value: string) => void): Group {
    const inputs = choices.map(({ value }) => {
        const input = element('input', { type: 'radio', name: `option-${name}`, value });
        input.addEventListener('change', () => pick(value));
        return input;
    });
    const labels = choices.map((choice, i) => element('label', {}, inputs[i], element('span', { textContent: choice.label })));
    const root = element('fieldset', {}, element('legend', { textContent: label }), element('div', {}, ...labels));
    root.dataset.option = name;
    return { root, show: (value) => { for (const input of inputs) { input.checked = input.value === value; } } };
}

/** The run's seed, and a button that copies a link to the same run. */
function runLine(run: Run, say: (message: string) => void): HTMLElement {
    const name = element('p', { textContent: describeRun(run) });
    const copy = element('button', { type: 'button', textContent: 'Copy link to this run' });
    let reverting: ReturnType<typeof setTimeout> | undefined;
    copy.addEventListener('click', async () => {
        const link = linkToRun(run, location.href);
        clearTimeout(reverting);
        try {
            await navigator.clipboard.writeText(link);
            copy.textContent = 'Link copied';
            say('Link copied');
        } catch {
            // browsers only allow copying on secure pages, so show the link to be copied by hand
            name.textContent = link;
            copy.textContent = 'Copy failed';
            say(`Copy failed. The link is ${link}`);
        }
        reverting = setTimeout(() => { copy.textContent = 'Copy link to this run'; }, 1600);
    });
    return element('div', { id: 'options-run' }, name, copy);
}

/** Adds the menu to the page. `hold` pauses the game and lets it go again. */
export function addOptionsMenu(options: GameOptions, hold: (paused: boolean) => void, run: Run): void {
    const button = element('button', { id: 'options-open', type: 'button', innerHTML: ICON });
    const close = element('button', { type: 'button', textContent: 'Close' });
    const reset = element('button', { id: 'options-reset', type: 'button', textContent: 'Reset everything' });
    const status = element('p', { id: 'options-status' });
    const title = element('h2', { id: 'options-title', textContent: 'Graphics options' });

    const presets = choiceGroup('preset', 'Preset', [...PRESETS, 'custom'].map((value) => ({ value, label: titled(value) })), (value) => {
        if (value !== 'custom') { options.usePreset(value as Preset); }
    });
    const customLabel = presets.root.querySelector<HTMLInputElement>('[value=custom]')!.parentElement!;
    const groups = (Object.keys(CHOICES) as OptionKey[]).map((key) => {
        const choices: Choice[] = key === 'sharpness'
            ? sharpnessChoices(options.device).map(({ value, ratio }) => ({ value, label: ratio === null ? titled(value) : times(ratio) }))
            : CHOICES[key].map((value) => ({ value, label: titled(value) }));
        return { key, group: choiceGroup(key, LABELS[key], choices, (value) => options.set(key, value as Picks[typeof key])) };
    });
    const onOff: Choice[] = [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }];
    const shake = choiceGroup('shake', 'Camera shake', onOff, (value) => options.setShake(value === 'on'));
    const frameRate = choiceGroup('frame-rate', 'Show frame rate', onOff, (value) => options.setFrameRate(value === 'on'));

    const list = element('div', { id: 'options-list' }, presets.root, ...groups.map((g) => g.group.root), shake.root, frameRate.root, reset, runLine(run, (message) => { status.textContent = message; }));
    const panel = element('section', { id: 'options', hidden: true, tabIndex: -1 }, element('div', { id: 'options-top' }, title, close), list, status);
    const root = element('div', { id: 'options-root' }, button, panel);
    button.setAttribute('aria-label', 'Graphics options');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'options');
    button.setAttribute('aria-expanded', 'false');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'options-title');
    status.setAttribute('role', 'status');

    const show = () => {
        const { picks } = options;
        presets.show(options.preset);
        customLabel.hidden = options.preset !== 'custom';
        for (const { key, group } of groups) { group.show(key === 'sharpness' ? fitSharpness(picks.sharpness, options.device) : picks[key]); }
        shake.show(options.shake ? 'on' : 'off');
        frameRate.show(options.frameRate ? 'on' : 'off');
        status.textContent = `Preset: ${titled(options.preset)}`;
    };

    let isOpen = false, before: Element | null = null, shut: HTMLElement[] = [];
    const setOpen = (open: boolean) => {
        if (open === isOpen) { return; }
        isOpen = open;
        if (open) {
            before = document.activeElement;
            hold(true);
            // The rest of the page can't be clicked, touched or read until the menu closes.
            shut = ([...document.body.children] as HTMLElement[]).filter((e) => e !== root && !e.inert);
        }
        for (const e of shut) { e.inert = open; }
        panel.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
        if (open) {
            panel.focus({ preventScroll: true });
        } else {
            (document.activeElement as HTMLElement | null)?.blur();
            if (before instanceof HTMLElement && before !== document.body) { before.focus({ preventScroll: true }); }
            hold(false);
        }
    };

    button.addEventListener('click', () => {
        setOpen(!isOpen);
        if (!isOpen) { button.focus({ preventScroll: true }); }
    });
    close.addEventListener('click', () => setOpen(false));
    reset.addEventListener('click', () => { options.reset(); status.textContent = 'Everything is reset. Preset: Automatic'; });
    addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !e.repeat) { e.preventDefault(); setOpen(!isOpen); }
        if (e.key !== 'Tab' || !isOpen) { return; }
        // Tab goes round inside the panel. A row of choices is one stop, at the chosen one.
        const stops = [...panel.querySelectorAll<HTMLElement>('button, input:checked')], at = document.activeElement;
        const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
        if (at === edge || !panel.contains(at) || (at === panel && e.shiftKey)) { e.preventDefault(); stops[e.shiftKey ? stops.length - 1 : 0].focus(); }
    });

    options.onChange(show);
    show();
    document.body.append(root);
}

/** The frame rate display. Call the result with the seconds each frame took. */
export function addFrameRate(options: GameOptions): (seconds: number) => void {
    const display = element('div', { id: 'frame-rate' });
    display.setAttribute('aria-hidden', 'true');
    document.body.append(display);
    let time = 0, frames = 0;
    const show = () => { display.hidden = !options.frameRate; };
    options.onChange(show);
    show();
    return (seconds) => {
        if (seconds > 1) { return; }
        time += seconds;
        frames++;
        if (time < 0.5) { return; }
        display.textContent = `${Math.round(frames / time)} fps`;
        time = frames = 0;
    };
}
