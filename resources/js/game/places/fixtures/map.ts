import { tint } from '../../shared/colors.ts';
import { lerp } from '../../shared/math.ts';
import { pick } from '../../shared/seeded-random.ts';
import { BRASS } from '../palette.ts';
import { type EdgeFixture, oneCircle } from './fixture.ts';

const { abs } = Math;

/** A map of the park on two posts, under a little roof. */
export const map: EdgeFixture = {
    name: 'Park map',
    out: 5.55,
    room: 1.05,
    solid: oneCircle(5.55, 0.5),
    build(kit, random) {
        const color = pick(random, ['#2f6b68', '#4d6fa8', '#a8503c']);
        for (const side of [-1, 1]) {
            kit.at([side * 0.7, 0, 0], () => {
                kit.box(0.12, 1.95, 0.12, { color, round: 0.03 });
                kit.at([0, 1.95, 0], () => kit.ball(0.085, { color: BRASS, sides: 10, rings: 6 }));
            });
        }
        kit.at([0, 0.72, 0], () => {
            kit.box(1.34, 1.02, 0.09, { color: tint(color, 0.2), round: 0.03 });
            kit.at([0, 0.06, 0.05], () => kit.box(1.2, 0.9, 0.02, { tile: 'map', round: 0.004 }));
        });
        kit.at([0, 1.78, 0], () => {
            kit.sheet((u, v) => [lerp(-0.92, 0.92, u), 0.26 - abs(u - 0.5) * 0.5, lerp(-0.22, 0.22, v)], 2, 1, {
                color: '#c9583f',
                tile: 'shingle',
                onTile: (u, v) => [u, v * 0.3],
            });
            kit.cut([[-0.86, 0], [0.86, 0], [0, 0.24]], 0.08, { color, bevel: 0.01 });
        });
    },
};
