import { TAU } from '../../shared/math.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { MILK } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { makeCart } from './cart.ts';

const { cos, sin } = Math;

const CONE = '#e2a45c';
const VANILLA = '#fff3e0';

/** Soft ice cream, winding up to a point. */
function swirl(kit: ShapeKit, radius: number, height: number): void {
    const turns = 3.4;
    const count = 46;
    const spiral = Array.from({ length: count }, (_, i): Vec3 => {
        const t = i / (count - 1);
        const angle = t * turns * TAU;
        const out = radius * (1 - t) ** 0.8 * 0.62;
        return [sin(angle) * out, radius * 0.22 + t * height, cos(angle) * out];
    });
    kit.tube(spiral, (t) => radius * 0.42 * (1 - t * 0.82) + 0.004, { color: VANILLA, steps: 60, sides: 8 });
}

export const iceCream = makeCart({
    name: 'Ice cream',
    colors: ['#8fd3c1', MILK],
    topper(kit) {
        kit.at([0, 0.02, 0], () => kit.spin([[0, 0], [0.05, 0.02], [0.3, 0.66], [0.33, 0.68], [0.31, 0.72], [0, 0.7]], { color: CONE, tile: 'waffle', sides: 16 }));
        kit.at([0, 0.72, 0], () => swirl(kit, 0.42, 0.62));
        // a cherry
        kit.at([0.02, 1.42, 0], () => {
            kit.ball(0.085, { color: '#e8303a', rings: 6, sides: 10 });
            kit.tube([[0, 0.07, 0], [0.03, 0.17, 0], [0.09, 0.22, 0]], 0.009, { color: '#5a7a3c', steps: 5, sides: 4 });
        });
    },
    wares(kit) {
        ['#ffb0cf', VANILLA, '#a9d8b8', '#8a5d3f'].forEach((color, i) => {
            kit.at([-0.5 + i * 0.18, 0.02, 0], () => {
                kit.spin([[0, 0], [0.02, 0.01], [0.055, 0.14], [0, 0.14]], { color: CONE, sides: 8 });
                kit.at([0, 0.18, 0], () => kit.ball(0.062, { color, rings: 6, sides: 9 }));
            });
        });
    },
});
