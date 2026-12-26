// What the player is asking for right now, whatever they're asking with. stage/controls.ts fills it in from the page.
import { hypot } from '../core/dmath.ts';

/** The keys that steer, and which way. */
const KEYS = {
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    forward: ['KeyW', 'ArrowUp'],
    back: ['KeyS', 'ArrowDown'],
};

/** The key that shouts. */
export const SHOUT_KEY = 'Space';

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
    /** 0 to 1: how far. Pushed only partway they keep to a slower stage: see stages.ts. */
    far: number;
}

export class Input {
    /** The keys held down, by code. */
    readonly keys = new Set<string>();
    thumb: Thumb | null = null;
    /** How far the thumb has moved, up to 1. */
    readonly thumbLean = { x: 0, y: 0 };
    drag: Drag | null = null;
    private shouts = false;

    /** Asks for a shout in the next step, however short the press. */
    shout(): void {
        this.shouts = true;
    }

    /** Whether one was asked for since last time. */
    takeShout(): boolean {
        const { shouts } = this;
        this.shouts = false;
        return shouts;
    }

    /** Lets go of everything but a drag of the camera. */
    release(): void {
        this.shouts = false;
        this.keys.clear();
        this.liftThumb();
    }

    liftThumb(): void {
        this.thumb = null;
        this.thumbLean.x = 0;
        this.thumbLean.y = 0;
    }

    /** A thumb counts over any keys. */
    get lean(): Lean {
        let x = 0;
        let y = 0;
        if (this.thumb) {
            ({ x, y } = this.thumbLean);
        } else {
            x = Number(this.holds(KEYS.right)) - Number(this.holds(KEYS.left));
            y = Number(this.holds(KEYS.forward)) - Number(this.holds(KEYS.back));
        }
        const far = hypot(x, y);
        return far > 1 ? { x: x / far, y: y / far, far: 1 } : { x, y, far };
    }

    private holds(codes: string[]): boolean {
        return codes.some((code) => this.keys.has(code));
    }
}
