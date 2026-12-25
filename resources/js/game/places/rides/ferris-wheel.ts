import { TAU } from '../../shared/math.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { awning } from '../awning.ts';
import { star } from '../outlines.ts';
import { BRASS, BRIGHT, CREAM, LAMPLIGHT, MILK, PAVING, RED, WHITE } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import type { Ride } from './ride.ts';

const { cos, PI, sin } = Math;

const BLUE = '#4d7fc0';
const YELLOW = '#ffd04a';
/** How high the hub is, and how big the wheel. */
const HUB = 15.5;
const RADIUS = 13;
/** Spokes, and cabins. */
const COUNT = 16;
const SPEED = 0.13;

export const ferrisWheel: Ride = {
    name: 'Ferris wheel',
    radius: 15,
    reach: { height: 30 },
    build(kit) {
        kit.box(16, 0.5, 9, { color: PAVING, tile: 'stone', round: 0.1 });
        // four legs that meet at the hub, with crossbars
        for (const z of [-2.1, 2.1]) {
            for (const x of [-6, 6]) {
                kit.tube([[x, 0.4, z * 1.7], [x * 0.5, HUB * 0.52, z * 1.25], [0, HUB, z * 0.9]], 0.3, { color: BLUE, steps: 6, sides: 8 });
            }
        }
        for (const z of [-2.7, 2.7]) {
            for (const y of [4.2, 8.6]) {
                const down = 1 - y / HUB;
                kit.tube([[-6 * down, y, z * (1 + 0.1 * down)], [6 * down, y, z * (1 + 0.1 * down)]], 0.14, { color: BLUE, steps: 1, sides: 6 });
            }
        }
        kit.at([0, HUB, -2.3], () => kit.cylinder(0.42, 4.6, { color: BRASS, sides: 14 }), { tip: PI / 2 });
        // where people get on
        kit.at([0, 0, 4.9], () => {
            kit.box(5, 0.7, 1.4, { color: RED, round: 0.08 });
            for (const x of [-2.2, 2.2]) {
                kit.tube([[x, 0.7, 0], [x, 2.8, 0]], 0.07, { color: CREAM, steps: 1, sides: 7 });
            }
            awning(kit, { width: 4.8, y: 3.0, z: -0.8, out: 1.6, fall: 0.4, colors: [RED, CREAM] });
        });
    },
    moving: [
        {
            copies: 1,
            colors: [WHITE],
            build: wheel,
            place(_i, time, copy) {
                copy.position.set(0, HUB, 0);
                copy.rotation.set(0, 0, -time * SPEED);
            },
        },
        {
            copies: COUNT,
            colors: BRIGHT,
            build: cabin,
            place(i, time, copy) {
                const angle = time * SPEED + i / COUNT * TAU;
                copy.position.set(sin(angle) * RADIUS, HUB + cos(angle) * RADIUS, 0);
                // swinging a little
                copy.rotation.set(0, 0, 0.05 * sin(time * 0.8 + i));
            },
        },
    ],
};

/** Two rims, one on each side of the cabins, with spokes, lamps and a star at the hub. */
function wheel(kit: ShapeKit): void {
    const inside = RADIUS - 1.3;
    for (const z of [-1.1, 1.1]) {
        for (const { radius, thickness, color } of [{ radius: RADIUS, thickness: 0.2, color: MILK }, { radius: inside, thickness: 0.13, color: YELLOW }]) {
            const circle = Array.from({ length: 48 }, (_, i): Vec3 => [sin(i / 48 * TAU) * radius, cos(i / 48 * TAU) * radius, z]);
            kit.tube(circle, thickness, { color, closed: true, steps: 96, sides: 7 });
        }
        for (let i = 0; i < COUNT; i++) {
            const angle = i / COUNT * TAU;
            const between = (i + 0.5) / COUNT * TAU;
            const next = angle + TAU / COUNT;
            kit.tube([[0, 0, z * 0.9], [sin(angle) * RADIUS, cos(angle) * RADIUS, z]], 0.085, { color: i % 2 ? RED : MILK, steps: 1, sides: 6 });
            // a zigzag between the two circles
            kit.tube([
                [sin(angle) * RADIUS, cos(angle) * RADIUS, z],
                [sin(between) * inside, cos(between) * inside, z],
                [sin(next) * RADIUS, cos(next) * RADIUS, z],
            ], 0.06, { color: MILK, steps: 2, sides: 5, tension: 0 });
            kit.at([sin(between) * RADIUS, cos(between) * RADIUS, z * 1.12], () => kit.ball(0.2, { color: LAMPLIGHT, tile: 'glow', rings: 5, sides: 8 }));
        }
        kit.at([0, 0, z * 1.35], () => {
            kit.cut(star(12, 2.1, 1.3), 0.2, { color: YELLOW, bevel: 0.05 });
            kit.at([0, 0, z > 0 ? 0.13 : -0.13], () => kit.cut(star(5, 0.9, 0.4), 0.12, { color: RED, bevel: 0.03 }));
        });
    }
    for (let i = 0; i < COUNT; i++) {
        const angle = i / COUNT * TAU;
        kit.tube([[sin(angle) * RADIUS, cos(angle) * RADIUS, -1.1], [sin(angle) * RADIUS, cos(angle) * RADIUS, 1.1]], 0.09, { color: PAVING, steps: 1, sides: 6 });
    }
}

/** Hangs from 0. */
function cabin(kit: ShapeKit): void {
    const color = WHITE;
    kit.tube([[0, 0, 0], [0, -0.55, 0]], 0.06, { color, steps: 1, sides: 5 });
    kit.at([0, -2.35, 0], () => {
        kit.spin([[0, 0], [0.6, 0.05], [0.85, 0.3], [0.88, 0.8], [0.84, 0.84], [0.7, 0.84], [0.7, 0.4], [0, 0.35]], { color, sides: 14 });
        for (let k = 0; k < 4; k++) {
            const angle = k / 4 * TAU + 0.78;
            kit.tube([[sin(angle) * 0.8, 0.8, cos(angle) * 0.8], [sin(angle) * 0.8, 1.6, cos(angle) * 0.8]], 0.05, { color, steps: 1, sides: 5 });
        }
        kit.spin([[1.0, 1.55], [0.98, 1.64], [0.5, 1.9], [0.1, 2.02], [0, 2.02]], { color, sides: 14 });
    });
}
