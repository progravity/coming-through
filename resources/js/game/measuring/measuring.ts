// Measures how the game loads and runs, and sends that to the computer that serves it. Only `composer run phone` builds the game with
// this in it. For everyone else VITE_MEASURE_TO isn't set, main.ts never gets here, and the build leaves this folder out.
import type { GameOptions } from '../options.ts';
import type { Promenade } from '../promenade.ts';
import type { Run } from '../run.ts';
import type { FrameCalls } from '../stage/frame-loop.ts';
import type { Engine } from '../engine.ts';
import type { FrameParts, Report } from './reports.ts';

/** How long each stretch of play that's reported is, in milliseconds. */
const STRETCH = 10_000;
/** How many of the slowest frames are reported. */
const SLOWEST = 5;
/** After a frame this long the page was hidden, not slow. */
const HIDDEN = 2000;

type Part = 'people' | 'bodies' | 'drawing';

interface Totals extends Record<Part, number> {
    frames: number;
    time: number;
    work: number;
    triangles: number;
    drawCalls: number;
    lengths: number[];
}

const nothing = (): Totals => ({ people: 0, bodies: 0, drawing: 0, frames: 0, time: 0, work: 0, triangles: 0, drawCalls: 0, lengths: [] });

type Method = (...given: never[]) => unknown;

export class Measuring {
    private readonly address: string;
    private readonly engine: Engine;
    private readonly options: GameOptions;
    private readonly reached: [string, number][] = [];
    private readonly work = new Map<string, number>();
    private totals = nothing();
    private stretch = 0;
    private lastFrame = 0;
    private wasPlaying = false;
    /** What was timed up to the last frame that counted. */
    private kept: Record<Part, number> = { people: 0, bodies: 0, drawing: 0 };

