import { Shape } from 'three';
import { lerp } from '../../shared/math.ts';
import { pick, rng } from '../../shared/seeded-random.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { BRIGHT, CREAM } from '../palette.ts';
import type { ShapeKit, TubeLook } from '../shape-kit.ts';
import { RESTAURANT, type Restaurant } from './building.ts';
import { band, door, wallWindow, walls } from './parts.ts';

const { cos, max, PI, sin, sqrt } = Math;

const WALL = '#f0a45a';
const TEAL = '#3f9c95';
const BLUE = '#3f7fb0';
const RED = '#d8432f';
const WOOD = '#8a5a3c';
const { width, depth, height } = RESTAURANT;

export const taco: Restaurant = {
    name: 'Taco place',
    kind: 'restaurant',
    door: 0,
    tables: '#ffb63d',
    build(kit) {
        walls(kit, RESTAURANT, { color: WALL, tile: 'stucco', round: 0.3, fine: true, taper: 0.975 });
        band(kit, RESTAURANT, { y: 0, height: 0.5, out: 0.07, color: TEAL, tile: 'stucco', round: 0.12 });
        kit.at([0, height - 0.25, -0.2], () => steppedFront(kit));
        // the ends of the roof beams
        for (let i = 0; i < 8; i++) {
            kit.at([-3.5 + i, 3.55, 0.1], () => kit.cylinder(0.1, 0.5, { color: WOOD, tile: 'bark', sides: 9 }), { tip: PI / 2 });
        }
        door(kit, { x: 0, width: 1.4, height: 2.5, color: BLUE, trim: RED, arched: true, tile: 'planks' });
        for (const side of [-1, 1]) {
            wallWindow(kit, { x: side * 2.6, y: 1.1, width: 1.9, height: 1.65, tile: 'show-diner', color: BLUE, arched: true, box: RED });
        }
        for (const [x, scale] of [[-3.75, 1.15], [3.75, 0.9]]) {
            kit.at([x, 0, 0.75], () => cactus(kit), { scale });
        }
        bunting(kit);
        kit.at([0, height + 1.5, -0.3], () => {
            kit.box(1.5, 0.3, 0.8, { color: TEAL, round: 0.05 });
            kit.at([0, 0.34, 0], () => bigTaco(kit), { scale: 1.3 });
        });
        kit.at([0, height - 0.02, -depth / 2 - 0.3], () => kit.box(width - 0.9, 0.08, depth - 1.2, { color: '#c98a5a' }));
    },
};

/** The wall above the roof, rising in soft steps to the middle, with a red line along the top. */
function steppedFront(kit: ShapeKit): void {
    const front = new Shape();
    front.moveTo(-4.2, 0);
    front.lineTo(4.2, 0);
    front.lineTo(4.2, 0.5);
    front.quadraticCurveTo(3.6, 0.52, 3.45, 0.8);
    front.quadraticCurveTo(2.7, 0.82, 2.5, 1.12);
    front.quadraticCurveTo(1.7, 1.16, 1.4, 1.62);
    front.quadraticCurveTo(0, 2.05, -1.4, 1.62);
    front.quadraticCurveTo(-1.7, 1.16, -2.5, 1.12);
    front.quadraticCurveTo(-2.7, 0.82, -3.45, 0.8);
    front.quadraticCurveTo(-3.6, 0.52, -4.2, 0.5);
    front.lineTo(-4.2, 0);
    kit.cut(front, 0.5, { color: WALL, tile: 'stucco', bevel: 0.12, bevelSteps: 3 });
    kit.at([0, 0.02, 0.27], () => kit.tube([
        [-4.1, 0.56, 0], [-3.5, 0.74, 0], [-2.6, 1.05, 0], [-1.5, 1.6, 0], [0, 1.86, 0],
        [1.5, 1.6, 0], [2.6, 1.05, 0], [3.5, 0.74, 0], [4.1, 0.56, 0],
    ], 0.085, { color: RED, steps: 44, sides: 7 }));
}

