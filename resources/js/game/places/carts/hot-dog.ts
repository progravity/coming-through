import type { Vec3 } from '../../shared/vectors.ts';
import { MILK, RED } from '../palette.ts';
import { makeCart } from './cart.ts';

const { abs, max, min, sqrt } = Math;

const BUN = '#e6a95a';
const SAUSAGE = '#c9503a';
const MUSTARD = '#ffd04a';

/** Rounds off both ends of the sausage. */
const sausageRadius = (t: number): number => 0.15 * min(1, sqrt(max(0, 1 - (abs(t - 0.5) * 2) ** 6)) + 0.15);

export const hotDog = makeCart({
    name: 'Hot dog',
    colors: [RED, MUSTARD],
    topper(kit) {
        kit.tube([[0, 0, 0], [0, 0.32, 0]], 0.05, { color: MILK, steps: 1, sides: 8 });
        kit.at([0, 0.42, 0], () => {
            for (const side of [-1, 1]) {
                kit.at([0, -0.02, side * 0.14], () => kit.puff([0.62, 0.19, 0.2], { color: BUN, lump: 0.015, around: 16, up: 9 }));
            }
            kit.tube([[-0.7, 0.08, 0], [-0.45, 0.13, 0], [0, 0.15, 0], [0.45, 0.13, 0], [0.7, 0.08, 0]], sausageRadius, { color: SAUSAGE, steps: 16, sides: 10 });
            const zigzag = Array.from({ length: 19 }, (_, i): Vec3 => [-0.55 + i / 18 * 1.1, 0.285, (i % 2 ? 1 : -1) * 0.065]);
            kit.tube(zigzag, 0.028, { color: MUSTARD, steps: 60, sides: 6 });
        }, { turn: 0.35, tip: 0.25, roll: 0.12 });
    },
    wares(kit) {
        for (let i = 0; i < 3; i++) {
            kit.at([-0.5 + i * 0.26, 0.05, 0], () => {
                kit.puff([0.05, 0.045, 0.13], { color: BUN, around: 8, up: 6, lump: 0 });
                kit.at([0, 0.03, 0], () => kit.puff([0.03, 0.03, 0.15], { color: SAUSAGE, around: 7, up: 5, lump: 0 }));
            });
        }
        // bottles of ketchup and mustard
        [RED, MUSTARD].forEach((color, i) => {
            kit.at([[0.32, 0.44][i], 0, 0.05], () => kit.spin([[0, 0], [0.04, 0], [0.045, 0.16], [0.012, 0.2], [0.006, 0.27], [0, 0.27]], { color, sides: 8 }));
        });
    },
});
