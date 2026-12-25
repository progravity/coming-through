import { light } from '../../shared/colors.ts';
import { pick } from '../../shared/seeded-random.ts';
import type { Plant } from './plant.ts';

export const flowerBed: Plant = {
    name: 'Flower bed',
    radius: 1.4,
    build(kit, random) {
        const color = pick(random, ['#e8506a', '#ffb63d', '#b07ad0']);
        // round, then squashed from front to back
        kit.at([0, 0, 0], () => {
            kit.spin([[1.5, 0], [1.55, 0.1], [1.5, 0.22], [1.36, 0.22], [1.34, 0.12]], { color: '#e9dcc6', tile: 'stone', sides: 22 });
            kit.spin([[1.36, 0.16], [0.9, 0.42], [0, 0.5]], { color, tile: 'bloom', sides: 22, crease: -1 });
            kit.at([0, 0.4, 0], () => kit.puff([0.62, 0.5, 0.62], { color: light(color, 0.4), tile: 'bloom', around: 14, up: 9, lump: 0.06 }));
        }, { scale: [1, 1, 0.62] });
    },
};
