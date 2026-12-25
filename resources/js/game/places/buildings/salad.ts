import { lerp } from '../../shared/math.ts';
import { pick, rng } from '../../shared/seeded-random.ts';
import { awning } from '../awning.ts';
import { CREAM, PAVING, WHITE } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { RESTAURANT, type Restaurant } from './building.ts';
import { band, door, wallWindow, walls } from './parts.ts';

const { abs, cos, hypot, sin, sqrt } = Math;

const GREEN = '#5a9e6a';
const PALE_GREEN = '#cdeaa0';
const { depth, height } = RESTAURANT;

/** Lower than the others, because of the glasshouse on top. */
const WALLS = { ...RESTAURANT, height: height - 0.7 };

export const salad: Restaurant = {
    name: 'Salad garden',
    kind: 'restaurant',
    door: 0,
    tables: '#7ac06a',
    build(kit) {
        walls(kit, WALLS, { color: '#e6b57a', tile: 'planks' });
        band(kit, RESTAURANT, { y: 0, height: 0.4, out: 0.06, color: PAVING, tile: 'stone' });
        band(kit, RESTAURANT, { y: height - 0.78, height: 0.2, out: 0.14, color: CREAM });
        kit.at([0, height - 0.58, -depth / 2], () => glasshouse(kit));
        door(kit, { x: 0, width: 1.4, height: 2.4, color: GREEN, trim: CREAM });
        for (const side of [-1, 1]) {
            wallWindow(kit, { x: side * 2.6, y: 0.95, width: 2.4, height: 1.55, tile: 'show-diner', color: CREAM, panes: 3, box: GREEN });
            // ivy up the corner
            kit.at([side * 4.12, 1.7, 0.1], () => {
                for (let i = 0; i < 6; i++) {
                    kit.at([0, i * 0.34 - 1.4, 0], () => {
                        kit.puff([0.26, 0.24, 0.2], { color: ['#74bb5c', '#86ca68', '#66b05c'][i % 3], tile: 'leaf', around: 10, up: 7, seed: i + side, lump: 0.15 });
                    });
                }
            });
        }
        awning(kit, { width: 7.4, y: 3.3, z: 0.06, out: 1.25, fall: 0.42, colors: [GREEN, GREEN, PALE_GREEN, PALE_GREEN] });
        kit.at([0, height - 0.5, -0.2], () => {
            kit.box(1.7, 0.5, 1.0, { color: GREEN, round: 0.06 });
            kit.at([0, 0.5, 0.05], () => saladBowl(kit), { tip: 0.1, scale: 1.25 });
        });
    },
};

function glasshouse(kit: ShapeKit): void {
    /** Half its width and length, the top of its walls, and how much higher the ridge is. */
    const half = 3.7;
    const long = 3.4;
    const wall = 0.55;
    const rise = 1.75;
    const roofAt = (x: number) => wall + rise * (1 - abs(x) / half);
    for (const side of [-1, 1]) {
        kit.sheet((u, v) => [side * lerp(half, 0.05, v), rise * v + wall, lerp(-long, long, u)], 6, 1, { color: WHITE, tile: 'glass', onTile: (u, v) => [u * 3, v] });
        kit.sheet((u, v) => [side * half, v * 0.58, lerp(-long, long, u)], 2, 1, { tile: 'glass', onTile: (u, v) => [u * 3, v] });
        for (let i = 0; i <= 6; i++) {
            const z = -long + i * 6.8 / 6;
            kit.tube([[side * 3.72, 0, z], [side * 3.72, 0.57, z], [side * 0.02, 2.33, z]], 0.045, { color: CREAM, steps: 8, sides: 5, tension: 0 });
        }
        kit.tube([[side * 3.72, 0.57, -long], [side * 3.72, 0.57, long]], 0.05, { color: CREAM, steps: 1, sides: 6 });
        kit.tube([[side * 1.86, 1.46, -long], [side * 1.86, 1.46, long]], 0.035, { color: CREAM, steps: 1, sides: 5 });
    }
    for (const z of [-3.41, 3.41]) {
        kit.sheet((u, v) => {
            const x = lerp(-half, half, u);
            return [x, v * roofAt(x), z];
        }, 12, 1, { tile: 'glass', onTile: (u, v) => [u * 2, v] });
    }
    for (const x of [-1.85, 0, 1.85]) {
        kit.tube([[x, 0, 3.44], [x, roofAt(x), 3.44]], 0.04, { color: CREAM, steps: 1, sides: 5 });
    }
    kit.tube([[0, 2.34, -3.5], [0, 2.34, 3.5]], 0.07, { color: CREAM, steps: 1, sides: 6 });
}

/** Leaves heaped in a wooden bowl, with tomatoes and cucumber. */
function saladBowl(kit: ShapeKit): void {
    kit.spin([[0, 0], [0.3, 0], [0.34, 0.06], [0.66, 0.34], [0.82, 0.66], [0.77, 0.67], [0.6, 0.5], [0, 0.46]], { color: '#d9a066', tile: 'planks', sides: 24, crease: 0.2 });
    const random = rng(8);
    for (let i = 0; i < 34; i++) {
        // a spiral that spreads them evenly, highest in the middle
        const angle = i * 2.4;
        const out = sqrt(i / 34) * 0.62;
        kit.at([sin(angle) * out, 0.62 + (0.66 - out) * 0.5 + random() * 0.06, cos(angle) * out], () => {
            kit.puff([0.2, 0.1, 0.17], { color: pick(random, ['#6fb84a', '#8ccf5a', '#5a9e4a', '#a5d86a']), around: 9, up: 6, lump: 0.28, seed: i });
        }, { turn: random() * 6, tip: random() * 0.7 - 0.35, roll: random() * 0.7 - 0.35 });
    }
    for (const [x, z] of [[0.3, 0.36], [-0.34, 0.3], [0.02, 0.52], [-0.1, 0.02], [0.42, -0.1]]) {
        kit.at([x, 0.88 + (0.6 - hypot(x, z)) * 0.2, z], () => kit.ball(0.13, { color: '#e2402f', rings: 7, sides: 11 }));
    }
    for (const [x, z] of [[0.06, 0.28], [-0.42, -0.02]]) {
        kit.at([x, 0.95, z], () => kit.spin([[0.13, 0], [0.13, 0.035], [0.11, 0.045], [0, 0.045]], { color: PALE_GREEN, sides: 14 }), { tip: 0.7, roll: 0.2 });
    }
}
