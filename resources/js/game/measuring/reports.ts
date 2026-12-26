// What a phone tells this Mac about how the game runs on it. scripts/measurements.ts prints and saves these.

/** How much of an ordinary frame went on each part, in milliseconds. */
export interface FrameParts {
    /** The rules of the crowd and the player: every step of the run that was due. */
    people: number;
    /** Choosing how to draw everyone and moving their bodies. */
    bodies: number;
    /** Handing everything to the graphics chip. How long the chip then takes isn't something a browser tells. */
    drawing: number;
    /** The rest of the game's own work. */
    other: number;
    /** Neither: waiting for the screen or the graphics chip, and whatever the browser itself does. */
    waiting: number;
}

export interface DeviceReport {
    kind: 'device';
    browser: string;
    /** In the page's own pixels. */
    width: number;
    height: number;
    /** How many of the screen's pixels there are to each of the page's. */
    pixelRatio: number;
    cores: number | null;
    /** In gigabytes, where the browser tells. */
    memory: number | null;
    graphics: string | null;
    workers: number;
    people: number;
    seed: string;
}

export interface LoadingReport {
    kind: 'loading';
    /** From opening the page until the first frame that can be played, in milliseconds. */
    ready: number;
    /** What had been reached, and when. */
    reached: [string, number][];
    /** Work that was shared or went on beside other work, so these overlap and don't add up to the whole. */
    work: [string, number][];
    /** How many people had to be built on the page. */
    builtOnPage: number;
}

export interface PlayReport {
    kind: 'play';
    /** Which stretch of play this is, from 1. */
    stretch: number;
    seconds: number;
    framesPerSecond: number;
    /** The longest frames, in milliseconds, longest first. */
    slowest: number[];
    parts: FrameParts;
    triangles: number;
    drawCalls: number;
    /** In use at the end of the stretch. */
    sharpness: number;
    options: string;
}

export type Report = DeviceReport | LoadingReport | PlayReport;
