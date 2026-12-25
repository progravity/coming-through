// Painting hair: fine strands, and a band of shine that breaks up into points.
import { paintInside, tracePath } from '../shared/canvas.ts';
import { css, light, tint } from '../shared/colors.ts';
import { rng } from '../shared/seeded-random.ts';
import { AREAS } from './atlas.ts';

export function paintHair(c: CanvasRenderingContext2D, hairColor: string): void {
    const color = css(hairColor);
    const random = rng(7); // the same strands on everyone
    paintInside(c, AREAS.hair, ({ x, y, width, height }) => {
        const left = x(0);
        const top = y(0);
        c.fillStyle = color;
        c.fillRect(left, top, width, height);

        c.globalAlpha = 0.5;
        for (let i = 0; i < 46; i++) {
            const strandX = left + random() * width;
            const thick = 1 + random() * 3.2;
            c.fillStyle = random() < 0.5 ? tint(color, 0.3) : light(color, 0.14);
            const start = top + random() * height * 0.5;
            const length = height * (0.3 + random() * 0.6);
            c.beginPath();
            c.moveTo(strandX, start);
            c.quadraticCurveTo(strandX + thick, start + length / 2, strandX, start + length);
            c.quadraticCurveTo(strandX - thick, start + length / 2, strandX, start);
            c.fill();
        }

        c.globalAlpha = 0.3;
        c.fillStyle = light(color, 0.4);
        for (let i = 0; i < 17; i++) {
            if (i % 6 === 5) { continue; } // gaps between the patches of shine
            const patchX = left + (i + 0.15) * width / 17;
            const patchY = top + (27 + 3 * Math.sin(i * 1.7));
            tracePath(c, [
                [patchX, patchY],
                [patchX + width / 19, patchY],
                [patchX + width / 24, patchY + 6],
                [patchX + width / 40, patchY + 9 + random() * 5],
                [patchX + 1, patchY + 6],
            ]);
            c.fill();
        }
    });
}
