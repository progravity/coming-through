// Striped cloth awnings with scalloped edges, over shops and carts.
import { Shape } from 'three';
import { tint } from '../shared/colors.ts';
import { lerp } from '../shared/math.ts';
import { MILK } from './palette.ts';
import type { ShapeKit } from './shape-kit.ts';

const { max, PI, round, sin } = Math;

/** A row of round flaps hanging from a level edge, `drop` meters deep. */
export function scallops(kit: ShapeKit, width: number, drop: number, y: number, z: number, colors: readonly string[]): void {
    if (kit.simple) {
        // from far away the flaps are plain squares, fewer and wider
        const count = max(1, round(width / 0.5));
        const step = max(1, round(colors.length / count));
        kit.at([0, y, z], () => {
            for (let i = 0; i < count; i++) {
                kit.sheet((u, v) => [-width / 2 + width * (i + u) / count, -v * drop * 0.8, 0], 1, 1, { color: colors[(i * step) % colors.length] });
            }
        });
        return;
    }
    const count = max(2, round(width / 0.24));
    const size = width / count;
    for (let i = 0; i < count; i++) {
        const flap = new Shape();
        flap.moveTo(-size / 2, 0);
        flap.lineTo(-size / 2, -drop * 0.45);
        flap.quadraticCurveTo(-size / 2, -drop, 0, -drop);
        flap.quadraticCurveTo(size / 2, -drop, size / 2, -drop * 0.45);
        flap.lineTo(size / 2, 0);
        kit.at([-width / 2 + size * (i + 0.5), y, z], () => {
            kit.cut(flap, 0.03, { color: colors[i % colors.length], bevel: 0, curveSteps: 5 });
        });
    }
}

interface AwningShape {
    width: number;
    /** Where its back edge is fixed. */
    y: number;
    z: number;
    /** How far it sticks out, and how far it comes down over that. */
    out: number;
    fall: number;
    colors: readonly string[];
}

/** A cloth awning that sags a little. */
export function awning(kit: ShapeKit, { width, y, z, out, fall, colors }: AwningShape): void {
    const stripes = max(4, round(width / 0.5) * 2);
    const stripe = width / stripes;
    for (let i = 0; i < stripes; i++) {
        const left = -width / 2 + stripe * i;
        kit.sheet((u, v) => [
            left + u * stripe,
            y - fall * v - sin(v * PI) * 0.06 + sin(u * PI) * 0.015,
            z + out * v,
        ], 1, 5, { color: colors[i % colors.length] });
    }
    scallops(kit, width, 0.2, y - fall + 0.01, z + out, colors);
    kit.tube([[-width / 2, y - fall, z + out], [width / 2, y - fall, z + out]], 0.022, { color: MILK, steps: 1, sides: 6 });
    // cloth closes the ends
    for (const side of [-1, 1]) {
        kit.sheet((u, v) => [
            side * width / 2,
            lerp(y - (fall + 0.06 * sin(u * PI)) * u, y - fall - 0.02, v * u),
            z + out * u,
        ], 5, 1, { color: tint(colors[0], 0.12) });
    }
}
