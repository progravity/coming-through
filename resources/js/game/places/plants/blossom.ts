import { lerp } from '../../shared/math.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { inShade, type Plant } from './plant.ts';

const BARK = '#7a5566';
const PINKS = ['#ffb3cd', '#ffc6da', '#ffa2c2'];
const TALL = 1.8;

/** The puffs of blossom: where each is, measured from just below the top of the trunk, and its radius. */
const CROWN: { at: Vec3; radius: number }[] = [
    { at: [0, 1.45, 0], radius: 1.0 },
    { at: [0.85, 0.95, 0.2], radius: 0.8 },
    { at: [-0.85, 1.0, 0.1], radius: 0.85 },
    { at: [0.1, 0.85, 0.75], radius: 0.72 },
    { at: [-0.05, 0.95, -0.75], radius: 0.75 },
    { at: [0.3, 2.05, 0], radius: 0.6 },
];

export const blossom: Plant = {
    name: 'Blossom tree',
    radius: 1.5,
    build(kit) {
        // a trunk with a bend in it
        kit.tube([[0, 0, 0], [0.08, 0.7, 0], [-0.06, 1.4, 0.05], [0.05, TALL + 0.8, 0]], (t) => lerp(0.2, 0.1, t), { color: BARK, tile: 'bark', steps: 10, sides: 8 });
        for (const side of [-1, 1]) {
            kit.tube([[0, TALL - 0.3, 0], [side * 0.5, TALL + 0.2, 0.1], [side * 0.9, TALL + 0.5, 0.15 * side]], (t) => 0.08 * (1 - t * 0.5), { color: BARK, tile: 'bark', steps: 6, sides: 6 });
        }
        CROWN.forEach(({ at: [x, y, z], radius }, i) => {
            kit.at([x, TALL + y - 0.3, z], () => {
                kit.puff([radius, radius * 0.82, radius], {
                    color: (point) => inShade(PINKS[i % 3], 0.3 - point[1] * 0.5, 0.5, '#b06a9a'),
                    tile: 'leaf',
                    around: 14,
                    up: 10,
                    lump: 0.1,
                    seed: i * 2,
                });
            });
        });
    },
};
