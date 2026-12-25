// What walls, roofs, wood, cloth and the ground are made of.
import { fillEllipse } from '../../shared/canvas.ts';
import { TAU } from '../../shared/math.ts';
import { pick } from '../../shared/seeded-random.ts';
import { MILK } from '../palette.ts';
import { acrossEdges, disc, fadeDown, fillAll, keepColors, type Paint, roundedBox, SHADE, strokes, TILE } from './painting.ts';

const { cos, floor, PI, sin } = Math;

/** Lines and grain in wood. */
const GRAIN = '#6d5a72';

export const plain: Paint = (c, _mask, random) => {
    strokes(c, random, { count: 60, color: SHADE, width: 26, length: 90, angle: 0.1, alpha: 0.05 });
};

export const planks: Paint = (c, _mask, random) => {
    const wide = TILE / 8;
    for (let i = 0; i < 8; i++) {
        const top = i * wide;
        c.fillStyle = pick(random, ['#fff', '#f1ebe4', '#f8f3ee', '#e9e1da']);
        c.fillRect(0, top, TILE, wide);
        const joint = random() * TILE;
        c.fillStyle = GRAIN;
        c.globalAlpha = 0.5;
        c.fillRect(0, top, TILE, 3.5);
        c.fillRect(joint, top, 3.5, wide);
        // the lit edge below the gap
        c.globalAlpha = 0.75;
        c.fillStyle = '#fff';
        c.fillRect(0, top + 4, TILE, 3);
        c.globalAlpha = 0.16;
        c.strokeStyle = GRAIN;
        c.lineWidth = 2.2;
        for (let k = 0; k < 4; k++) {
            const y = top + 14 + random() * 42;
            const start = random() * 6;
            c.beginPath();
            for (let x = 0; x <= TILE; x += 16) { c.lineTo(x, y + sin(x / TILE * TAU + start) * 4); }
            c.stroke();
        }
        c.globalAlpha = 1;
    }
};

export const siding: Paint = (c) => {
    for (let i = 0; i < 8; i++) {
        fadeDown(c, [[0, '#fff'], [0.8, '#f4eff2'], [0.86, '#c9bfd2'], [1, '#a99db9']], i * 64, 64);
    }
};

export const brick: Paint = (c, mask, random) => {
    fillAll(c, '#efe0c9');
    keepColors(mask);
    const height = TILE / 12;
    const shadeFor = (roll: number) => {
        if (roll < 0.16) { return '#d9cfd8'; }
        if (roll < 0.3) { return '#fff'; }
        return roll < 0.6 ? '#f2e9ea' : '#e7dce0';
    };
    for (let row = 0; row < 12; row++) {
        for (let i = -1; i < 6; i++) {
            const x = i * 102.4 + (row % 2) * 51.2;
            const y = row * height;
            roundedBox(c, x + 4, y + 4, 94, height - 8, 6, shadeFor(random()));
            roundedBox(mask, x + 4, y + 4, 94, height - 8, 6, '#fff');
        }
    }
};

export const shingle: Paint = (c) => {
    fillAll(c, '#a294b4');
    // from the bottom up, so each row covers the top of the one below
    for (let row = 8; row >= -1; row--) {
        for (let i = -1; i < 9; i++) {
            const x = i * 64 + (row & 1) * 32;
            const y = row * 64;
            roundedBox(c, x + 1, y, 62, 84, [0, 0, 31, 31], '#8b7da0');
            // & 7 makes both ends of a row the same shade, where the tile repeats
            const shade = ['#fff', '#eee6ec', '#f7f2f4', '#e3d9e3'][((i & 7) * 5 + row * 3 + 40) % 4];
            roundedBox(c, x + 2.5, y - 4, 59, 82, [0, 0, 29, 29], shade);
        }
    }
};

export const stucco: Paint = (c, _mask, random) => {
    strokes(c, random, { count: 46, color: SHADE, width: 40, length: 70, angle: 0.7, alpha: 0.055 });
    strokes(c, random, { count: 90, color: '#fff', width: 14, length: 40, angle: 0.5, alpha: 0.5 });
    for (let i = 0; i < 260; i++) {
        c.globalAlpha = 0.1;
        disc(c, random() * TILE, random() * TILE, 1 + random() * 2.4, SHADE);
    }
    c.globalAlpha = 1;
};

export const stone: Paint = (c, _mask, random) => {
    fillAll(c, '#9c90ad');
    const height = 102.4;
    for (let row = 0; row < 5; row++) {
        const joints = [0, 0.28 + random() * 0.1, 0.62 + random() * 0.1, 1];
        const start = random() * 400;
        for (let i = 0; i < 3; i++) {
            for (const repeat of [-TILE, 0]) {
                const x = joints[i] * TILE + start + repeat;
                const width = (joints[i + 1] - joints[i]) * TILE;
                const shade = ['#fff', '#efe9ee', '#f7f3f3', '#e4dce4'][(i * 2 + row) % 4];
                roundedBox(c, x + 3, row * height + 3, width - 6, height - 6, 14, shade);
            }
        }
    }
};

export const stripe: Paint = (c, mask) => {
    keepColors(mask);
    fillAll(c, MILK);
    for (let i = 0; i < 2; i++) {
        c.fillStyle = '#fff';
        mask.fillStyle = '#fff';
        c.fillRect(i * 256, 0, 128, TILE);
        mask.fillRect(i * 256, 0, 128, TILE);
    }
};

export const metal: Paint = (c, _mask, random) => {
    strokes(c, random, { count: 40, color: SHADE, width: 6, length: 160, angle: 0, alpha: 0.07 });
};

