import { TAU } from '../../shared/math.ts';
import { pick } from '../../shared/seeded-random.ts';
import { IRON, LAMPLIGHT } from '../palette.ts';
import { type EdgeFixture, oneCircle } from './fixture.ts';

const { cos, sin } = Math;

/** A lamppost with a hanging flower basket on each side. */
export const lamp: EdgeFixture = {
    name: 'Lamppost',
    out: 5.74,
    room: 0.45,
    solid: oneCircle(5.74, 0.2),
    build(kit, random) {
        const color = pick(random, ['#2f5d62', IRON, '#5b3f58']);
        const flowers = pick(random, ['#e8506a', '#ffb63d', '#b07ad0', '#ff8a6a']);
        kit.spin([
            [0, 0], [0.2, 0], [0.21, 0.05], [0.19, 0.1], [0.13, 0.16], [0.12, 0.4], [0.145, 0.44], [0.145, 0.5], [0.085, 0.58], [0.06, 0.75],
            [0.052, 2.7], [0.085, 2.74], [0.085, 2.8], [0.05, 2.86], [0.05, 3.1], [0.11, 3.16], [0.13, 3.2], [0, 3.2],
        ], { color, sides: 12 });
        kit.at([0, 3.2, 0], () => {
            kit.spin([[0.1, 0], [0.15, 0.06], [0.205, 0.3], [0.2, 0.34], [0, 0.34]], { color: LAMPLIGHT, tile: 'glow', sides: 12 });
            for (let i = 0; i < 6; i++) {
                const angle = i / 6 * TAU;
                kit.tube([[sin(angle) * 0.115, 0.01, cos(angle) * 0.115], [sin(angle) * 0.215, 0.34, cos(angle) * 0.215]], 0.011, { color, steps: 1, sides: 4 });
            }
            kit.spin([[0.24, 0.33], [0.245, 0.36], [0.14, 0.47], [0.06, 0.53], [0.035, 0.56], [0.05, 0.6], [0.03, 0.65], [0, 0.67]], { color, sides: 12 });
        });
        for (const side of [-1, 1]) {
            kit.tube([[0, 2.62, 0], [side * 0.2, 2.72, 0], [side * 0.42, 2.7, 0], [side * 0.47, 2.6, 0]], 0.02, { color, sides: 5, steps: 10 });
            kit.at([side * 0.46, 2.17, 0], () => {
                kit.spin([[0, 0], [0.12, 0.02], [0.2, 0.12], [0.22, 0.2], [0.2, 0.21], [0, 0.19]], { color: '#8a5d3f', tile: 'slats', sides: 10 });
                kit.at([0, 0.25, 0], () => kit.puff([0.29, 0.17, 0.29], { color: flowers, tile: 'bloom', around: 12, up: 8, seed: side + 2, lump: 0.06 }));
                for (let i = 0; i < 3; i++) {
                    const angle = i / 3 * TAU;
                    kit.tube([[sin(angle) * 0.2, 0.2, cos(angle) * 0.2], [0, 0.44, 0]], 0.008, { color, steps: 1, sides: 4 });
                }
            });
        }
    },
};
