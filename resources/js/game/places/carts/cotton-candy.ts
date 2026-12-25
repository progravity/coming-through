import type { Vec3 } from '../../shared/vectors.ts';
import { MILK, WHITE } from '../palette.ts';
import { makeCart } from './cart.ts';

const PINK = '#ffb0cf';
const BLUE = '#a9d8f0';

/** Where each puff is, its radius and its color. */
const PUFFS: { at: Vec3; radius: number; color: string }[] = [
    { at: [0, 0.82, 0], radius: 0.36, color: '#ffa9cc' },
    { at: [0.2, 0.66, 0.06], radius: 0.24, color: '#ff9ac0' },
    { at: [-0.21, 0.7, -0.03], radius: 0.25, color: '#ffb8d6' },
    { at: [0.05, 0.68, 0.2], radius: 0.23, color: '#ffa9cc' },
    { at: [0, 1.08, -0.02], radius: 0.23, color: '#ffc4dd' },
    { at: [-0.02, 0.7, -0.2], radius: 0.24, color: '#ff9ac0' },
];

export const cottonCandy = makeCart({
    name: 'Cotton candy',
    colors: ['#ff9ac0', '#fff3f7'],
    topper(kit) {
        kit.spin([[0, 0], [0.03, 0], [0.15, 0.5], [0, 0.5]], { color: MILK, tile: 'stripe', sides: 12 });
        PUFFS.forEach(({ at, radius, color }, i) => {
            kit.at(at, () => kit.puff([radius, radius * 0.92, radius], { color, around: 14, up: 9, seed: i, lump: 0.07 }));
        });
    },
    wares(kit) {
        [PINK, BLUE, PINK].forEach((color, i) => {
            kit.at([[-0.5, -0.2, 0.1][i], 0, 0.02], () => {
                kit.tube([[0, 0, 0], [0, 0.24, 0]], 0.012, { color: WHITE, steps: 1, sides: 5 });
                kit.at([0, 0.36, 0], () => kit.puff([0.13, 0.17, 0.13], { color, around: 10, up: 7, lump: 0.08 }));
            });
        });
    },
});
