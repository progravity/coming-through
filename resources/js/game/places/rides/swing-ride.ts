import { lerp, TAU } from '../../shared/math.ts';
import { BRASS, BRIGHT, LAMPLIGHT, MILK, PAVING, WHITE } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import type { Ride } from './ride.ts';

const { cos, PI, sin } = Math;

const PURPLE = '#8a62b8';
const SPEED = 0.8;
const SWINGS = 16;

export const swingRide: Ride = {
    name: 'Swing ride',
    radius: 7,
    reach: { radius: 7, height: 12 },
    build(kit) {
        kit.spin([[0, 0], [3.4, 0], [3.4, 0.35], [3.2, 0.4], [0, 0.4]], { color: PAVING, tile: 'stone', sides: 32 });
        kit.spin([[1.2, 0.4], [1.25, 1.2], [0.7, 1.8], [0.62, 8.6], [0.9, 9]], { color: PURPLE, sides: 16 });
        for (let i = 0; i < 4; i++) {
            kit.spin([[0.66, 2.4 + i * 1.6], [0.8, 2.5 + i * 1.6], [0.8, 2.8 + i * 1.6], [0.66, 2.9 + i * 1.6]], { color: BRASS, sides: 16 });
        }
    },
    moving: [
        {
            copies: 1,
            colors: [WHITE],
            build: top,
            place(_i, time, copy) {
                copy.position.set(0, 9, 0);
                copy.rotation.set(0, time * SPEED, 0);
            },
        },
        {
            copies: SWINGS,
            colors: BRIGHT,
            build: swing,
            place(i, time, copy) {
                const angle = time * SPEED + i / SWINGS * TAU;
                const radius = i % 2 ? 4 : 3;
                copy.position.set(sin(angle) * radius, 8.9, cos(angle) * radius);
                copy.rotation.set(0, angle, 0);
                // flung outward, and facing the way they go
                copy.rotateX(-0.52 + 0.03 * sin(time * 2 + i));
                copy.rotateY(PI / 2);
                // changes nothing but the last bit, which the recordings of the park include
                copy.quaternion.setFromEuler(copy.rotation);
            },
        },
    ],
};

/** The striped roof that goes round, with its edge at y = 0. */
function top(kit: ShapeKit): void {
    for (let i = 0; i < 12; i++) {
        const from = i / 12 * TAU;
        const to = (i + 1) / 12 * TAU;
        kit.sheet((u, v) => {
            const angle = lerp(from, to, u);
            const radius = lerp(4.3, 0.3, v);
            return [sin(angle) * radius, 1.6 * v ** 1.2, cos(angle) * radius];
        }, 3, 5, { color: i % 2 ? MILK : '#ffb63d' });
        kit.sheet((u, v) => {
            const angle = lerp(from, to, u);
            return [sin(angle) * 4.32, -v * (0.3 + 0.25 * sin(u * PI)), cos(angle) * 4.32];
        }, 5, 1, { color: i % 2 ? PURPLE : '#e8506a' });
        kit.at([sin(from) * 4.36, 0.05, cos(from) * 4.36], () => kit.ball(0.12, { color: LAMPLIGHT, tile: 'glow', rings: 5, sides: 8 }));
    }
    kit.spin([[0.4, 1.55], [0.55, 1.7], [0.2, 2.0], [0, 2.4]], { color: BRASS, sides: 12 });
    kit.spin([[0.3, -0.05], [4.2, -0.05]], { color: '#e6d6c4', sides: 24 });
}

/** A seat on four chains, hanging from 0, with someone in it. */
function swing(kit: ShapeKit): void {
    const seat = '#ffd04a';
    for (const x of [-0.22, 0.22]) {
        for (const z of [-0.16, 0.16]) {
            kit.tube([[x * 0.3, 0, 0], [x, -4.4, z]], 0.016, { color: '#f0ead8', steps: 1, sides: 4 });
        }
    }
    kit.at([0, -4.75, 0], () => {
        kit.box(0.5, 0.1, 0.42, { color: seat, round: 0.03 });
        kit.at([0, 0.1, -0.19], () => kit.box(0.5, 0.5, 0.06, { color: seat, round: 0.02 }));
        kit.at([0, 0.32, 0], () => {
            kit.puff([0.17, 0.26, 0.13], { color: WHITE, around: 8, up: 6, lump: 0 });
            kit.at([0, 0.38, 0], () => kit.ball(0.13, { color: '#f0c09a', rings: 5, sides: 8 }));
            for (const side of [-1, 1]) {
                kit.tube([[side * 0.09, -0.2, 0.05], [side * 0.1, -0.2, 0.32], [side * 0.1, -0.55, 0.36]], 0.06, { color: '#c0c8e0', steps: 6, sides: 6 });
            }
        });
    });
}
