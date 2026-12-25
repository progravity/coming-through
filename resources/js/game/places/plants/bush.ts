import { pick, rng } from '../../shared/seeded-random.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { MILK } from '../palette.ts';
import { inShade, type Plant } from './plant.ts';

const GREENS = ['#74bb5c', '#86ca68', '#66b05c'];

const PUFFS: { at: Vec3; radius: number }[] = [
    { at: [0, 0.42, 0], radius: 0.55 },
    { at: [0.6, 0.3, 0.1], radius: 0.42 },
    { at: [-0.62, 0.33, 0.05], radius: 0.45 },
    { at: [0.2, 0.28, 0.42], radius: 0.36 },
];

export const bush: Plant = {
    name: 'Bushes',
    radius: 0.9,
    build(kit) {
        PUFFS.forEach(({ at, radius }, i) => {
            kit.at(at, () => {
                kit.puff([radius, radius * 0.85, radius], {
                    color: (point) => inShade(GREENS[i % 3], 0.2 - point[1], 0.5),
                    tile: 'leaf',
                    around: 13,
                    up: 9,
                    lump: 0.1,
                    seed: i + 1,
                });
            });
        });
        // berries and flowers
        const random = rng(3);
        for (let i = 0; i < 9; i++) {
            kit.at([(random() - 0.5) * 1.5, 0.5 + random() * 0.32, 0.35 + random() * 0.2], () => {
                kit.ball(0.06, { color: pick(random, ['#ff9ab0', '#ffd04a', MILK]), rings: 4, sides: 7 });
            });
        }
    },
};
