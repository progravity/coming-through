import { TAU } from '../../shared/math.ts';
import { star } from '../outlines.ts';
import { BRIGHT, MILK } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { makeCart } from './cart.ts';

const { cos, PI, sin } = Math;

/** A big pinwheel facing +z, with its hub at 0: eight curved blades. */
function pinwheel(kit: ShapeKit): void {
    const radius = 0.62;
    for (let i = 0; i < 8; i++) {
        kit.at([0, 0, 0], () => {
            kit.sheet((u, v) => {
                const angle = u * 0.72;
                const out = v * radius;
                return [sin(angle) * out, cos(angle) * out, 0.16 * radius * sin(u * PI) * v + 0.03];
            }, 4, 3, { color: BRIGHT[i % 7] });
        }, { roll: i / 8 * TAU });
    }
    kit.at([0, 0, 0.09], () => kit.ball(0.09, { color: '#ffd04a', rings: 6, sides: 10 }));
}

export const pinwheels = makeCart({
    name: 'Pinwheel',
    colors: ['#8a62b8', '#ffd04a'],
    // a pole for the big one
    topper: (kit) => kit.tube([[0, -0.02, 0], [0, 0.88, 0]], 0.035, { color: MILK, steps: 1, sides: 7 }),
    spinner: { y: 3.45, z: 0.06, speed: 1.6, build: pinwheel },
    wares(kit) {
        for (let i = 0; i < 4; i++) {
            kit.at([-0.5 + i * 0.2, 0, 0], () => {
                kit.tube([[0, 0, 0], [0, 0.24, 0]], 0.01, { color: MILK, steps: 1, sides: 4 });
                kit.at([0, 0.27, 0.02], () => kit.cut(star(4, 0.1, 0.045, i), 0.015, { color: BRIGHT[i], bevel: 0 }));
            });
        }
    },
});