/** A cactus with two arms and a flower on top, in a clay pot. */
function cactus(kit: ShapeKit): void {
    kit.spin([[0, 0], [0.3, 0], [0.36, 0.36], [0.3, 0.38], [0, 0.34]], { color: '#c96a4a', sides: 12 });
    const look: TubeLook = { color: '#5a9e5c', sides: 10, tile: 'slats', steps: 14 };
    const roundTip = (radius: number) => (t: number) => radius * (t > 0.85 ? sqrt(max(0.02, 1 - ((t - 0.85) / 0.15) ** 2)) : 1);
    kit.tube([[0, 0.3, 0], [0, 0.9, 0], [0, 1.62, 0]], roundTip(0.19), look);
    kit.tube([[0.05, 0.75, 0], [0.38, 0.8, 0], [0.42, 1.0, 0], [0.42, 1.3, 0]], roundTip(0.11), look);
    kit.tube([[-0.05, 0.95, 0], [-0.33, 1.0, 0], [-0.36, 1.15, 0], [-0.36, 1.38, 0]], roundTip(0.1), look);
    kit.at([0, 1.66, 0], () => kit.puff([0.1, 0.07, 0.1], { color: '#ff7aa0', around: 8, up: 5 }));
}

/** Paper flags on a string between two poles. */
function bunting(kit: ShapeKit): void {
    kit.tube([[-4.1, 3.05, 0.9], [-2, 2.72, 1.0], [0, 2.98, 1.05], [2, 2.72, 1.0], [4.1, 3.05, 0.9]], 0.012, { color: CREAM, steps: 24, sides: 4 });
    for (let i = 0; i < 17; i++) {
        const t = i / 16;
        kit.at([lerp(-4, 4, t), 2.86 + 0.13 * cos(t * 4 * PI), 1.0], () => {
            kit.sheet((u, v) => {
                // a fringed bottom edge
                const fringe = v > 0.9 ? sin(u * PI * 3) ** 2 * 0.06 : 0;
                return [lerp(-0.2, 0.2, u), -v * 0.38 + fringe, 0.03 * sin(v * 3)];
            }, 6, 2, { color: BRIGHT[i % 7] });
        });
    }
    for (const side of [-1, 1]) {
        kit.tube([[side * 4.1, 0, 0.9], [side * 4.1, 3.1, 0.9]], 0.05, { color: WOOD, steps: 1, sides: 7 });
    }
}

function bigTaco(kit: ShapeKit): void {
    kit.at([0, 0.05, 0], () => {
        for (const side of [-1, 1]) {
            kit.at([0, 0, side * 0.1], () => {
                kit.sheet((u, v) => {
                    const angle = lerp(0, PI, u);
                    const radius = v * 0.82;
                    return [cos(angle) * radius, sin(angle) * radius * 0.9, side * (0.05 + 0.2 * sin(v * PI / 2) * sin(angle))];
                }, 20, 6, { color: ([, y]) => (y > 0.55 ? '#f0b44a' : '#f6c566'), rim: true });
            });
        }
        // the filling, piled along the open edge
        const random = rng(5);
        for (let i = 0; i < 30; i++) {
            const angle = lerp(0.25, PI - 0.25, random());
            const radius = 0.72 + random() * 0.14;
            const color = pick(random, ['#6fb84a', '#7cc85a', '#e2503a', '#8a5236', '#ffd04a', '#6fb84a']);
            const at: Vec3 = [cos(angle) * radius, sin(angle) * radius * 0.92, (random() - 0.5) * 0.22];
            kit.at(at, () => kit.puff([0.12, 0.1, 0.11], { color, around: 8, up: 6, lump: 0.22, seed: i }));
        }
        kit.tube([[-0.82, 0.02, 0.12], [0, -0.02, 0.16], [0.82, 0.02, 0.12]], 0.05, { color: '#e2a03a', steps: 10, sides: 6 });
    });
}
