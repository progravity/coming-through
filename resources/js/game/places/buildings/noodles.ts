import { lerp, TAU } from '../../shared/math.ts';
import { pick, rng } from '../../shared/seeded-random.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { BRASS, IRON, MILK } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { RESTAURANT, type Restaurant } from './building.ts';
import { band, door, frame, pane, walls } from './parts.ts';

const { abs, cos, hypot, PI, sin } = Math;

const RED = '#c23b30';
const PLASTER = '#fbeed6';
const STONE = '#8a7a92';
const PLUM = '#5b3f58';
const { width, depth, height } = RESTAURANT;

export const noodles: Restaurant = {
    name: 'Noodle house',
    kind: 'restaurant',
    door: 0,
    tables: RED,
    build(kit) {
        walls(kit, RESTAURANT, { color: PLASTER, tile: 'stucco' });
        band(kit, RESTAURANT, { y: 0, height: 0.45, out: 0.08, color: STONE, tile: 'stone' });
        for (const x of [-4.1, -1.45, 1.45, 4.1]) {
            kit.at([x, 0, 0.25], () => column(kit, height - 0.15, 0.15));
        }
        kit.at([0, height - 0.45, 0.1], () => kit.box(width + 0.5, 0.22, 0.3, { color: RED, round: 0.03 }));
        kit.at([0, 2.88, 0.06], () => kit.box(width - 0.1, 0.14, 0.14, { color: RED, round: 0.03 }));

        // two roofs, with a low upper floor between them
        curvedRoof(kit, { y: height - 0.08, halfWidth: 5.1, halfDepth: 4.95, rise: 1.15, top: 0.52 });
        kit.at([0, height + 0.9, -depth / 2], () => kit.box(4.6, 0.95, 4.4, { color: PLASTER, tile: 'stucco', round: 0.05 }));
        for (let i = 0; i < 5; i++) {
            kit.at([-1.76 + i * 0.88, height + 1.12, -depth / 2 + 2.21], () => pane(kit, 0.66, 0.5, 'glass'));
        }
        curvedRoof(kit, { y: height + 1.7, halfWidth: 3.1, halfDepth: 3.0, rise: 1.0, top: 0.3 });

        door(kit, { x: 0, width: 1.5, height: 2.5, color: RED, trim: PLUM, tile: 'planks' });
        for (const side of [-1, 1]) {
            kit.at([side * 2.78, 0.95, 0.02], () => latticeWindow(kit, 2.1, 1.7));
            kit.at([side * 1.45, 2.6, 0.95], () => lantern(kit));
        }
        // a split curtain over the door
        for (let i = 0; i < 4; i++) {
            kit.at([-0.57 + i * 0.38, 2.5, 0.12], () => {
                kit.sheet((u, v) => [lerp(-0.18, 0.18, u), -v * 0.62, 0.02 * sin(v * 4 + i)], 2, 4, { color: '#33526e' });
            });
        }
        kit.at([0, height + 0.55, -0.55], () => {
            kit.box(1.5, 0.22, 1.2, { color: RED, round: 0.05 });
            kit.at([0, 0.22, 0], () => noodleBowl(kit), { tip: 0.1, scale: 1.25 });
        });
    },
};

function column(kit: ShapeKit, tall: number, radius: number): void {
    kit.box(radius * 3, 0.16, radius * 3, { color: STONE, round: 0.03 });
    kit.spin([
        [radius, 0.16], [radius * 1.12, 0.22], [radius * 0.95, 0.5], [radius * 0.85, tall - 0.2],
        [radius * 1.2, tall - 0.14], [radius * 1.25, tall - 0.08], [radius * 1.25, tall],
    ], { color: RED, sides: 12 });
}

interface CurvedRoof {
    /** The height of its lower edge, which lifts at the corners. */
    y: number;
    halfWidth: number;
    halfDepth: number;
    rise: number;
    /** How wide the top is against the bottom. */
    top: number;
}

function curvedRoof(kit: ShapeKit, { y, halfWidth, halfDepth, rise, top }: CurvedRoof): void {
    const lift = 0.42;
    const steepen = 1.45;
    const middle = -depth / 2;
    // each side: the way it faces, half its length, and how far out it is
    const sides = [[0, halfWidth, halfDepth], [PI / 2, halfDepth, halfWidth], [PI, halfWidth, halfDepth], [-PI / 2, halfDepth, halfWidth]];
    for (const [turn, half, out] of sides) {
        kit.at([0, y, middle], () => {
            kit.sheet((u, v) => {
                const narrow = lerp(1, top, v);
                const x = (u - 0.5) * 2;
                return [x * half * narrow, rise * (v ** steepen) + lift * (abs(x) ** 3) * (1 - v) ** 2, out * narrow];
            }, 14, 6, {
                color: '#2f6b68',
                tile: 'shingle',
                onTile: (u, v) => [(u - 0.5) * 2 * half * lerp(1, top, v) / 1.8, v * hypot(rise, out * (1 - top)) / 1.8],
            });
        }, { turn });
    }
    // brass along the four ridges
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const ridge = Array.from({ length: 7 }, (_, i): Vec3 => {
            const v = i / 6;
            const narrow = lerp(1.01, top, v);
            return [x * halfWidth * narrow, y + rise * v ** steepen + lift * (1 - v) ** 2 + 0.03, middle + z * halfDepth * narrow];
        });
        kit.tube(ridge, 0.085, { color: BRASS, steps: 14, sides: 6 });
    }
    // and red along the lower edge
    for (const [turn, half, out] of sides) {
        kit.at([0, y, middle], () => {
            const edge = Array.from({ length: 13 }, (_, i): Vec3 => {
                const x = i / 6 - 1;
                return [x * half, lift * abs(x) ** 3, out];
            });
            kit.tube(edge, 0.07, { color: RED, steps: 24, sides: 6 });
        }, { turn });
    }
}

