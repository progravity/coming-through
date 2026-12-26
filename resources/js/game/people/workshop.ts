// Where people are built: in several background workers at once, or on the page if there are none. Each worker builds a shape and paints
// it if it can, the page has the graphics chip take pictures that show which triangles can be seen, and the same worker then makes the simpler versions.
import { type LooseTriangles, LEVEL_TRIANGLES, loosen, markSeen, Painter, type PersonParts, type Pictures } from './person-parts.ts';
import type { Recipe } from './recipe.ts';
import { buildShape } from './shape.ts';
import { simplify } from './simplify.ts';

/** How long each step took, in milliseconds. All 0 except in a build that measures itself. */
export interface Took {
    shape: number;
    paint: number;
    levels: number;
}

export type ToWorker =
    | { kind: 'begin'; id: number; recipe: Recipe; close: boolean; simpler: boolean }
    | { kind: 'pictures'; id: number; pictures: Pictures };

export type FromWorker =
    /** The shape is there, for its pictures to be taken. And whether the worker paints them itself. */
    | { kind: 'look'; id: number; loose: LooseTriangles; paints: boolean }
    /** Everything is done that can be without knowing that. */
    | { kind: 'waiting'; id: number }
    /** Finished, but unpainted if the worker can't paint as the page does. */
    | { kind: 'done'; id: number; parts: Omit<PersonParts, 'paint'> & { paint: ImageBitmap | null }; took: Took }
    | { kind: 'failed'; id: number };

export interface Order {
    recipe: Recipe;
    /** For looking at close up. */
    close: boolean;
    /** With simpler versions, for the crowd. */
    simpler: boolean;
    /** Nobody is begun who isn't wanted any more. */
    wanted?(): boolean;
}

export interface WorkshopTools {
    /** Starts a background worker, or throws. */
    startWorker(): Worker;
    /** How many workers to use. */
    workers: number;
    newCanvas(size: number): HTMLCanvasElement;
    /** Takes pictures from all around that show which triangles can be seen. */
    photographer: { take(loose: LooseTriangles): Promise<Pictures> };
}

interface Job extends Order {
    id: number;
    /** Painted on the page, because the worker can't. */
    paint?: HTMLCanvasElement;
    resolve(parts: PersonParts | null): void;
    reject(reason: unknown): void;
}

interface Hand {
    worker: Worker;
    /** Who it has begun and not finished. */
    jobs: Map<number, Job>;
    /** How many things it has been asked to do and hasn't answered yet. */
    asked: number;
    /** Goes off if it has been silent for too long. */
    alarm?: ReturnType<typeof setTimeout>;
}

/** Someone may wait for their pictures while their worker begins the next person, but no more than that, as each takes up memory. */
const MOST_BEGUN = 2;
/** A worker that hasn't answered for this long, in milliseconds, is given up on. Building someone takes far less, even on a slow phone. */
const SILENT_FOR = 20_000;
/** After a phone has been locked, answers may only just be coming in. So a silent worker gets this much longer. */
const LAST_CHANCE = 1000;
/** With nothing left to build, workers are kept for this long, in milliseconds. */
const LINGER = 5000;

/** Leaves some of the device for the page, which has work of its own, and doesn't fill a phone's memory. */
export function workersFor({ cores = 2, memory = 8, phone }: { cores?: number; memory?: number; phone: boolean }): number {
    const most = memory <= 2 ? 2 : phone ? 4 : 6;
    return Math.max(1, Math.min(most, cores - 1));
}

export class Workshop {
    private readonly tools: WorkshopTools;
    readonly painter: Painter<HTMLCanvasElement>;
    private hands: Hand[] = [];
    /** Not begun yet, in the order they were asked for. */
    private queue: Job[] = [];
    private lastId = 0;
    /** Workers can't be started here, or one has failed. */
    private alone = false;
    private buildingHere = false;
    private closing: ReturnType<typeof setTimeout> | undefined;
    /** How many people had to be built on the page after all. */
    madeHere = 0;
    /** Told how long each person took a worker, by a build that measures itself. */
    timed: ((took: Took) => void) | null = null;

    constructor(tools: WorkshopTools) {
        this.tools = tools;
        this.painter = new Painter(tools.newCanvas);
    }

    /** How many workers it uses. */
    get size(): number {
        return this.alone ? 0 : this.tools.workers;
    }

    /** Builds someone. They may be finished in any order. null if they were no longer wanted. */
    make(order: Order): Promise<PersonParts | null> {
        return new Promise((resolve, reject) => {
            this.queue.push({ ...order, id: ++this.lastId, resolve, reject });
            this.start();
            this.handOut();
        });
    }

    /** Builds someone at once, on the page, without simpler versions. The page stands still meanwhile. */
    makeHere(recipe: Recipe, close: boolean): PersonParts {
        const { shape, armNeed } = buildShape(recipe, close);
        return { shape, armNeed, simpler: null, paint: this.painter.paint(recipe, close) };
    }

    /** Starts the workers before there's anything to do, as that takes a moment too. */
    start(): void {
        clearTimeout(this.closing);
        while (!this.alone && this.hands.length < this.tools.workers) {
            try {
                this.hire();
            } catch {
                this.alone = true;
            }
        }
    }

