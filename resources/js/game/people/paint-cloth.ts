// Painting cloth: patterns and printed designs.
import { fillCircle, fillEllipse, tracePath, type Pixel } from '../shared/canvas.ts';
import { tint } from '../shared/colors.ts';
import { TAU } from '../shared/math.ts';
import type { Random } from '../shared/seeded-random.ts';
import { AREAS, type AreaName } from './atlas.ts';
import type { Cloth, Pattern } from './recipe.ts';

const { sin, cos, PI } = Math;

type PaintPattern = (c: CanvasRenderingContext2D, area: AreaName, cloth: Cloth, random: Random, scale: number) => void;

const PAINT_PATTERN: Partial<Record<Pattern, PaintPattern>> = {
    stripes(c, area, { col2 }, _random, scale) {
        const [x, y, width, height] = AREAS[area];
        const count = 17 * height / 288 * scale;
        c.fillStyle = col2;
        for (let i = 0; i < count; i++) {
            c.fillRect(x, y + (i + 0.25) * height / count, width, height / count * 0.42);
        }
    },
    wide(c, area, { col2 }, _random, scale) {
        const [x, y, width, height] = AREAS[area];
        const count = 5 * height / 288 * scale;
        c.fillStyle = col2;
        for (let i = 0; i < count; i++) {
            c.fillRect(x, y + (i + 0.3) * height / count, width, height / count * 0.5);
        }
    },
    plaid(c, area, { col2 }, _random, scale) {
        const [x, y, width, height] = AREAS[area];
        const size = 32 * scale;
        // broad bands, thin lines along their edges, then thin light lines between them
        const bands = [
            { share: 0.42, alpha: 0.45, color: col2, offset: 0 },
            { share: 0.12, alpha: 0.8, color: tint(col2, 0.4), offset: 0 },
            { share: 0.05, alpha: 0.7, color: '#fff3d8', offset: 0.7 },
        ];
        for (const { share, alpha, color, offset } of bands) {
            c.globalAlpha = alpha;
            c.fillStyle = color;
            for (let i = 0; i * size < width; i++) {
                c.fillRect(x + i * size + size * offset, y, size * share, height);
            }
            for (let i = 0; i * size * 0.8 < height; i++) {
                c.fillRect(x, y + i * size * 0.8 + (offset ? size * 0.56 : 0), width, size * share * 0.8);
            }
        }
        c.globalAlpha = 1;
    },
    dots(c, area, { col2 }) {
        const [x, y, width, height] = AREAS[area];
        c.fillStyle = col2;
        for (let i = 0; i < width / 22; i++) {
            for (let j = 0; j < height / 18; j++) {
                fillEllipse(c, x + (i + (j % 2) / 2) * 22 + 5, y + j * 18 + 5, 3.6, 3);
            }
        }
    },
    floral(c, area, { col, col2 }, random) {
        const [x, y, width, height] = AREAS[area];
        for (let i = 0; i < width * height / 700; i++) {
            const flowerX = x + random() * width;
            const flowerY = y + random() * height;
            const size = 3 + random() * 3.4;
            const turn = random() * TAU;
            c.fillStyle = random() < 0.3 ? tint(col, 0.35, '#1c5a40') : col2;
            for (let petal = 0; petal < 5; petal++) {
                const angle = turn + petal * TAU / 5;
                fillEllipse(c, flowerX + cos(angle) * size, flowerY + sin(angle) * size * 0.85, size * 0.62, size * 0.5, angle);
            }
            c.fillStyle = '#ffe08a';
            fillCircle(c, flowerX, flowerY, size * 0.4);
        }
    },
    pin(c, area, { col2 }) {
        const [x, y, width, height] = AREAS[area];
        c.fillStyle = col2;
        c.globalAlpha = 0.55;
        for (let i = 0; i < width; i += 14) {
            c.fillRect(x + i, y, 2, height);
        }
        c.globalAlpha = 1;
    },
};

/** Fills an area with cloth. Two-tone, print and raglan depend on the garment, so paint-upper.ts adds those. */
export function paintFabric(c: CanvasRenderingContext2D, area: AreaName, cloth: Cloth, random: Random, scale = 1): void {
    const [x, y, width, height] = AREAS[area];
    c.fillStyle = cloth.col;
    c.fillRect(x, y, width, height);
    PAINT_PATTERN[cloth.pat]?.(c, area, cloth, random, scale);
}

type PaintEmblem = (c: CanvasRenderingContext2D, x: number, y: number, size: number, behind: string, random: Random) => void;

const EMBLEMS: PaintEmblem[] = [
    function settingSun(c, x, y, size, behind) {
        fillCircle(c, x, y, size * 0.42);
        c.fillStyle = behind;
        for (let i = 0; i < 4; i++) {
            c.fillRect(x - size, y + size * (0.02 + i * 0.13), size * 2, size * 0.05);
        }
    },
    function mountains(c, x, y, size) {
        tracePath(c, [
            [x - size * 0.7, y + size * 0.4], [x - size * 0.15, y - size * 0.45], [x + size * 0.15, y],
            [x + size * 0.32, y - size * 0.2], [x + size * 0.75, y + size * 0.4],
        ]);
        c.fill();
    },
    function waves(c, x, y, size) {
        for (let i = 0; i < 3; i++) {
            tracePath(c, Array.from({ length: 21 }, (_, j): Pixel => [
                x - size * 0.6 + j * size * 0.06,
                y + (i - 1) * size * 0.28 + sin(j * 0.95) * size * 0.08,
            ]));
            c.stroke();
        }
    },
    function star(c, x, y, size) {
        tracePath(c, Array.from({ length: 10 }, (_, i): Pixel => {
            const angle = i * PI / 5 - PI / 2;
            const reach = i % 2 ? size * 0.22 : size * 0.52;
            return [x + cos(angle) * reach, y + sin(angle) * reach];
        }));
        c.fill();
    },
    function number(c, x, y, size, _behind, random) {
        c.font = `800 ${size * 1.05}px sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(10 + Math.floor(random() * 89)), x, y);
    },
    function bolt(c, x, y, size) {
        tracePath(c, [
            [x + size * 0.1, y - size * 0.55], [x - size * 0.3, y + size * 0.08], [x, y + size * 0.08],
            [x - size * 0.12, y + size * 0.55], [x + size * 0.32, y - size * 0.1], [x + size * 0.02, y - size * 0.1],
        ]);
        c.fill();
    },
];

/** A simple printed design, picked by chance. */
export function paintEmblem(c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, behind: string, random: Random): void {
    c.fillStyle = color;
    c.strokeStyle = color;
    c.lineWidth = size * 0.12;
    EMBLEMS[Math.floor(random() * EMBLEMS.length)](c, x, y, size, behind, random);
}
