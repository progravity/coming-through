import { tint } from '../../shared/colors.ts';
import { pick } from '../../shared/seeded-random.ts';
import { groundShade } from '../shape-kit.ts';
import { type EdgeFixture, oneCircle } from './fixture.ts';

export const planter: EdgeFixture = {
    name: 'Planter',
    out: 5.32,
    room: 0.7,
    solid: oneCircle(5.32, 0.55),
    build(kit, random) {
        const color = pick(random, ['#e9dcc6', '#d98a62', '#8fb8b0']);
        kit.spin([
            [0, 0], [0.34, 0], [0.36, 0.06], [0.3, 0.1], [0.36, 0.2], [0.47, 0.42], [0.54, 0.48], [0.55, 0.54], [0.5, 0.57], [0.46, 0.52], [0, 0.5],
        ], { color, tile: 'stucco', sides: 18, shade: groundShade(0.4) });
        kit.spin([[0.39, 0.26], [0.425, 0.28], [0.435, 0.33], [0.43, 0.35]], { color: tint(color, 0.2), sides: 18 });
        const flowers = pick(random, ['#e8506a', '#ffb63d', '#b07ad0', '#ff9ab0']);
        kit.at([0, 0.58, 0], () => kit.puff([0.52, 0.24, 0.52], { color: flowers, tile: 'bloom', around: 18, up: 10, seed: 3, lump: 0.05 }));
        kit.at([0, 0.95, 0], () => kit.puff([0.24, 0.42, 0.24], { color: '#74bb5c', tile: 'leaf', around: 12, up: 9, lump: 0.08, seed: 1 }));
    },
};
