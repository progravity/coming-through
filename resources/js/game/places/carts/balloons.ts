import { tint } from '../../shared/colors.ts';
import { BRIGHT, MILK, RED } from '../palette.ts';
import { makeCart } from './cart.ts';

const { cos, sin, sqrt } = Math;

const COUNT = 11;

export const balloonCart = makeCart({
    name: 'Balloon',
    colors: ['#ffb63d', RED],
    topper(kit) {
        for (let i = 0; i < COUNT; i++) {
            const color = BRIGHT[i % 7];
            // a spiral that spreads them evenly, highest in the middle
            const angle = i * 2.4;
            const out = 0.1 + 0.4 * sqrt(i / COUNT);
            const x = sin(angle) * out;
            const z = cos(angle) * out * 0.8;
            const y = 0.95 + (1 - out * 1.5) * 0.55 + (i % 3) * 0.07;
            kit.at([x, y, z], () => {
                kit.spin([[0, -0.24], [0.05, -0.21], [0.15, -0.08], [0.19, 0.06], [0.17, 0.17], [0.09, 0.24], [0, 0.26]], { color, sides: 12, crease: -1 });
                kit.at([0, -0.255, 0], () => kit.ball(0.028, { color: tint(color, 0.15), rings: 4, sides: 6 }));
            });
            kit.tube([[x, y - 0.26, z], [x * 0.4, 0.4, z * 0.4], [0, 0, 0]], 0.006, { color: MILK, steps: 5, sides: 4 });
        }
    },
    wares(kit) {
        for (let i = 0; i < 3; i++) {
            kit.at([-0.45 + i * 0.24, 0, 0], () => {
                kit.box(0.16, 0.16, 0.16, { color: BRIGHT[i + 2], round: 0.02 });
                kit.at([0, 0.16, 0], () => kit.ball(0.05, { color: MILK, rings: 5, sides: 8 }));
            });
        }
    },
});