export const slats: Paint = (c, _mask, random) => {
    for (let i = 0; i < 8; i++) {
        c.fillStyle = ['#fff', '#f0eae6', '#e8dfda'][i % 3];
        c.fillRect(i * 64, 0, 64, TILE);
        c.fillStyle = '#5d4a68';
        c.globalAlpha = 0.75;
        c.fillRect(i * 64, 0, 9, TILE);
        c.globalAlpha = 1;
    }
    strokes(c, random, { count: 46, color: GRAIN, width: 2, length: 120, angle: PI / 2, alpha: 0.16 });
};

export const paving: Paint = (c, _mask, random) => {
    fillAll(c, '#ddd2d6');
    for (let row = 0; row < 4; row++) {
        for (let i = -1; i < 4; i++) {
            const x = i * 128 + (row % 2) * 64;
            const shade = pick(random, ['#fff', '#faf6f3', '#fdfaf6', '#f5f0ee', '#fbf7f4']);
            // a stone cut in two by the edge is the same shade on both sides
            const cut = i === -1 || i === 3;
            roundedBox(c, x + 1.6, row * 128 + 1.6, 124.8, 124.8, 7, cut ? ['#fff', '#f3eeec'][row % 2] : shade);
        }
    }
    strokes(c, random, { count: 26, color: SHADE, width: 18, length: 60, angle: 0.4, alpha: 0.035 });
};

export const grass: Paint = (c, _mask, random) => {
    strokes(c, random, { count: 60, color: '#b8d4a0', width: 60, length: 80, angle: 0.3, alpha: 0.35 });
    for (let i = 0; i < 90; i++) {
        const x = random() * 480 + 16;
        const y = random() * 480 + 20;
        c.strokeStyle = random() < 0.5 ? '#fff' : '#9fbf8a';
        c.globalAlpha = 0.55;
        c.lineWidth = 2.6;
        c.lineCap = 'round';
        // a tuft of three blades, the middle one taller
        for (const lean of [-4, 0, 4]) {
            c.beginPath();
            c.moveTo(x + lean * 0.5, y);
            c.lineTo(x + lean, y - 9 - (lean ? 0 : 4));
            c.stroke();
        }
    }
    c.globalAlpha = 1;
};

export const leaf: Paint = (c, _mask, random) => {
    fillAll(c, '#eef4e2');
    for (let i = 0; i < 380; i++) {
        const middleX = random() * TILE;
        const middleY = random() * TILE;
        const turn = random() * TAU;
        const length = 12 + random() * 12;
        c.fillStyle = pick(random, ['#fff', '#fbfdf0', '#dfead2', '#d3e2cc']);
        acrossEdges(middleX, middleY, 30, (x, y) => fillEllipse(c, x, y, length, length * 0.55, turn));
    }
};

export const bark: Paint = (c, _mask, random) => {
    strokes(c, random, { count: 60, color: GRAIN, width: 7, length: 110, angle: PI / 2, alpha: 0.3 });
    strokes(c, random, { count: 30, color: '#fff', width: 6, length: 90, angle: PI / 2, alpha: 0.5 });
};

export const check: Paint = (c, mask) => {
    keepColors(mask);
    fillAll(c, MILK);
    c.fillStyle = '#fff';
    mask.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
            if ((i + j) % 2) {
                c.fillRect(i * 128, j * 128, 128, 128);
                mask.fillRect(i * 128, j * 128, 128, 128);
            }
        }
    }
};

export const bloom: Paint = (c, mask, random) => {
    keepColors(mask);
    fillAll(c, '#4f9a4e');
    for (let i = 0; i < 260; i++) {
        c.fillStyle = pick(random, ['#66b257', '#3f8748', '#7cc163']);
        fillEllipse(c, random() * TILE, random() * TILE, 22, 10, random() * TAU);
    }
    // two in three flowers take the object's color, and the rest are cream
    const flowers = [{ petals: '#fff', own: '#fff' }, { petals: '#fff6d8', own: '#000' }, { petals: '#fff', own: '#fff' }];
    for (let i = 0; i < 70; i++) {
        const middleX = random() * TILE;
        const middleY = random() * TILE;
        const size = 11 + random() * 7;
        const { petals, own } = flowers[floor(random() * 3)];
        acrossEdges(middleX, middleY, 30, (x, y) => {
            for (const [canvas, color] of [[c, petals], [mask, own]] as const) {
                for (let p = 0; p < 5; p++) {
                    disc(canvas, x + cos(p * TAU / 5) * size, y + sin(p * TAU / 5) * size, size * 0.72, color);
                }
            }
            disc(c, x, y, size * 0.5, '#ffc93d');
            disc(mask, x, y, size * 0.5, '#000');
        });
    }
};

export const waffle: Paint = (c) => {
    c.strokeStyle = '#a8703a';
    c.lineWidth = 34;
    c.globalAlpha = 0.55;
    for (const middle of [-TILE, 0, TILE]) {
        for (const slope of [1, -1]) {
            c.beginPath();
            c.moveTo(256 + middle - TILE, slope > 0 ? -256 : 768);
            c.lineTo(256 + middle + TILE, slope > 0 ? 768 : -256);
            c.stroke();
        }
    }
    c.globalAlpha = 1;
};

export const soil: Paint = (c, _mask, random) => {
    strokes(c, random, { count: 90, color: '#5a4360', width: 16, length: 14, angle: 0, alpha: 0.3 });
};

/** Left white. The material lights this one fully. */
export const glow: Paint = () => {};
