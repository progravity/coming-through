import { lerp, TAU } from '../../shared/math.ts';
import { frame, pane } from '../buildings/parts.ts';
import { BRASS, CREAM, LAMPLIGHT, PAVING, WHITE } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { horse } from './horse.ts';
import { flag, type Ride } from './ride.ts';

const { cos, PI, sin } = Math;

const RADIUS = 5;
const PINK = '#e8506a';
const HORSES = 16;

/** Where a horse and its pole are. Every other horse is in the inner ring. */
function onTheRound(i: number, time: number): { angle: number; radius: number } {
    const inner = i % 2;
    return { angle: -time * 0.42 + (i >> 1) / 8 * TAU + (inner ? 0.3 : 0), radius: inner ? 2.6 : 4.1 };
}

export const carousel: Ride = {
    name: 'Carousel',
    radius: 5.4,
    build(kit) {
        kit.spin([[0, 0], [RADIUS + 0.3, 0], [RADIUS + 0.3, 0.2], [RADIUS + 0.12, 0.22], [RADIUS + 0.12, 0.42], [0, 0.42]], { color: PAVING, tile: 'stone', sides: 40 });
        kit.spin([[RADIUS + 0.13, 0.24], [RADIUS + 0.16, 0.3], [RADIUS + 0.13, 0.36]], { color: BRASS, sides: 40 });
        // the column in the middle, with mirrors round it
        kit.spin([[1.15, 0.42], [1.2, 0.7], [1.02, 0.85], [1.02, 3.9], [1.3, 4.1]], { color: '#fff1e0', sides: 20 });
        for (let i = 0; i < 8; i++) {
            kit.at([0, 0, 0], () => kit.at([0, 1.2, 1.03], () => {
                pane(kit, 0.62, 1.9, 'glass', true);
                frame(kit, 0.62, 1.9, 0.05, 0.08, BRASS, true);
            }), { turn: i / 8 * TAU });
        }
        roof(kit);
        kit.spin([[0.25, 6.6], [0.42, 6.7], [0.3, 6.95], [0.12, 7.1], [0.2, 7.3], [0, 7.55]], { color: BRASS, sides: 12 });
        flag(kit, [0, 7.4, 0], '#4d7fc0', 0.9);
    },
    moving: [
        {
            copies: HORSES,
            colors: [CREAM, '#c48a55', '#b8c4d0', '#ffd9b0'],
            build: horse,
            place(i, time, copy) {
                const { angle, radius } = onTheRound(i, time);
                copy.position.set(sin(angle) * radius, 1.75 + 0.28 * sin(time * 1.9 + i * 1.3), cos(angle) * radius);
                copy.rotation.set(0, angle - PI / 2, 0);
            },
        },
        {
            // their poles
            copies: HORSES,
            colors: [BRASS],
            build: (kit) => kit.tube([[0, 0.42, 0], [0, 4.5, 0]], 0.035, { color: WHITE, steps: 1, sides: 6 }),
            place(i, time, copy) {
                const { angle, radius } = onTheRound(i, time);
                copy.position.set(sin(angle) * radius, 0, cos(angle) * radius);
                copy.rotation.set(0, 0, 0);
            },
        },
    ],
};

/** A striped roof with a scalloped edge and a ring of lamps. */
function roof(kit: ShapeKit): void {
    for (let i = 0; i < 16; i++) {
        const from = i / 16 * TAU;
        const to = (i + 1) / 16 * TAU;
        kit.sheet((u, v) => {
            const angle = lerp(from, to, u);
            const radius = lerp(RADIUS + 0.25, 0.2, v);
            return [sin(angle) * radius, 4.55 + 2.1 * v ** 1.35 - 0.08 * sin(u * PI) * (1 - v), cos(angle) * radius];
        }, 3, 7, { color: i % 2 ? CREAM : PINK });
        kit.sheet((u, v) => {
            const angle = lerp(from, to, u);
            const flap = sin(u * PI);
            return [sin(angle) * (RADIUS + 0.27), 4.56 - v * (0.35 + 0.28 * flap), cos(angle) * (RADIUS + 0.27)];
        }, 6, 1, { color: i % 2 ? '#3f9c95' : BRASS });
        kit.at([sin(from) * (RADIUS + 0.32), 4.6, cos(from) * (RADIUS + 0.32)], () => kit.ball(0.12, { color: LAMPLIGHT, tile: 'glow', rings: 5, sides: 8 }));
    }
}
