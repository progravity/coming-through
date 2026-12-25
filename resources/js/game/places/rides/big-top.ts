import { lerp, TAU } from '../../shared/math.ts';
import { star } from '../outlines.ts';
import { BRASS, CREAM, RED } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { flag, type Ride } from './ride.ts';

const { cos, PI, sin } = Math;

const RADIUS = 8.5;
const PANELS = 20;
const YELLOW = '#ffd04a';
const BLUE = '#4d7fc0';

export const bigTop: Ride = {
    name: 'Big top',
    radius: 9,
    build(kit) {
        for (let i = 0; i < PANELS; i++) { panel(kit, i); }
        kit.at([0, 9.4, 0], () => {
            kit.ball(0.35, { color: BRASS, rings: 6, sides: 12 });
            flag(kit, [0, 0.3, 0], BLUE, 1.8);
        });
        kit.at([0, 0, RADIUS + 0.32], () => entrance(kit));
    },
};

/** One stripe of the tent: its wall, its roof and the flap where they meet, with a rope for every other one. */
function panel(kit: ShapeKit, i: number): void {
    const from = i / PANELS * TAU;
    const to = (i + 1) / PANELS * TAU;
    const color = i % 2 ? CREAM : RED;
    kit.sheet((u, v) => {
        const angle = lerp(from, to, u);
        const radius = RADIUS * (1 - 0.04 * sin(u * PI));
        return [sin(angle) * radius * lerp(1.05, 1, v), v * 3.4, cos(angle) * radius * lerp(1.05, 1, v)];
    }, 2, 1, { color });
    kit.sheet((u, v) => {
        const angle = lerp(from, to, u);
        const radius = lerp(RADIUS + 0.5, 0.15, v ** 0.8);
        return [sin(angle) * radius, 3.3 + 6.2 * v ** 1.75 - 0.14 * sin(u * PI) * (1 - v), cos(angle) * radius];
    }, 2, 9, { color });
    kit.sheet((u, v) => {
        const angle = lerp(from, to, u);
        return [sin(angle) * (RADIUS + 0.53), 3.32 - v * (0.4 + 0.35 * sin(u * PI)), cos(angle) * (RADIUS + 0.53)];
    }, 5, 1, { color: i % 2 ? BLUE : YELLOW });
    if (i % 2 === 0) {
        kit.tube([
            [sin(from) * (RADIUS + 0.5), 3.3, cos(from) * (RADIUS + 0.5)],
            [sin(from) * (RADIUS + 2.6), 0, cos(from) * (RADIUS + 2.6)],
        ], 0.03, { color: CREAM, steps: 1, sides: 4 });
    }
}

/** Curtains drawn back from a dark doorway, under a sign with stars. */
function entrance(kit: ShapeKit): void {
    for (const side of [-1, 1]) {
        kit.sheet((u, v) => [side * lerp(0.2 + 0.9 * (1 - v) ** 1.5, 1.7, u), v * 2.9, 0.1 + 0.08 * sin(u * 9)], 8, 6, { color: '#c43a2a' });
    }
    kit.sheet((u, v) => [lerp(-1.4, 1.4, u), v * 2.7, 0.02], 1, 1, { color: '#4a2a44' });
    kit.at([0, 2.85, 0.12], () => {
        kit.box(4, 0.6, 0.16, { color: YELLOW, round: 0.06 });
        for (let i = -2; i <= 2; i++) {
            kit.at([i * 0.72, 0.3, 0.09], () => kit.cut(star(5, 0.2, 0.09), 0.05, { color: RED, bevel: 0.01 }));
        }
    });
}
