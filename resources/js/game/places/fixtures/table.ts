import { lerp, TAU } from '../../shared/math.ts';
import { pick } from '../../shared/seeded-random.ts';
import { IRON, MILK, RED } from '../palette.ts';
import type { ParkObject } from '../park-object.ts';
import type { ShapeKit } from '../shape-kit.ts';

const { cos, floor, PI, sin } = Math;

/** The top of the parasol. */
const TOP = 2.42;
const TABLETOP = 0.76;
const STOOLS = 3;

/** A café table under a parasol, with three stools round it. */
export function buildTable(kit: ShapeKit, color: string): void {
    kit.spin([[0, 0], [0.27, 0], [0.28, 0.04], [0.06, 0.09], [0.05, 0.68], [0.12, 0.72], [0, 0.72]], { color: IRON, sides: 12 });
    kit.spin([[0, 0.71], [0.5, 0.71], [0.52, 0.735], [0.5, 0.76], [0, 0.76]], { color: MILK, sides: 20 });
    kit.spin([[0.505, 0.712], [0.53, 0.735], [0.505, 0.758]], { color, sides: 20 });
    parasol(kit, color);
    for (let i = 0; i < STOOLS; i++) {
        const angle = i / STOOLS * TAU + 0.5;
        kit.at([sin(angle) * 0.82, 0, cos(angle) * 0.82], () => stool(kit, color), { turn: angle });
    }
    // a drink and a plate
    kit.at([0.2, TABLETOP, 0.12], () => {
        kit.cylinder(0.045, 0.13, { color, topRadius: 0.055, sides: 10 });
        kit.tube([[0, 0.1, 0], [0.03, 0.22, 0]], 0.008, { color: MILK, steps: 1, sides: 4 });
    });
    kit.at([-0.16, TABLETOP, -0.05], () => kit.spin([[0, 0], [0.09, 0.005], [0.13, 0.02], [0.12, 0.03], [0, 0.02]], { color: MILK, sides: 12 }));
}

function parasol(kit: ShapeKit, color: string): void {
    kit.tube([[0, 0.75, 0], [0, TOP, 0]], 0.026, { color: '#d9a066', steps: 1, sides: 7 });
    for (let i = 0; i < 8; i++) {
        kit.sheet((u, v) => {
            const angle = (i + u) / 8 * TAU;
            const out = v * 1.18;
            const sag = 1 - 0.05 * sin(u * PI) * v;
            return [sin(angle) * out * sag, TOP - 0.42 * v ** 1.35 - 0.03 * sin(u * PI) * v, cos(angle) * out * sag];
        }, 3, 5, { color: i % 2 ? MILK : color });
    }
    for (let i = 0; i < 16; i++) {
        const from = i / 16 * TAU;
        const to = (i + 1) / 16 * TAU;
        kit.sheet((u, v) => {
            const angle = lerp(from, to, u);
            const flap = sin(u * PI);
            return [sin(angle) * 1.17, TOP - 0.42 - v * (0.06 + 0.1 * flap), cos(angle) * 1.17];
        }, 4, 1, { color: floor(i / 2) % 2 ? MILK : color });
    }
    kit.at([0, TOP - 0.01, 0], () => kit.ball(0.05, { color, rings: 5, sides: 8 }));
}

function stool(kit: ShapeKit, color: string): void {
    kit.spin([[0, 0.43], [0.17, 0.43], [0.19, 0.455], [0.17, 0.485], [0, 0.49]], { color, sides: 14 });
    for (let k = 0; k < 4; k++) {
        const angle = k / 4 * TAU + 0.78;
        kit.tube([[sin(angle) * 0.12, 0.44, cos(angle) * 0.12], [sin(angle) * 0.19, 0, cos(angle) * 0.19]], 0.015, { color: IRON, steps: 1, sides: 5 });
    }
    kit.tube([[-0.15, 0.46, 0.1], [-0.17, 0.72, 0.17], [0, 0.86, 0.2], [0.17, 0.72, 0.17], [0.15, 0.46, 0.1]], 0.016, { color: IRON, steps: 12, sides: 5 });
    kit.tube([[-0.165, 0.66, 0.155], [0, 0.68, 0.19], [0.165, 0.66, 0.155]], 0.013, { color: IRON, steps: 6, sides: 5 });
}

export const table: ParkObject = {
    name: 'Café table',
    build: (kit, random) => buildTable(kit, pick(random, [RED, '#3f9c95', '#ffb63d', '#5a9e5c'])),
};
