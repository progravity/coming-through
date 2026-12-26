// The Crowd lab's benchmark: how well this device draws crowds of different sizes. It never waits for the screen while it measures
// the work, so it also says how much room is left.
import type { WebGLRenderer } from 'three';
import { shortNumber } from './lab.ts';

export interface Round {
    people: number;
    savings: boolean;
}

export interface Result extends Round {
    /** Frames a second on average, and in the slowest of them. */
    rate: number;
    slowest: number;
    /** Milliseconds it takes to move and draw one frame. */
    work: number;
    triangles: number;
    calls: number;
}

/** What's measured. `next` moves the crowd on by one frame of a 60 Hz screen and `draw` draws it. */
export interface Subject {
    renderer: WebGLRenderer;
    next(): void;
    draw(): void;
}

export const ROUNDS: Round[] = [
    { people: 50, savings: true }, { people: 100, savings: true }, { people: 200, savings: true }, { people: 300, savings: true }, { people: 100, savings: false },
];
/** Frames to get going, and to draw one in so many of. */
const WARM_UP = { frames: 40, drawEvery: 8 };
/** Milliseconds to count frames for. */
const COUNT_FOR = 2500;
/** Frames to draw flat out: this many, or as many as fit in this many milliseconds, but never fewer than the least. */
const FLAT_OUT = { frames: 30, least: 4, milliseconds: 2000 };
/** With less work than this and no fewer frames than that, there's room left. */
const SMOOTH = { work: 11, slowest: 50 };
/** The slowest frames are the ones past this share of them all. */
const SLOWEST = 0.97;

const nextFrame = () => new Promise<number>((resolve) => { requestAnimationFrame(resolve); });
const inOrder = (list: number[]): number[] => list.toSorted((a, b) => a - b);

/** Measures the crowd that's there now. */
export async function measure(round: Round, { renderer, next, draw }: Subject): Promise<Result> {
    for (let i = 0; i < WARM_UP.frames; i++) {
        next();
        if (i % WARM_UP.drawEvery === 0) {
            draw();
            await nextFrame();
        }
    }

    const gaps: number[] = [];
    let last = await nextFrame();
    for (const end = last + COUNT_FOR; last < end;) {
        next();
        draw();
        const now = await nextFrame();
        gaps.push(now - last);
        last = now;
    }

    // then flat out, waiting for the graphics chip each time
    const work: number[] = [];
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    const start = performance.now();
    for (let i = 0; i < FLAT_OUT.frames && (i < FLAT_OUT.least || performance.now() - start < FLAT_OUT.milliseconds); i++) {
        const before = performance.now();
        next();
        draw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        work.push(performance.now() - before);
    }
    await nextFrame();

    const { triangles, calls } = renderer.info.render;
    return {
        ...round,
        rate: 1000 / (gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length),
        slowest: 1000 / inOrder(gaps)[Math.floor(gaps.length * SLOWEST)],
        work: inOrder(work)[Math.floor(work.length / 2)],
        triangles,
        calls,
    };
}

export const describeRound = ({ people, savings }: Round): string => `${people}${savings ? '' : ' (savings off)'}`;

export function verdict(results: Result[]): string {
    const best = results.findLast(({ savings, work, slowest }) => savings && work < SMOOTH.work && slowest > SMOOTH.slowest);
    return best ? `Smooth with ${best.people} people, with room left for the rest of the game.` : 'This device has little room to spare, even at 50 people.';
}

/** The results as a table for the page. */
export const tableOf = (results: Result[]): string[][] => results.map((result) => [
    describeRound(result), result.rate.toFixed(0), result.slowest.toFixed(0), `${result.work.toFixed(1)} ms`, shortNumber(result.triangles),
]);

/** The results as text to copy, with the size of the view and the graphics chip. */
export const reportOf = (results: Result[], view: string, chip: string): string => [
    `Coming Through! crowd benchmark, ${view}`,
    ...(chip ? [chip] : []),
    'People | fps | slowest fps | work per frame | triangles | draw calls',
    ...results.map((result) => [
        describeRound(result), result.rate.toFixed(1), result.slowest.toFixed(1), `${result.work.toFixed(1)} ms`, result.triangles, result.calls,
    ].join(' | ')),
].join('\n');

/** The graphics chip's name, where the browser gives it. */
export function chipName(renderer: WebGLRenderer): string {
    const gl = renderer.getContext();
    const names = gl.getExtension('WEBGL_debug_renderer_info');
    return names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : '';
}
