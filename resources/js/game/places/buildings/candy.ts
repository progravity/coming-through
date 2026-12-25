import { Shape } from 'three';
import { TAU } from '../../shared/math.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { awning } from '../awning.ts';
import { CREAM, MILK } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { SHOP, type Shop, USUAL_CLEARANCE } from './building.ts';
import { band, door, onPlinth, wallWindow, walls } from './parts.ts';

const { cos, PI, sin } = Math;

const WALL = '#ffc6d8';
const PLUM = '#c96a94';
const CHERRY = '#e8506a';
const { width, depth, height } = SHOP;

export const candy: Shop = {
    name: 'Candy shop',
    kind: 'shop',
    door: 0,
    clearance: USUAL_CLEARANCE,
    build(kit) {
        walls(kit, SHOP, { color: WALL, tile: 'stucco' });
        band(kit, SHOP, { y: 0, height: 0.32, out: 0.06, color: PLUM, tile: 'stone' });
        kit.at([0, height - 0.02, -0.12], () => curvyFront(kit));
        band(kit, SHOP, { y: height - 0.1, height: 0.16, out: 0.1, color: CREAM });
        kit.at([0, height + 0.06, -depth / 2 - 0.2], () => kit.box(width - 0.3, 0.1, depth - 0.5, { color: '#c9a3b8' }));
        door(kit, { x: 0, width: 1.1, height: 2.25, color: CHERRY, trim: CREAM, arched: true });
        for (const side of [-1, 1]) {
            wallWindow(kit, { x: side * 2.1, y: 0.72, width: 1.9, height: 1.5, tile: 'show-candy', color: CREAM, panes: 1 });
            kit.at([side * 0.86, 0.1, 0.34], () => lollipop(kit, side > 0 ? '#ffd04a' : '#6fc4b8'));
        }
        awning(kit, { width: 6.5, y: 2.92, z: 0.06, out: 1.05, fall: 0.42, colors: ['#ff9ac0', CREAM] });
        onPlinth(kit, { y: height + 1.36, z: -0.3, color: PLUM }, () => wrappedCandy(kit));
    },
};

/** The wall above the door, curving up to the middle like icing. */
function curvyFront(kit: ShapeKit): void {
    const front = new Shape();
    front.moveTo(-3.55, 0);
    front.lineTo(3.55, 0);
    front.lineTo(3.55, 0.4);
    front.bezierCurveTo(2.7, 0.4, 2.6, 1.15, 1.5, 1.15);
    front.bezierCurveTo(1.1, 1.65, -1.1, 1.65, -1.5, 1.15);
    front.bezierCurveTo(-2.6, 1.15, -2.7, 0.4, -3.55, 0.4);
    front.lineTo(-3.55, 0);
    kit.cut(front, 0.34, { color: WALL, bevel: 0.05, tile: 'stucco' });
    kit.at([0, 0, 0.16], () => kit.tube([
        [-3.5, 0.44, 0], [-2.95, 0.56, 0], [-2.3, 1.02, 0], [-1.5, 1.2, 0], [-0.8, 1.47, 0], [0, 1.55, 0],
        [0.8, 1.47, 0], [1.5, 1.2, 0], [2.3, 1.02, 0], [2.95, 0.56, 0], [3.5, 0.44, 0],
    ], 0.1, { color: CREAM, steps: 50, sides: 8 }));
    for (const side of [-1, 1]) {
        kit.at([side * 2.25, 0.45, 0.2], () => kit.ball(0.2, { color: CHERRY, rings: 8, sides: 12, squash: 0.9 }));
    }
}

/** Taller than a person, on a striped stick beside the door. */
function lollipop(kit: ShapeKit, color: string): void {
    for (let i = 0; i < 9; i++) {
        kit.at([0, i * 0.2, 0], () => kit.cylinder(0.075, 0.205, { color: i % 2 ? CHERRY : CREAM, bevel: 0.004, sides: 10 }));
    }
    kit.at([0, 2.12, 0], () => {
        kit.spin([[0, -0.09], [0.3, -0.09], [0.34, 0], [0.3, 0.09], [0, 0.09]], { color, sides: 20 });
        const swirl = Array.from({ length: 22 }, (_, i): Vec3 => {
            const t = i / 21;
            return [sin(t * 12) * t * 0.27, 0.1, cos(t * 12) * t * 0.27];
        });
        kit.tube(swirl, 0.028, { color: CREAM, steps: 50, sides: 5 });
    }, { tip: PI / 2 });
}

/** A striped round candy in a twist of paper. */
function wrappedCandy(kit: ShapeKit): void {
    kit.at([0, 0.62, 0], () => {
        kit.ball(0.56, { color: '#ff6f9f', rings: 12, sides: 20, squash: 0.94 });
        for (let i = 0; i < 6; i++) {
            const start = i / 6 * TAU;
            const stripe = Array.from({ length: 9 }, (_, k): Vec3 => {
                const t = k / 8;
                const around = start + t * 1.5;
                const out = t * PI * 0.5;
                return [sin(around) * sin(out) * 0.57, cos(around) * sin(out) * 0.54, cos(out) * 0.575];
            });
            kit.tube(stripe, 0.055, { color: MILK, steps: 14, sides: 6 });
        }
        for (const side of [-1, 1]) {
            kit.at([side * 0.5, 0, 0], () => {
                kit.sheet((u, v) => {
                    const angle = u * TAU;
                    // pleats
                    const radius = 0.1 + v * 0.34 * (1 + 0.16 * cos(angle * 7));
                    return [v * 0.42 * side, sin(angle) * radius, cos(angle) * radius * 0.55];
                }, 28, 4, { color: '#ffb3cd' });
            });
        }
    }, { roll: 0.3 });
}
