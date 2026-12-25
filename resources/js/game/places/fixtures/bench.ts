import { blend } from '../../shared/colors.ts';
import { pick } from '../../shared/seeded-random.ts';
import { IRON } from '../palette.ts';
import { type EdgeFixture, threeCircles } from './fixture.ts';

const KNOTTY = '#8a5a3c';
const WIDTH = 1.78;

export const bench: EdgeFixture = {
    name: 'Bench',
    out: 5.42,
    room: 1.05,
    solid: threeCircles(5.4, 0.36),
    build(kit, random) {
        const wood = pick(random, ['#c98a54', '#b8764a', '#d9a066']);
        const color = pick(random, [IRON, '#2f6b68', '#5a3f52']);
        for (const side of [-1, 0, 1]) {
            const x = side * 0.74;
            // front leg, seat and back in one curve, then the back leg, then a brace between them
            kit.tube([[x, 0, 0.27], [x, 0.05, 0.25], [x, 0.24, 0.21], [x, 0.4, 0.24], [x, 0.43, 0.1], [x, 0.41, -0.12], [x, 0.5, -0.2], [x, 0.86, -0.31]], 0.032, { color, sides: 6, steps: 20 });
            kit.tube([[x, 0.39, -0.1], [x, 0.22, -0.17], [x, 0.05, -0.28], [x, 0, -0.31]], 0.032, { color, sides: 6, steps: 8 });
            kit.tube([[x, 0.06, 0.24], [x, 0.12, 0.12], [x, 0.19, 0], [x, 0.12, -0.12], [x, 0.06, -0.25]], 0.02, { color, sides: 5, steps: 10 });
            if (side) {
                // armrests, at the ends only
                kit.tube([[x, 0.4, 0.23], [x, 0.56, 0.25], [x, 0.66, 0.2], [x, 0.66, 0.02], [x, 0.63, -0.24]], 0.03, { color, sides: 6, steps: 14 });
                kit.at([x, 0.62, 0.22], () => kit.ball(0.045, { color, rings: 5, sides: 8 }));
            }
        }
        for (let i = 0; i < 4; i++) {
            const plank = blend(wood, KNOTTY, (i % 2) * 0.16);
            // the front plank dips a little
            kit.at([0, 0.435 + (i === 0 ? -0.012 : 0), 0.2 - i * 0.115], () => kit.box(WIDTH, 0.045, 0.1, { color: plank, tile: 'planks', round: 0.016 }));
        }
        for (let i = 0; i < 3; i++) {
            const plank = blend(wood, KNOTTY, i % 2 ? 0 : 0.14);
            kit.at([0, 0.56 + i * 0.125, -0.205 - i * 0.044], () => kit.box(WIDTH, 0.1, 0.042, { color: plank, tile: 'planks', round: 0.016 }), { tip: -0.29 });
        }
    },
};
