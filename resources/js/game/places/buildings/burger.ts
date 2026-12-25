import { lerp, TAU } from '../../shared/math.ts';
import { rng } from '../../shared/seeded-random.ts';
import { awning } from '../awning.ts';
import { CREAM, LAMPLIGHT, RED } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { RESTAURANT, type Restaurant } from './building.ts';
import { door, wallLamp, wallWindow, walls } from './parts.ts';

const { cos, PI, sin, sqrt } = Math;

const DINER_RED = '#d8432f';
const CHROME = '#c9d3da';
const STEEL_BLUE = '#5b6b7a';
const { width, depth, height } = RESTAURANT;

/** Bands of chrome and red round the diner: how high each one starts, how tall it is and how far it sticks out. */
const BANDS = [
    { y: 0, tall: 0.4, color: STEEL_BLUE, out: 0.05 },
    { y: 0.95, tall: 0.12, color: CHROME, out: 0.05 },
    { y: 2.95, tall: 0.12, color: CHROME, out: 0.05 },
    { y: 3.12, tall: 0.42, color: DINER_RED, out: 0.06 },
    { y: 3.6, tall: 0.12, color: CHROME, out: 0.08 },
    { y: height - 0.05, tall: 0.22, color: DINER_RED, out: 0.12 },
];

/** A diner with rounded corners. */
export const burger: Restaurant = {
    name: 'Burger place',
    kind: 'restaurant',
    door: 0,
    tables: RED,
    build(kit) {
        walls(kit, RESTAURANT, { color: CREAM, round: 0.7, fine: true });
        kit.at([0, 0, -depth / 2], () => {
            for (const { y, tall, color, out } of BANDS) {
                kit.at([0, y, 0], () => kit.box(width + out * 2, tall, depth + out * 2, { color, round: 0.72, fine: true }));
            }
            kit.at([0, 0.4, 0], () => kit.box(width + 0.02, 0.55, depth + 0.02, { color: '#3f9c95', tile: 'check', round: 0.7, fine: true }));
        });
        for (const side of [-1, 1]) {
            wallWindow(kit, { x: side * 2.55, y: 1.2, width: 2.5, height: 1.6, tile: 'show-diner', color: CHROME, panes: 1 });
        }
        door(kit, { x: 0, width: 1.4, height: 2.5, color: DINER_RED, trim: CHROME });
        awning(kit, { width: 2.1, y: 2.98, z: 0.05, out: 1.3, fall: 0.3, colors: [DINER_RED, CREAM] });
        for (const side of [-1, 1]) { wallLamp(kit, side * 1.02, 2.6, STEEL_BLUE); }
        kit.at([0, height + 0.15, -depth / 2], () => kit.box(width - 0.8, 0.1, depth - 0.8, { color: '#b9aab8' }));
        kit.at([0, height + 0.1, -0.9], () => {
            // a round plinth with a ring of light
            kit.spin([[0, 0], [1.15, 0], [1.15, 0.22], [1.05, 0.28], [0, 0.28]], { color: CHROME, sides: 24 });
            kit.spin([[1.16, 0.06], [1.19, 0.11], [1.16, 0.16]], { color: LAMPLIGHT, tile: 'glow', sides: 24 });
            kit.at([0, 0.28, 0], () => hamburger(kit), { tip: 0.12, scale: 1.3 });
        });
    },
};

function hamburger(kit: ShapeKit): void {
    kit.spin([[0, 0], [0.7, 0], [0.78, 0.08], [0.78, 0.18], [0.72, 0.24], [0, 0.24]], { color: '#d9964a', sides: 24 });
    // frilly lettuce
    kit.spin([[0, 0.24], [0.74, 0.24], [0.84, 0.29], [0.82, 0.34], [0, 0.34]], {
        color: '#79b84a',
        sides: 40,
        wave: (angle, y) => (y > 0.25 ? 1 + 0.05 * sin(angle * 11) : 1),
    });
    kit.spin([[0, 0.34], [0.74, 0.34], [0.78, 0.4], [0.78, 0.5], [0.72, 0.55], [0, 0.55]], { color: '#7a4632', sides: 24 });
    kit.at([0, 0.56, 0], () => cheese(kit), { turn: 0.12 });
    kit.spin([[0, 0.6], [0.76, 0.6], [0.79, 0.66], [0.79, 0.72], [0, 0.72]], { color: '#e2503a', sides: 24 });
    kit.spin([[0, 0.72], [0.76, 0.72], [0.82, 0.8], [0.8, 0.98], [0.68, 1.18], [0.45, 1.33], [0.2, 1.4], [0, 1.41]], { color: '#e2a052', sides: 24, crease: -1 });
    // sesame seeds, lying on the curve of the bun
    const random = rng(2);
    for (let i = 0; i < 26; i++) {
        const angle = random() * TAU;
        const out = sqrt(random()) * 0.62;
        const y = 1.415 - 0.42 * (out / 0.8) ** 2.2;
        kit.at([sin(angle) * out, y, cos(angle) * out], () => {
            kit.puff([0.035, 0.02, 0.055], { color: '#fff3cf', around: 6, up: 4, lump: 0 });
        }, { turn: random() * 3, tip: 0.3 * cos(angle) });
    }
}

/** A square slice, with two corners melting over the edge. */
function cheese(kit: ShapeKit): void {
    const color = '#ffc93d';
    kit.box(1.24, 0.035, 1.24, { color, round: 0.015 });
    for (const side of [1, -1]) {
        kit.at([side * 0.56, 0.02, 0.56], () => {
            kit.sheet((u, v) => [lerp(-0.26, 0.26, u) * (1 - v), -v * 0.2, 0.02 + sin(v * PI * 0.5) * 0.09], 4, 4, { color });
        }, { turn: side * PI / 4 });
    }
}
