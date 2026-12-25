// What a tile's painter draws. Node has no canvas, so this is the list of everything drawn rather than the picture.
import { rng } from '../../../resources/js/game/shared/seeded-random.ts';
import { digest } from '../people/fingerprint.ts';
import { recordingCanvas } from '../people/recording-canvas.ts';
import type { TilePainter } from './record.ts';

export async function tileDrawings(tiles: TilePainter[]): Promise<Record<string, string>> {
    const prints: Record<string, string> = {};
    for (const [i, { name, meters, paint }] of tiles.entries()) {
        const color = recordingCanvas();
        const mask = recordingCanvas();
        paint(color.context, mask.context, rng(i));
        prints[`${i} ${name}`] = `${meters} ${await digest(color.drawn)} ${await digest(mask.drawn)}`;
    }
    return prints;
}