function latticeWindow(kit: ShapeKit, wide: number, tall: number): void {
    kit.at([0, 0, 0.015], () => pane(kit, wide, tall, 'show-diner'));
    frame(kit, wide, tall, 0.09, 0.16, PLUM);
    for (let i = 1; i < 4; i++) {
        kit.at([-1.05 + i * 0.525, 0, 0.05], () => kit.box(0.05, tall, 0.05, { color: PLUM, round: 0.01 }));
    }
    for (const y of [0.42, 1.2]) {
        kit.at([0, y, 0.05], () => kit.box(wide, 0.05, 0.05, { color: PLUM, round: 0.01 }));
    }
}

/** A paper lantern on a bracket, with a tassel. */
function lantern(kit: ShapeKit): void {
    kit.tube([[0, 0.75, -0.6], [0, 0.72, 0], [0, 0.42, 0]], 0.015, { color: IRON, steps: 6, sides: 4 });
    kit.spin([[0, -0.34], [0.12, -0.33], [0.14, -0.27], [0.27, -0.12], [0.31, 0.04], [0.27, 0.2], [0.14, 0.35], [0.12, 0.41], [0, 0.42]], {
        color: '#e8402f',
        sides: 14,
        crease: -1,
        wave: (angle) => 1 + 0.02 * cos(angle * 14),
    });
    for (const y of [-0.33, 0.36]) {
        kit.at([0, y, 0], () => kit.cylinder(0.13, 0.07, { color: BRASS, sides: 12 }));
    }
    for (let k = 0; k < 5; k++) {
        const angle = k * 1.25;
        kit.tube([[sin(angle) * 0.05, -0.33, cos(angle) * 0.05], [sin(angle) * 0.07, -0.6, cos(angle) * 0.07]], 0.014, { color: '#ffd04a', steps: 1, sides: 4 });
    }
}

/** A bowl of noodles with an egg, a fish cake and chopsticks. */
function noodleBowl(kit: ShapeKit): void {
    kit.spin([[0, 0], [0.32, 0], [0.34, 0.1], [0.44, 0.14], [0.74, 0.46], [0.82, 0.74], [0.76, 0.74], [0.68, 0.62], [0, 0.6]], { color: '#d2442f', sides: 24, crease: 0.2 });
    kit.spin([[0.8, 0.6], [0.835, 0.62], [0.845, 0.69], [0.815, 0.71]], { color: MILK, sides: 24 });
    const random = rng(3);
    kit.at([0, 0.64, 0], () => {
        kit.spin([[0.74, 0], [0, 0.02]], { color: '#d98a3a', sides: 20 });
        for (let i = 0; i < 12; i++) {
            const angle = random() * TAU;
            const out = random() * 0.34;
            const noodle = Array.from({ length: 12 }, (_, k): Vec3 => {
                const t = k / 11 * 5 + angle;
                return [sin(angle) * out + cos(t) * 0.28, 0.05 + random() * 0.12, cos(angle) * out + sin(t) * 0.28];
            });
            kit.tube(noodle, 0.034, { color: pick(random, ['#ffe08a', '#ffd873', '#ffe9a8']), steps: 30, sides: 5 });
        }
        kit.at([-0.34, 0.14, 0.2], () => {
            kit.puff([0.2, 0.11, 0.2], { color: MILK, around: 12, up: 7, lump: 0 });
            kit.at([0, 0.07, 0], () => kit.ball(0.09, { color: '#ffb02e', rings: 6, sides: 10 }));
        });
        kit.at([0.36, 0.13, 0.2], () => kit.spin([[0.17, 0], [0.17, 0.05], [0.15, 0.07], [0, 0.07]], { color: '#ffd9dd', sides: 14 }), { tip: 0.4 });
    });
    for (const x of [0.1, 0.24]) {
        kit.tube([[x, 0.78, -0.05], [x * 2.6 + 0.3, 1.68, -0.35]], (t) => lerp(0.02, 0.036, t), { color: '#7a4632', steps: 2, sides: 7 });
    }
}
