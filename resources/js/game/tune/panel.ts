// The panel at /play?tune=1: sliders that adjust how the player moves while the game goes on. It lies beside the game on the page, not
// inside it, so touching it never steers. Only main.ts loads this, and only when it's asked for.
import '../../../css/game/tune.css';
import type { Promenade } from '../promenade.ts';
import { isKnownKey } from '../player/input.ts';
import { stageAt } from '../player/stages.ts';
import { SPEED } from '../player/tuning.ts';
import { element } from '../shared/element.ts';
import { adjust, describeValue, GROUPS, ON_OR_OFF, resetAll, type TunedValue, valuesAsText } from './values.ts';

/** On a screen no wider than this it starts folded away, since it would cover half of the game. */
const SMALL = '(max-width: 760px), (max-height: 500px)';
/** Milliseconds a button says what it did. */
const SAYS_FOR = 1600;

export interface TunePanel {
    /** Call this on every frame. */
    update(): void;
}

/** A value that's only on or off gets a box to tick. */
function toggle(value: TunedValue): { root: HTMLElement; show: () => void } {
    const input = element('input', { type: 'checkbox' });
    const show = () => { input.checked = Boolean(value.get()); };
    input.addEventListener('change', () => adjust(value, Number(input.checked)));
    // Space should shout again after it's been clicked
    input.addEventListener('pointerup', () => setTimeout(() => input.blur()));
    return { root: element('label', {}, element('span', { textContent: value.label }), input), show };
}

/** One value: what it's called, what it is, and a slider. `show` brings it up to date. */
function slider(value: TunedValue): { root: HTMLElement; show: () => void } {
    const now = element('output');
    const input = element('input', { type: 'range', min: String(value.least), max: String(value.most), step: String(value.step) });
    const show = () => {
        input.value = String(value.get());
        now.textContent = describeValue(value, value.get());
        input.setAttribute('aria-valuetext', now.textContent);
    };
    input.addEventListener('input', () => {
        adjust(value, input.valueAsNumber);
        show();
    });
    // the arrow keys move a slider that was reached with Tab, but after dragging one they should walk again
    for (const done of ['pointerup', 'pointercancel'] as const) { input.addEventListener(done, () => input.blur()); }
    input.addEventListener('keydown', (event) => {
        if (event.code.startsWith('Arrow')) { event.stopPropagation(); }
    });
    return { root: element('label', {}, element('span', { textContent: value.label }), now, input), show };
}

export function addTunePanel({ announcer, player }: Pick<Promenade, 'announcer'> & { player: () => Promenade['player'] }, run: string): TunePanel {
    const sliders = GROUPS.map(({ title, values }) => ({ title, sliders: values.map((value) => (value.unit === ON_OR_OFF ? toggle(value) : slider(value))) }));
    const showAll = () => { for (const group of sliders) { for (const { show } of group.sliders) { show(); } } };

    const speed = element('b');
    const stage = element('span');
    const calls = element('b');
    const reset = element('button', { type: 'button', textContent: 'Reset' });
    const copy = element('button', { type: 'button', textContent: 'Copy values' });
    const text = element('textarea', { readOnly: true, hidden: true, rows: 7 });
    const status = element('p', { className: 'tune-status' });
    const list = element(
        'div',
        { id: 'tune-list' },
        ...sliders.map((group) => element('fieldset', {}, element('legend', { textContent: group.title }), ...group.sliders.map(({ root }) => root))),
        element('div', { className: 'tune-buttons' }, reset, copy),
        text,
        status,
    );
    const now = element('p', { id: 'tune-now' }, element('span', {}, speed, ' m/s ', stage), element('span', {}, calls, ' close calls'));
    const panel = element('section', { id: 'tune-panel' }, now, list);
    const fold = element('button', { id: 'tune-fold', type: 'button', textContent: 'Tune' });
    const root = element('div', { id: 'tune' }, fold, panel);
    text.setAttribute('aria-label', 'All values, to copy');
    panel.setAttribute('aria-label', 'Adjust how the player moves');
    status.setAttribute('role', 'status');
    fold.setAttribute('aria-controls', 'tune-panel');

    const setOpen = (open: boolean) => {
        panel.hidden = !open;
        fold.setAttribute('aria-expanded', String(open));
    };
    fold.addEventListener('click', () => setOpen(Boolean(panel.hidden)));

    let reverting: ReturnType<typeof setTimeout> | undefined;
    const say = (button: HTMLButtonElement, message: string, usual: string) => {
        clearTimeout(reverting);
        reset.textContent = 'Reset';
        copy.textContent = 'Copy values';
        button.textContent = message;
        status.textContent = message;
        reverting = setTimeout(() => { button.textContent = usual; }, SAYS_FOR);
    };
    reset.addEventListener('click', () => {
        resetAll();
        showAll();
        text.hidden = true;
        say(reset, 'All reset', 'Reset');
    });
    copy.addEventListener('click', async () => {
        text.value = valuesAsText(run);
        try {
            await navigator.clipboard.writeText(text.value);
            text.hidden = true;
            say(copy, 'Copied', 'Copy values');
        } catch {
            // browsers only allow copying on secure pages, which a phone on plain http isn't on: show it selected, to copy by hand
            text.hidden = false;
            text.focus();
            text.select();
            text.setSelectionRange(0, text.value.length);
            text.scrollTo(0, 0);
            text.scrollIntoView({ block: 'nearest' });
            say(copy, 'Copy it below', 'Copy values');
        }
    });
    // a button that was clicked shouldn't keep Space and Enter to itself
    root.addEventListener('pointerup', ({ target }) => {
        if (target instanceof HTMLButtonElement) { setTimeout(() => { if (document.activeElement === target) { target.blur(); } }); }
    });
    // in the text, keys select and copy, and don't walk
    text.addEventListener('keydown', (event) => { if (isKnownKey(event.code)) { event.stopPropagation(); } });

    let closeCalls = 0;
    announcer.on('closeCall', () => { closeCalls++; });

    const write = (to: HTMLElement, what: string) => { if (to.textContent !== what) { to.textContent = what; } };
    const update = () => {
        if (panel.hidden) { return; }
        const now = player()?.speed ?? 0;
        write(speed, now.toFixed(1));
        write(stage, now < SPEED.still ? 'Standing' : stageAt(now));
        write(calls, String(closeCalls));
    };
    setOpen(!matchMedia(SMALL).matches);
    showAll();
    update();
    document.body.append(root);
    return { update };
}
