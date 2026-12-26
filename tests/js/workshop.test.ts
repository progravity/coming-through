// Where people are built. Real workers need a browser, so these stand in for them and answer when they're told to. That what
// workers build is exactly the same is for scripts/people-fingerprints.mjs to check.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { loosen, markSeen, type PersonParts } from '../../resources/js/game/people/person-parts.ts';
import { rollPerson } from '../../resources/js/game/people/recipe.ts';
import { buildShape } from '../../resources/js/game/people/shape.ts';
import { type FromWorker, type ToWorker, workersFor, Workshop, type WorkshopTools } from '../../resources/js/game/people/workshop.ts';
import { recordingCanvas } from './people/recording-canvas.ts';

const RECIPE = rollPerson(3);
const SHAPE = buildShape(RECIPE, false).shape;
const NO_TOOK = { shape: 0, paint: 0, levels: 0 };
const BITMAP = {} as ImageBitmap;

class StandIn {
    asked: ToWorker[] = [];
    stopped = false;
    private readonly listeners = new Map<string, (event: object) => void>();

    addEventListener(kind: string, listener: (event: object) => void): void {
        this.listeners.set(kind, listener);
    }

    postMessage(message: ToWorker): void {
        this.asked.push(message);
    }

    terminate(): void {
        this.stopped = true;
    }

    say(data: FromWorker): void {
        if (!this.stopped) { this.listeners.get('message')!({ data }); }
    }

    break(): void {
        this.listeners.get('error')!({ preventDefault() {} });
    }

    /** Finishes whoever it was asked for last. */
    finish(armNeed = 0, paint: ImageBitmap | null = BITMAP): void {
        const { id } = this.asked.at(-1)!;
        this.say({ kind: 'done', id, parts: { shape: SHAPE, armNeed, simpler: null, paint }, took: NO_TOOK });
    }
}

const newCanvas = () => ({ getContext: () => recordingCanvas().context }) as unknown as HTMLCanvasElement;
const everyTriangle = () => Promise.resolve(Uint32Array.from({ length: SHAPE.indices.length / 3 }, (_, i) => i + 1));

function open(tools: Partial<WorkshopTools> = {}) {
    const workers: StandIn[] = [];
    const startWorker = () => {
        const worker = new StandIn();
        workers.push(worker);
        return worker as unknown as Worker;
    };
    const workshop = new Workshop({ startWorker, workers: 2, newCanvas, photographer: { take: everyTriangle }, ...tools });
    const make = (more: { simpler?: boolean; wanted?(): boolean } = {}) => workshop.make({ recipe: RECIPE, close: false, simpler: false, ...more });
    return { workshop, workers, make };
}

const settled = () => new Promise<void>((resolve) => { setImmediate(resolve); });

/** Lets time go by until someone is built on the page. */
async function builtHere(parts: Promise<PersonParts | null>): Promise<PersonParts> {
    let made: PersonParts | null = null;
    void parts.then((result) => { made = result; });
    for (let i = 0; i < 20 && !made; i++) {
        mock.timers.tick(1);
        await settled();
    }
    return made!;
}

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => mock.timers.reset());

test('several workers build at once, and everyone gets the person they asked for, whichever is finished first', async () => {
    const { workers, make } = open();
    const orders = [make(), make(), make()];
    assert.deepEqual(workers.map(({ asked }) => asked.length), [1, 1]);

    workers[1].finish(2);
    workers[1].finish(3);
    workers[0].finish(1);

    assert.deepEqual((await Promise.all(orders)).map((parts) => parts!.armNeed), [1, 2, 3]);
});

test('a worker goes on with others while someone has their pictures taken, but never holds more than three', async () => {
    const { workers, make } = open({ workers: 1, photographer: { take: () => new Promise(() => {}) } });
    for (let i = 0; i < 4; i++) { void make({ simpler: true }); }
    const [worker] = workers;
    const loose = loosen(SHAPE);
    for (const id of [1, 2, 3]) {
        worker.say({ kind: 'look', id, loose, paints: true });
        worker.say({ kind: 'waiting', id });
    }

    assert.deepEqual(worker.asked.map(({ kind, id }) => `${kind} ${id}`), ['begin 1', 'begin 2', 'begin 3']);
});

test('someone the worker cannot paint is painted on the page', async () => {
    const { workers, make } = open();
    const person = make();
    workers[0].finish(0, null);

    assert.notEqual((await person)!.paint, BITMAP);
    assert.ok((await person)!.paint);
});

test('people nobody wants any more are not begun', async () => {
    const { workers, make } = open({ workers: 1 });
    let wanted = true;
    const orders = [make({ wanted: () => wanted }), make({ wanted: () => wanted }), make()];
    wanted = false;
    workers[0].finish(1);
    workers[0].finish(3);

    assert.deepEqual((await Promise.all(orders)).map((parts) => parts && parts.armNeed), [1, null, 3]);
});

test('without workers people are built on the page, simpler versions and all', async () => {
    const { workshop, make } = open({ startWorker() { throw new Error('No workers here.'); } });
    const { shape, simpler } = await builtHere(make({ simpler: true }));

    assert.deepEqual(shape, SHAPE);
    assert.equal(simpler!.length, 3);
    assert.equal(workshop.madeHere, 1);
});

test('whoever a worker had begun when it broke is built on the page', async () => {
    const { workers, make } = open({ workers: 1 });
    const person = make();
    workers[0].break();

    assert.deepEqual((await builtHere(person)).shape, SHAPE);
    assert.ok(workers[0].stopped);
});

test('a worker that says nothing for a long time is given up on', async () => {
    const { workshop, workers, make } = open({ workers: 1 });
    const person = make();
    mock.timers.tick(19_000);
    assert.ok(!workers[0].stopped);
    mock.timers.tick(1500);
    mock.timers.tick(1500);

    assert.ok(workers[0].stopped);
    assert.deepEqual((await builtHere(person)).shape, SHAPE);
    assert.equal(workshop.madeHere, 1);
});

test('one person who could not be built in the background is built on the page, and the worker goes on', async () => {
    const { workers, make } = open({ workers: 1 });
    const person = make();
    workers[0].say({ kind: 'failed', id: 1 });
    assert.deepEqual((await builtHere(person)).shape, SHAPE);

    const next = make();
    workers[0].finish(5);
    assert.equal((await next)!.armNeed, 5);
});

test('workers stop when there has been nothing to build for a while, and start again when there is', async () => {
    const { workers, make } = open({ workers: 1 });
    const person = make();
    workers[0].finish();
    await person;
    mock.timers.tick(6000);
    assert.ok(workers[0].stopped);

    const next = make();
    assert.equal(workers.length, 2);
    workers[1].finish(7);
    assert.equal((await next)!.armNeed, 7);
});

test('the page keeps a processor core, and phones and small memories get fewer workers', () => {
    assert.equal(workersFor({ cores: 12, phone: false }), 6);
    assert.equal(workersFor({ cores: 4, phone: false }), 3);
    assert.equal(workersFor({ cores: 8, phone: true }), 4);
    assert.equal(workersFor({ cores: 8, memory: 2, phone: true }), 2);
    assert.equal(workersFor({ cores: 1, phone: true }), 1);
    assert.equal(workersFor({ phone: true }), 1);
});

test('a triangle counts as seen if it is in any of the pictures', () => {
    const pictures = Uint32Array.from([0, 0xFF000002, 0xFF000002, 0, 0xFF000001]);
    assert.deepEqual([...markSeen(pictures, { ...SHAPE, indices: SHAPE.indices.slice(0, 9) })], [1, 1, 0]);
});
