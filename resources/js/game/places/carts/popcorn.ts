import { lerp, TAU } from '../../shared/math.ts';
import { pick, rng } from '../../shared/seeded-random.ts';
import { MILK, RED } from '../palette.ts';
import { makeCart } from './cart.ts';

const { cos, PI, sin, sqrt } = Math;

export const popcorn = makeCart({
    name: 'Popcorn',
    colors: [RED, MILK],
    topper(kit) {
        // a striped tub with a wavy rim
        for (let i = 0; i < 12; i++) {
            const from = i / 12 * TAU;
            const to = (i + 1) / 12 * TAU;
            kit.sheet((u, v) => {
                const angle = lerp(from, to, u);
                const radius = lerp(0.26, 0.37, v);
                return [sin(angle) * radius, v * 0.68 + (v > 0.99 ? sin(u * PI) * 0.05 : 0), cos(angle) * radius];
            }, 3, 2, { color: i % 2 ? MILK : RED });
        }
        const random = rng(4);
        for (let i = 0; i < 30; i++) {
            const angle = random() * TAU;
            const out = sqrt(random()) * 0.34;
            const size = 0.085 + random() * 0.05;
            // heaped up in the middle
            const y = 0.7 + (1 - out * 2.4) * 0.3 * random() + 0.02;
            kit.at([sin(angle) * out, y, cos(angle) * out], () => {
                kit.puff([size, size, size], { color: pick(random, ['#fff3cf', '#ffe49a', MILK]), around: 8, up: 6, lump: 0.22, seed: i });
            });
        }
    },
    wares(kit) {
        for (let i = 0; i < 3; i++) {
            kit.at([-0.48 + i * 0.24, 0, 0.02], () => {
                kit.box(0.15, 0.2, 0.11, { color: RED, tile: 'stripe', taper: 1.25, round: 0.01 });
                kit.at([0, 0.22, 0], () => kit.puff([0.09, 0.06, 0.07], { color: '#ffe9a8', around: 9, up: 6, lump: 0.25, seed: i }));
            });
        }
    },
});
