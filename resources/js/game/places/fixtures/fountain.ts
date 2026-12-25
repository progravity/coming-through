import { tint } from '../../shared/colors.ts';
import { pick } from '../../shared/seeded-random.ts';
import { BRASS } from '../palette.ts';
import { groundShade } from '../shape-kit.ts';
import { type EdgeFixture, oneCircle } from './fixture.ts';

export const fountain: EdgeFixture = {
    name: 'Drinking fountain',
    out: 5.45,
    room: 0.5,
    solid: oneCircle(5.45, 0.34),
    build(kit, random) {
        const color = pick(random, ['#8fb8b0', '#e9dcc6', '#c9a9b8']);
        kit.spin([
            [0, 0], [0.26, 0], [0.27, 0.06], [0.19, 0.1], [0.15, 0.16], [0.13, 0.62], [0.17, 0.7], [0.3, 0.78], [0.33, 0.86], [0.31, 0.9], [0.27, 0.87], [0.18, 0.82], [0, 0.81],
        ], { color, tile: 'stone', sides: 16, shade: groundShade(0.4) });
        kit.spin([[0, 0.835], [0.265, 0.86]], { color: '#7cc4e0', sides: 14 });
        // the tap, and the water arching out of it
        kit.tube([[0, 0.81, -0.18], [0, 0.98, -0.17], [0, 1.02, -0.09], [0, 0.99, -0.04]], 0.024, { color: BRASS, steps: 8, sides: 6 });
        kit.tube([[0, 0.98, -0.04], [0, 1.03, 0.04], [0, 0.98, 0.12], [0, 0.86, 0.15]], 0.012, { color: '#c4ecf8', steps: 8, sides: 5 });
        // a step for children
        kit.at([0, 0.1, 0.1], () => kit.box(0.34, 0.16, 0.3, { color: tint(color, 0.12), tile: 'stone' }));
    },
};
