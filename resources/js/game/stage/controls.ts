// Playing with keys, a mouse or fingers: fills in an Input from what happens on the page. A mouse drags the camera. The first
// finger walks, wherever it goes down. A second one shouts the moment it goes down, and so does a quick tap with only one.
import { clamp, wrapAngle } from '../shared/math.ts';
import { type Input, isKnownKey, SHOUT_KEY } from '../player/input.ts';
import type { PlayerView } from '../player/view.ts';

const { hypot, min } = Math;

/** How far a drag turns the camera, in radians for each pixel, and how far up and down it can go. */
const DRAG = { across: 0.006, up: 0.004, highest: 1, lowest: -0.6 };
/** A thumb this many pixels from where it went down goes at full speed. Its mark never gets further than `farthest` times that. */
const THUMB = { full: 46, farthest: 1.5 };
/** A tap is over within this many milliseconds, and never gets this many pixels away. */
const TAP = { within: 220, near: 12 };

export interface ControlParts {
    /** What's played on. */
    surface: HTMLElement;
    /** The ring that shows where the thumb went down. Its first child is the thumb. */
    stick: HTMLElement;
    input: Input;
    view: PlayerView;
    /** Whether someone is playing, and whether the keys do anything just now. */
    playing(): boolean;
    paused(): boolean;
    /** Someone has begun to walk, so they know how. */
    started(): void;
}

export function addControls({ surface, stick, input, view, playing, paused, started }: ControlParts): void {
    const thumbMark = stick.firstElementChild as HTMLElement;

    /** Whether they're going through the page's buttons with Tab, and press them with Space. */
    let tabbing = false;
    addEventListener('keydown', (event) => {
        if (!playing() || paused()) { return; }
        const at = event.target;
        if (event.code === 'Tab') { tabbing = true; }
        if (event.code === SHOUT_KEY) {
            if (at instanceof HTMLElement && at.matches(tabbing ? 'button, input, textarea' : 'input, textarea')) { return; }
            event.preventDefault();
            if (at instanceof HTMLButtonElement) { at.blur(); }
            if (!event.repeat) { input.shout(); }
            return;
        }
        if (!isKnownKey(event.code)) { return; }
        // from here on they're playing, so Space is for shouting
        tabbing = false;
        if (at instanceof HTMLButtonElement) { at.blur(); }
        input.keys.add(event.code);
        if (!event.metaKey && !event.ctrlKey) { event.preventDefault(); }
        started();
    });
    addEventListener('keyup', ({ code }) => input.keys.delete(code));
    // a key let go in another window is never heard of
    addEventListener('blur', () => input.keys.clear());

    const startDrag = ({ clientX: x, clientY: y, pointerId: id }: PointerEvent) => {
        input.drag = { x, y, yaw: view.yaw, pitch: view.pitch, id };
    };
    /** When the thumb went down, for as long as it could still be a tap. */
    let tapping: number | null = null;
    const startThumb = ({ clientX: x, clientY: y, pointerId: id }: PointerEvent) => {
        input.liftThumb();
        input.thumb = { x, y, id };
        tapping = performance.now();
        stick.hidden = false;
        stick.style.left = `${x}px`;
        stick.style.top = `${y}px`;
        thumbMark.style.transform = '';
    };
    const moveThumb = (from: { x: number; y: number }, { clientX, clientY }: PointerEvent) => {
        const x = (clientX - from.x) / THUMB.full;
        const y = (from.y - clientY) / THUMB.full;
        const far = hypot(x, y);
        if (far * THUMB.full > TAP.near) {
            tapping = null;
            started();
        }
        const { thumbLean } = input;
        thumbLean.x = far > 1 ? x / far : x;
        thumbLean.y = far > 1 ? y / far : y;
        // the mark follows the thumb, but not all the way
        const share = far > 0 ? min(far, THUMB.farthest) / Math.max(far, 0.01) : 0;
        thumbMark.style.transform = `translate(${(clientX - from.x) * share}px,${(clientY - from.y) * share}px)`;
    };

    surface.addEventListener('pointerdown', (event) => {
        if (!playing()) { return; }
        tabbing = false;
        if (event.pointerType === 'mouse') {
            startDrag(event);
        } else if (!input.thumb) {
            startThumb(event);
        } else {
            input.shout();
        }
        surface.setPointerCapture?.(event.pointerId);
    });
    surface.addEventListener('pointermove', (event) => {
        const { drag, thumb } = input;
        if (drag && event.pointerId === drag.id) {
            view.yaw = wrapAngle(drag.yaw - (event.clientX - drag.x) * DRAG.across);
            view.pitch = clamp(drag.pitch + (event.clientY - drag.y) * DRAG.up, DRAG.lowest, DRAG.highest);
        }
        if (thumb && event.pointerId === thumb.id) { moveThumb(thumb, event); }
    });
    const lift = ({ pointerId, type }: PointerEvent) => {
        if (input.drag?.id === pointerId) { input.drag = null; }
        if (input.thumb?.id === pointerId) {
            input.liftThumb();
            stick.hidden = true;
            if (type === 'pointerup' && tapping !== null && performance.now() - tapping < TAP.within) { input.shout(); }
            tapping = null;
        }
    };
    surface.addEventListener('pointerup', lift);
    surface.addEventListener('pointercancel', lift);
}
