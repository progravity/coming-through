// Runs in the background and builds people for workshop.ts, a step at a time. What it makes is moved to the page, never copied.
import { LEVEL_TRIANGLES, loosen, markSeen, Painter, type PersonParts, type Pictures } from './person-parts.ts';
import type { Recipe } from './recipe.ts';
import { buildShape, type BuiltShape } from './shape.ts';
import { simplify } from './simplify.ts';
import type { FromWorker, Took, ToWorker } from './workshop.ts';

/** Someone whose shape is built. Those in the crowd wait here until the page has taken their pictures. */
interface Begun extends BuiltShape {
    paint: ImageBitmap | null;
    took: Took;
}

const begun = new Map<number, Begun>();
const newCanvas = (size: number) => new OffscreenCanvas(size, size);
const painter = paintsLikeThePage() ? new Painter(newCanvas) : null;
/** Only builds that measure themselves look at the time; see scripts/phone.mjs. */
const now = import.meta.env.VITE_MEASURE_TO ? () => performance.now() : () => 0;

/**
 * Whether people painted here come out just as they do on the page. Some browsers can't paint in the background at all. In Chrome,
 * a clip has hard edges here and smooth ones on the page, which shows around people's eyes. So this looks at the edge of one.
 */
function paintsLikeThePage(): boolean {
    const context = typeof OffscreenCanvas === 'function' && newCanvas(3).getContext('2d', { willReadFrequently: true });
    if (!context) { return false; }
    context.beginPath();
    context.rect(0, 0, 1.5, 3);
    context.clip();
    context.fillRect(0, 0, 3, 3);
    const halfway = context.getImageData(1, 1, 1, 1).data[3];
    return halfway > 64 && halfway < 192;
}

const answer = (message: FromWorker, moved: Transferable[] = []): void => postMessage(message, { transfer: moved });

async function begin(id: number, recipe: Recipe, close: boolean, simpler: boolean): Promise<void> {
    const start = now();
    const built = buildShape(recipe, close);
    const shaped = now();
    if (simpler) {
        const loose = loosen(built.shape);
        answer({ kind: 'look', id, loose, paints: painter !== null }, [loose.positions.buffer]);
    }
    const painting = now();
    const paint = painter && await createImageBitmap(painter.paint(recipe, close), { imageOrientation: 'flipY' });
    const person: Begun = { ...built, paint, took: { shape: shaped - start, paint: now() - painting, levels: 0 } };
    if (simpler) {
        begun.set(id, person);
        answer({ kind: 'waiting', id });
    } else {
        finish(id, person, null);
    }
}

function simplifySeen(id: number, pictures: Pictures): void {
    const person = begun.get(id)!;
    begun.delete(id);
    const start = now();
    const simpler = simplify(person.shape, markSeen(pictures, person.shape), LEVEL_TRIANGLES);
    person.took.levels = now() - start;
    finish(id, person, simpler);
}

function finish(id: number, { shape, armNeed, paint, took }: Begun, simpler: PersonParts['simpler']): void {
    const moved: Transferable[] = [...Object.values(shape), ...(simpler ?? [])].map(({ buffer }) => buffer);
    if (paint) { moved.push(paint); }
    answer({ kind: 'done', id, parts: { shape, armNeed, simpler, paint }, took }, moved);
}

addEventListener('message', async ({ data }: MessageEvent<ToWorker>) => {
    try {
        if (data.kind === 'begin') {
            await begin(data.id, data.recipe, data.close, data.simpler);
        } else {
            simplifySeen(data.id, data.pictures);
        }
    } catch {
        // the page builds this one itself, and any real mistake shows up there
        begun.delete(data.id);
        answer({ kind: 'failed', id: data.id });
    }
});
