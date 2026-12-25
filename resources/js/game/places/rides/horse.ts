import { clamp, lerp } from '../../shared/math.ts';
import { BRASS, MILK, WHITE } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';

const { cos, PI, sin } = Math;

/** A carousel horse, facing +z, with its middle at 0. It's white, for its copies to color. */
export function horse(kit: ShapeKit): void {
    const color = WHITE;
    // body, neck and head
    kit.puff([0.24, 0.27, 0.52], { color, lump: 0, around: 14, up: 9 });
    kit.tube([[0, 0.08, 0.34], [0, 0.36, 0.52], [0, 0.62, 0.62]], (t) => lerp(0.2, 0.12, t), { color, steps: 8, sides: 9 });
    kit.at([0, 0.68, 0.74], () => kit.puff([0.105, 0.115, 0.24], { color, lump: 0, around: 10, up: 8 }), { tip: 0.42 });
    for (const side of [-1, 1]) {
        // an ear and an eye, then a front leg and a back leg, then their hooves
        kit.at([side * 0.06, 0.84, 0.6], () => kit.spin([[0.045, 0], [0, 0.13]], { color, sides: 6 }));
        kit.at([side * 0.1, 0.73, 0.7], () => kit.ball(0.022, { color: '#2a2030', rings: 4, sides: 6 }));
        kit.tube([[side * 0.13, -0.12, 0.36], [side * 0.14, -0.34, 0.58], [side * 0.14, -0.58, 0.44]], (t) => lerp(0.085, 0.045, t), { color, steps: 6, sides: 7 });
        kit.tube([[side * 0.13, -0.12, -0.36], [side * 0.14, -0.38, -0.34], [side * 0.14, -0.62, -0.6]], (t) => lerp(0.1, 0.045, t), { color, steps: 6, sides: 7 });
        kit.at([side * 0.14, -0.61, 0.44], () => kit.ball(0.055, { color: BRASS, rings: 4, sides: 6 }));
        kit.at([side * 0.14, -0.65, -0.61], () => kit.ball(0.055, { color: BRASS, rings: 4, sides: 6 }));
    }
    // mane and tail
    kit.tube([[0, 0.84, 0.56], [0, 0.74, 0.42], [0, 0.5, 0.36], [0, 0.3, 0.26]], (t) => 0.075 * (1 - t * 0.3), { color: MILK, steps: 8, sides: 6 });
    kit.tube([[0, 0.12, -0.5], [0, 0.16, -0.72], [0, -0.1, -0.84], [0, -0.36, -0.78]], (t) => 0.08 * sin(PI * clamp(t * 0.85 + 0.12)), { color: MILK, steps: 10, sides: 7 });
    // saddle and blanket
    kit.at([0, 0.24, -0.04], () => kit.puff([0.2, 0.06, 0.22], { color: '#c23b50', lump: 0, around: 10, up: 6 }));
    kit.sheet((u, v) => {
        const angle = lerp(-1.75, 1.75, u);
        return [sin(angle) * 0.255, cos(angle) * 0.285, lerp(-0.2, 0.14, v)];
    }, 10, 1, { color: '#4d7fc0' });
}
