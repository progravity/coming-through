// What the player is asking for right now, whatever they're asking with. stage/controls.ts fills it in from the page.
import { hypot } from '../core/dmath.ts';

/** The keys that do something, and what they do. */
const KEYS = {
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    forward: ['KeyW', 'ArrowUp'],
    back: ['KeyS', 'ArrowDown'],
    hurry: ['ShiftLeft', 'ShiftRight'],
};

const KNOWN = new Set(Object.values(KEYS).flat());

export const isKnownKey = (code: string): boolean => KNOWN.has(code);

/** Where a drag of the camera began, and which way the camera faced. */
export interface Drag {
    x: number;
    y: number;
    yaw: number;
    pitch: number;
    /** Which pointer it is. */
    id: number;
}

/** Where a thumb went down. */
export interface Thumb {
    x: number;
    y: number;
    id: number;
}

/** Which way to go, from where the camera faces: x is to the right and y forward. */
export interface Lean {
    x: number;
    y: number;
    /** 0 to 1: how far. */
    far: number;
    hurry: boolean;
}

export class Input {
    /** The keys held down, by code. */
    readonly keys = new Set<string>();
    thumb: Thumb | null = null;
    /** How far the thumb has moved, up to 1. */
    readonly thumbLean = { x: 0, y: 0, hurry: false };
    drag: Drag | null = null;

    /** Lets go of everything but a drag of the camera. */
    release(): void {
        this.keys.clear();
        this.liftThumb();
    }

    liftThumb(): void {
        this.thumb = null;
        this.thumbLean.x = 0;
        this.thumbLean.y = 0;
        this.thumbLean.hurry = false;
    }

    /** A thumb counts over any keys. */
    get lean(): Lean {
        let x = 0;
        let y = 0;
        let hurry = this.holds(KEYS.hurry);
        if (this.thumb) {
            ({ x, y, hurry } = this.thumbLean);
        } else {
            x = Number(this.holds(KEYS.right)) - Number(this.holds(KEYS.left));
            y = Number(this.holds(KEYS.forward)) - Number(this.holds(KEYS.back));
        }
        const far = hypot(x, y);
        return far > 1 ? { x: x / far, y: y / far, far: 1, hurry } : { x, y, far, hurry };
    }

    private holds(codes: string[]): boolean {
        return codes.some((code) => this.keys.has(code));
    }
}