    /** Stops the workers. More are started if there's ever more to build. */
    close(): void {
        clearTimeout(this.closing);
        for (const hand of [...this.hands]) { this.dismiss(hand); }
        this.handOut();
    }

    private hire(): void {
        const worker = this.tools.startWorker();
        const hand: Hand = { worker, jobs: new Map(), asked: 0 };
        worker.addEventListener('message', ({ data }: MessageEvent<FromWorker>) => this.hear(hand, data));
        const fail = () => this.workAlone(hand);
        worker.addEventListener('error', (event) => {
            event.preventDefault();
            fail();
        });
        worker.addEventListener('messageerror', fail);
        this.hands.push(hand);
    }

    /** Stops a worker. Whoever it had begun goes back to the front of the queue. */
    private dismiss(hand: Hand): void {
        clearTimeout(hand.alarm);
        hand.worker.terminate();
        this.hands = this.hands.filter((other) => other !== hand);
        this.queue.unshift(...hand.jobs.values());
        hand.jobs.clear();
    }

    private ask(hand: Hand, message: ToWorker, moved: Transferable[] = []): void {
        hand.asked++;
        hand.worker.postMessage(message, moved);
        this.expect(hand);
    }

    /** Gives up on a worker that stays silent from now on, if it has something to do. */
    private expect(hand: Hand): void {
        clearTimeout(hand.alarm);
        if (!hand.asked) { return; }
        hand.alarm = setTimeout(() => { hand.alarm = setTimeout(() => this.workAlone(hand), LAST_CHANCE); }, SILENT_FOR);
    }

    /** One worker has failed, so the others most likely would too: those that are left finish what they've begun, and get no more. */
    private workAlone(hand: Hand): void {
        this.alone = true;
        this.dismiss(hand);
        this.handOut();
    }

    private hear(hand: Hand, message: FromWorker): void {
        if (message.kind !== 'look') { hand.asked--; }
        this.expect(hand);
        const job = hand.jobs.get(message.id);
        if (job) { this.goOn(hand, job, message); }
        this.handOut();
    }

    private goOn(hand: Hand, job: Job, message: FromWorker): void {
        switch (message.kind) {
            case 'look':
                void this.look(hand, job, message.loose);
                // while the graphics chip and the worker are busy with them
                if (!message.paints) { job.paint = this.painter.paint(job.recipe, job.close); }
                break;
            case 'waiting':
                break;
            case 'done':
                hand.jobs.delete(job.id);
                this.timed?.(message.took);
                this.finish(job, message.parts);
                break;
            case 'failed':
                hand.jobs.delete(job.id);
                void this.makeSlowly(job);
                break;
        }
    }

    private async look(hand: Hand, job: Job, loose: LooseTriangles): Promise<void> {
        try {
            const pictures = await this.tools.photographer.take(loose);
            if (hand.jobs.has(job.id)) { this.ask(hand, { kind: 'pictures', id: job.id, pictures }, [pictures.buffer]); }
        } catch (reason) {
            hand.jobs.delete(job.id);
            job.reject(reason);
        }
    }

    private finish({ close, paint: painted, recipe, resolve }: Job, { paint, ...parts }: Extract<FromWorker, { kind: 'done' }>['parts']): void {
        resolve({ ...parts, paint: paint ?? painted ?? this.painter.paint(recipe, close) });
    }

    /** Gives every worker with nothing to do the next person who is still wanted. */
    private handOut(): void {
        for (const hand of this.alone ? [] : this.hands) {
            if (hand.asked || hand.jobs.size >= MOST_BEGUN) { continue; }
            const job = this.next();
            if (!job) { break; }
            hand.jobs.set(job.id, job);
            const { id, recipe, close, simpler } = job;
            this.ask(hand, { kind: 'begin', id, recipe, close, simpler });
        }
        if (this.alone || !this.hands.length) { void this.buildQueueHere(); }
        if (this.hands.length && !this.queue.length && this.hands.every(({ jobs }) => !jobs.size)) {
            clearTimeout(this.closing);
            this.closing = setTimeout(() => this.close(), LINGER);
        }
    }

    private next(): Job | undefined {
        for (;;) {
            const job = this.queue.shift();
            if (!job || !job.wanted || job.wanted()) { return job; }
            job.resolve(null);
        }
    }

    /** Without workers, builds everyone here, and gives the page a moment after each. */
    private async buildQueueHere(): Promise<void> {
        if (this.buildingHere) { return; }
        this.buildingHere = true;
        for (let job = this.next(); job; job = this.next()) {
            await this.makeSlowly(job);
        }
        this.buildingHere = false;
    }

    private async makeSlowly({ recipe, close, simpler, resolve, reject }: Job): Promise<void> {
        try {
            this.madeHere++;
            await new Promise<void>((next) => { setTimeout(next, 0); });
            const parts = this.makeHere(recipe, close);
            if (simpler) {
                const pictures = await this.tools.photographer.take(loosen(parts.shape));
                parts.simpler = simplify(parts.shape, markSeen(pictures, parts.shape), LEVEL_TRIANGLES);
            }
            resolve(parts);
        } catch (reason) {
            reject(reason);
        }
    }
}
