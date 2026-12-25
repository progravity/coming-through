import { pick } from '../../shared/seeded-random.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { groundShade } from '../shape-kit.ts';
import { inShade, type Plant } from './plant.ts';

const BARK = '#8a5d3f';

/** The puffs of leaves: where each is above the trunk, and its radius. */
const CROWN: { at: Vec3; radius: number }[] = [
    { at: [0, 0.35, 0], radius: 1.25 },
    { at: [0.85, -0.12, 0.25], radius: 0.85 },
    { at: [-0.85, -0.05, 0.2], radius: 0.9 },
    { at: [0.1, -0.15, 0.85], radius: 0.8 },
    { at: [-0.1, -0.1, -0.8], radius: 0.85 },
    { at: [0.2, 1.1, 0.05], radius: 0.78 },
];

export const oak: Plant = {
    name: 'Shade tree',
    radius: 1.7,
    build(kit, random) {
        const greens = pick(random, [['#74bb5c', '#86ca68', '#69b058'], ['#86ca68', '#9ad472', '#78bd60'], ['#62b068', '#74bd70', '#58a462']]);
        const tall = 2 + random() * 0.5;
        kit.spin([[0.17 * 1.7, 0], [0.17 * 1.15, 0.16], [0.17, 0.5], [0.17 * 0.8, tall + 0.6]], { color: BARK, tile: 'bark', sides: 9, shade: groundShade(0.5) });
        for (const side of [-1, 1]) {
            kit.tube([[0, tall - 0.4, 0], [side * 0.35, tall + 0.1, 0.1 * side], [side * 0.75, tall + 0.5, 0.2]], (t) => 0.09 * (1 - t * 0.5), { color: BARK, tile: 'bark', steps: 6, sides: 6 });
        }
        CROWN.forEach(({ at: [x, y, z], radius }, i) => {
            kit.at([x, tall + 1.1 + y, z], () => {
                kit.puff([radius, radius * 0.88, radius], {
                    color: (point) => inShade(greens[i % 3], 0.3 - (y + point[1]) * 0.3, 0.42),
                    tile: 'leaf',
                    around: 18,
                    up: 12,
                    lump: 0.065,
                    seed: i * 1.7 + CROWN.length,
                });
            });
        });
    },
};
