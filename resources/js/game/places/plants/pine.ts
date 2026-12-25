import { blend } from '../../shared/colors.ts';
import { pick } from '../../shared/seeded-random.ts';
import { groundShade } from '../shape-kit.ts';
import type { Plant } from './plant.ts';

const { cos } = Math;

export const pine: Plant = {
    name: 'Pine',
    radius: 1.2,
    build(kit, random) {
        const green = pick(random, ['#4fa36f', '#5ab07a', '#459766']);
        kit.spin([[0.15 * 1.7, 0], [0.15 * 1.15, 0.16], [0.15, 0.5], [0.15 * 0.8, 1.1]], { color: '#8a5d3f', tile: 'bark', sides: 9, shade: groundShade(0.5) });
        // four skirts of branches, smaller and lighter toward the top, with wavy edges
        for (let i = 0; i < 4; i++) {
            const radius = 1.35 - i * 0.29;
            const bottom = 0.85 + i * 0.92;
            kit.spin([
                [radius * 0.55, bottom + 0.16], [radius, bottom], [radius * 0.96, bottom + 0.1],
                [radius * 0.5, bottom + 0.72], [radius * 0.1, bottom + 1.35], [0, bottom + 1.4],
            ], {
                color: blend(green, '#8fd08a', i * 0.07),
                tile: 'leaf',
                sides: 16,
                wave: (angle, y) => (y < bottom + 0.12 ? 1 + 0.07 * cos(angle * 8) : 1),
            });
        }
    },
};
