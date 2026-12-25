import { tint } from '../../shared/colors.ts';
import { pick } from '../../shared/seeded-random.ts';
import { star } from '../outlines.ts';
import { MILK } from '../palette.ts';
import { groundShade } from '../shape-kit.ts';
import { type EdgeFixture, oneCircle } from './fixture.ts';

const { cos, sin } = Math;

export const bin: EdgeFixture = {
    name: 'Trash can',
    out: 5.5,
    room: 0.42,
    solid: oneCircle(5.5, 0.3),
    build(kit, random) {
        const color = pick(random, ['#3f9c95', '#5a9e5c', '#d8694c', '#4d7fc0']);
        const trim = tint(color, 0.3);
        kit.spin([[0, 0], [0.22, 0], [0.235, 0.04], [0.235, 0.08]], { color: trim, sides: 16 });
        kit.spin([[0.225, 0.08], [0.24, 0.4], [0.235, 0.74]], { color, tile: 'slats', sides: 18, shade: groundShade(0.3, 0.85) });
        for (const y of [0.2, 0.62]) {
            kit.spin([[0.235, y], [0.255, y + 0.01], [0.255, y + 0.05], [0.235, y + 0.06]], { color: trim, sides: 18 });
        }
        kit.spin([[0.23, 0.74], [0.275, 0.75], [0.28, 0.79], [0.26, 0.82], [0.24, 0.83]], { color: trim, sides: 18 });
        // four posts hold the lid over the dark opening
        for (const angle of [0.7, 2.44, 3.84, 5.58]) {
            kit.tube([[sin(angle) * 0.235, 0.8, cos(angle) * 0.235], [sin(angle) * 0.235, 1.0, cos(angle) * 0.235]], 0.022, { color: trim, steps: 1, sides: 5 });
        }
        kit.spin([[0, 0.8], [0.2, 0.81]], { color: '#2a2535', sides: 14 });
        kit.spin([[0.225, 0.98], [0.28, 0.98], [0.285, 1.01], [0.25, 1.08], [0.15, 1.15], [0.05, 1.18], [0.045, 1.22], [0, 1.23]], { color, sides: 18 });
        kit.at([0, 0.42, 0.245], () => kit.cut(star(3, 0.085, 0.05), 0.02, { color: MILK, bevel: 0.006 }));
    },
};