    constructor(address: string, engine: Engine, { promenade, options, run }: { promenade: Promenade; options: GameOptions; run: Run }) {
        this.address = address;
        this.engine = engine;
        this.options = options;
        const { cast, photographer, screen, workshop } = engine;
        this.reach('The page and the script were there', scriptArrived());
        this.reach('The view was set up');

        this.time(promenade, 'step', (ms) => { this.totals.people += ms; });
        this.time(cast, 'show', (ms) => { this.totals.bodies += ms; });
        this.time(screen, 'draw', (ms) => {
            this.totals.drawing += ms;
            this.addWork('Drawing meanwhile, on the page', ms);
        });
        this.time(engine, 'assemble', (ms) => this.addWork('Putting people together, on the page', ms));
        this.time(workshop.painter, 'paint', (ms) => this.addWork('Painting people, on the page', ms));
        this.time(photographer, 'take', (ms) => this.addWork('Pictures of people, with the wait for their turn', ms));
        workshop.timed = ({ shape, paint, levels }) => {
            this.addWork('Shaping people, in all the workers together', shape);
            this.addWork('Painting people, in all the workers together', paint);
            this.addWork('Simplifying people, in all the workers together', levels);
        };

        const gl = screen.renderer.getContext();
        const names = gl.getExtension('WEBGL_debug_renderer_info');
        const { deviceMemory = null } = navigator as Navigator & { deviceMemory?: number };
        this.send({
            kind: 'device',
            browser: navigator.userAgent,
            width: innerWidth,
            height: innerHeight,
            pixelRatio: devicePixelRatio,
            cores: navigator.hardwareConcurrency ?? null,
            memory: deviceMemory,
            graphics: names && String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)),
            workers: workshop.size,
            people: run.people,
            seed: String(run.seed),
        });
    }

    /** Something about loading is done. */
    reach(what: string, at = performance.now()): void {
        this.reached.push([what, round(at)]);
    }

    /** Measures the game's loop. */
    watch(calls: FrameCalls): FrameCalls {
        return {
            ...calls,
            frame: (dt, real) => {
                const start = performance.now();
                const playing = calls.frame(dt, real);
                this.countFrame(start, performance.now() - start, playing);
                return playing;
            },
        };
    }

    /** The player can play from the next frame on. */
    ready(): void {
        this.stretch = 1;
    }

    /** From now on, tells how long every call of one of something's methods takes. */
    private time<K extends string>(owner: { [key in K]: Method }, name: K, tell: (ms: number) => void): void {
        const method = owner[name] as (...given: unknown[]) => unknown;
        owner[name] = ((...given: unknown[]) => {
            const start = performance.now();
            const result = method.apply(owner, given);
            if (result instanceof Promise) {
                void result.finally(() => tell(performance.now() - start)).catch(() => {});
            } else {
                tell(performance.now() - start);
            }
            return result;
        }) as Method;
    }

    /** Something that took time while loading. */
    private addWork(what: string, ms: number): void {
        if (!this.stretch && ms) { this.work.set(what, (this.work.get(what) ?? 0) + ms); }
    }

    /** Safari's clock only goes by whole milliseconds, so one frame's parts mean little, but hundreds of them average out. */
    private countFrame(start: number, work: number, playing: boolean): void {
        if (!this.stretch) { return; }
        const length = start - this.lastFrame;
        const counts = playing && this.wasPlaying && length < HIDDEN;
        // the first frame is part of loading: everyone reaches the graphics chip in it
        const first = !this.lastFrame;
        if (first) { this.tellLoading(start + work); }
        this.lastFrame = start;
        this.wasPlaying = playing && !first;
        const { totals } = this;
        if (!counts) {
            // what was timed in it doesn't belong to any stretch
            const { people, bodies, drawing } = this.kept;
            Object.assign(totals, { people, bodies, drawing });
            return;
        }
        const { render } = this.engine.screen.renderer.info;
        totals.frames++;
        totals.time += length;
        totals.work += work;
        totals.triangles += render.triangles;
        totals.drawCalls += render.calls;
        totals.lengths.push(length);
        this.kept = { people: totals.people, bodies: totals.bodies, drawing: totals.drawing };
        if (totals.time >= STRETCH) { this.tellPlay(); }
    }

    private tellLoading(ready: number): void {
        this.send({
            kind: 'loading',
            ready: round(ready),
            reached: this.reached,
            work: [...this.work].map(([what, ms]) => [what, round(ms)]),
            builtOnPage: this.engine.workshop.madeHere,
        });
    }

    private tellPlay(): void {
        const { frames, lengths, time, work, triangles, drawCalls, people, bodies, drawing } = this.totals;
        const each = (ms: number) => round(ms / frames, 2);
        const parts: FrameParts = {
            people: each(people),
            bodies: each(bodies),
            drawing: each(drawing),
            other: each(Math.max(0, work - people - bodies - drawing)),
            waiting: each(Math.max(0, time - work)),
        };
        const { preset, picks } = this.options;
        this.send({
            kind: 'play',
            stretch: this.stretch++,
            seconds: round(time / 1000, 1),
            framesPerSecond: round(frames / time * 1000, 1),
            slowest: lengths.sort((a, b) => b - a).slice(0, SLOWEST).map((ms) => round(ms)),
            parts,
            triangles: round(triangles / frames),
            drawCalls: round(drawCalls / frames),
            sharpness: this.engine.screen.sharpness,
            options: `${preset}: ${Object.entries(picks).map(([key, choice]) => `${key} ${choice}`).join(', ')}`,
        });
        this.totals = nothing();
        this.kept = { people: 0, bodies: 0, drawing: 0 };
    }

    /** Doesn't wait for an answer, and nothing happens if there's nobody to hear it. */
    private send(report: Report): void {
        navigator.sendBeacon(this.address, JSON.stringify(report));
    }
}

const round = (value: number, places = 0): number => Number(value.toFixed(places));

/** When the last of the scripts had been downloaded, in milliseconds since the page was opened. */
const scriptArrived = (): number => Math.max(0, ...(performance.getEntriesByType('resource') as PerformanceResourceTiming[])
    .filter(({ name }) => new URL(name).pathname.endsWith('.js')).map(({ responseEnd }) => responseEnd));
