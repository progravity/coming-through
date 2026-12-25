// The main loop's timing. A step is as long as the last frame took, up to a limit, so what happens still depends on the frame
// rate. Making runs repeatable means changing this to the fixed steps of core/time.ts.

/** The longest step, in seconds. After a longer wait, such as another browser tab, time simply stands still. */
const LONGEST_STEP = 0.05;
/** The frame rate is worked out this often, in seconds of steps. Frames this long don't count: the page was hidden. */
const RATE_EVERY = 0.6;
const HIDDEN = 2;

export interface FrameCalls {
    /** Draws one frame. `dt` is how far to move on, and `real` how long the last frame really took, both in seconds. False if it wasn't an ordinary frame, which then doesn't count for the rate. */
    frame(dt: number, real: number): boolean;
    /** The frame rate, every so often. */
    rate(framesPerSecond: number): void;
}

export class FrameLoop {
    private last = performance.now();
    private sinceRate = 0;
    private counted = { seconds: 0, frames: 0 };
    private readonly calls: FrameCalls;

    constructor(calls: FrameCalls) {
        this.calls = calls;
    }

    /** Draws the first frame now, and then one whenever the browser is ready. */
    readonly run = (): void => {
        requestAnimationFrame(this.run);
        const now = performance.now();
        const real = (now - this.last) / 1000;
        this.last = now;
        const dt = Math.min(LONGEST_STEP, real);
        if (this.calls.frame(dt, real)) { this.count(dt, real); }
    };

    private count(dt: number, real: number): void {
        const { counted } = this;
        this.sinceRate += dt;
        if (real < HIDDEN) {
            counted.seconds += real;
            counted.frames++;
        }
        if (this.sinceRate <= RATE_EVERY) { return; }
        const rate = counted.frames / Math.max(0.001, counted.seconds);
        this.sinceRate = 0;
        counted.seconds = 0;
        counted.frames = 0;
        this.calls.rate(rate);
    }
}
