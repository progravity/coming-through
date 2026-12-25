import { lerp, smoothstep, TAU } from '../../shared/math.ts';
import { BRIGHT, MILK, PAVING, RED, WHITE } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { flag, type Ride } from './ride.ts';

const { cos, max, min, sin } = Math;

const HEIGHT = 24;
const YELLOW = '#ffd04a';
/** How high the seats go. */
const TOP = 21.4;

/** How high the seats are: a slow climb, a wait at the top, a drop, and a wait at the bottom. */
function seatHeight(time: number): number {
    const seconds = 15;
    const t = ((time + 5) % seconds) / seconds;
    if (t < 0.45) { return lerp(1, TOP, smoothstep(0, 0.45, t)); }
    if (t < 0.58) { return TOP; }
    if (t < 0.7) { return TOP - 20.4 * min(1, ((t - 0.58) / 0.1) ** 2); }
    return 1;
}

export const dropTower: Ride = {
    name: 'Drop tower',
    radius: 4,
    build(kit) {
        kit.spin([[0, 0], [3.2, 0], [3.2, 0.4], [0, 0.4]], { color: PAVING, tile: 'stone', sides: 28 });
        // four posts, with slanting bars from each to the next
        for (let i = 0; i < 4; i++) {
            const angle = i / 4 * TAU + 0.78;
            const next = angle + TAU / 4;
            const [x, z] = [sin(angle) * 0.85, cos(angle) * 0.85];
            const [nextX, nextZ] = [sin(next) * 0.85, cos(next) * 0.85];
            kit.tube([[x, 0, z], [x, HEIGHT, z]], 0.16, { color: '#3f9c95', steps: 1, sides: 7 });
            for (let y = 0; y < HEIGHT; y += 2) {
                kit.tube([[x, y, z], [nextX, y + 2, nextZ]], 0.07, { color: MILK, steps: 1, sides: 5 });
            }
        }
        kit.at([0, HEIGHT, 0], () => {
            kit.spin([[0, 0], [1.7, 0], [1.75, 0.2], [1.5, 0.8], [0.6, 1.8], [0.1, 2.8], [0, 2.8]], { color: RED, sides: 16 });
            flag(kit, [0, 2.7, 0], YELLOW, 1.3);
        });
    },
    moving: [
        {
            copies: 1,
            colors: [WHITE],
            build: seats,
            place(_i, time, copy) {
                copy.position.set(0, max(1, seatHeight(time)), 0);
                copy.rotation.set(0, 0, 0);
            },
        },
    ],
};

/** A ring of twelve seats facing out, with someone in each. */
function seats(kit: ShapeKit): void {
    kit.spin([[1.25, 0], [1.9, 0], [2, 0.15], [2, 0.5], [1.9, 0.6], [1.25, 0.6]], { color: YELLOW, sides: 24 });
    for (let i = 0; i < 12; i++) {
        kit.at([0, 0, 0], () => kit.at([0, 0.1, 2.1], () => {
            kit.box(0.55, 0.12, 0.5, { color: RED, round: 0.03 });
            kit.at([0, 0.1, -0.2], () => kit.box(0.55, 0.95, 0.12, { color: RED, round: 0.04 }));
            kit.at([0, 0.38, 0.02], () => {
                kit.puff([0.16, 0.26, 0.13], { color: BRIGHT[(i * 3) % 7], around: 8, up: 6, lump: 0 });
                kit.at([0, 0.38, 0], () => kit.ball(0.13, { color: i % 3 ? '#e8b890' : '#8a5a3c', rings: 5, sides: 8 }));
            });
        }), { turn: i / 12 * TAU });
    }
}
