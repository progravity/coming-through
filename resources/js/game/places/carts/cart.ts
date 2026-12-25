// The cart itself. Every cart is the same one, selling something different under an oversized topper that can be read from
// far away.
import { light, tint } from '../../shared/colors.ts';
import { lerp, TAU } from '../../shared/math.ts';
import { scallops } from '../awning.ts';
import { star } from '../outlines.ts';
import { BRASS, IRON, MILK } from '../palette.ts';
import type { ParkObject } from '../park-object.ts';
import { groundShade, type ShapeKit } from '../shape-kit.ts';

const { cos, floor, PI, round, sin } = Math;

export interface Cart extends ParkObject {
    /** A topper that turns to face the wind and spins, in place of one that stands still. */
    spinner?: Spinner;
}

export interface Spinner {
    /** Where its hub is, above the ground and in front of the middle of the cart. */
    y: number;
    z: number;
    /** Radians a second. */
    speed: number;
    build(kit: ShapeKit): void;
}

interface Goods {
    name: string;
    /** The main color and the one it's striped with. */
    colors: readonly [string, string];
    /** What stands on the counter, with its middle at 0. */
    wares(kit: ShapeKit): void;
    /** What stands on the roof: something still, or a pole for a spinner. */
    topper(kit: ShapeKit): void;
    spinner?: Spinner;
}

const WIDTH = 1.7;
const DEPTH = 1.0;

/** The underside of the canopy's edge. */
const CANOPY = 2.08;

export function makeCart({ name, colors, wares, topper, spinner }: Goods): Cart {
    return {
        name: `${name} cart`,
        spinner,
        build(kit) {
            body(kit, colors);
            wheels(kit);
            // the handle
            kit.tube(
                [[WIDTH / 2 - 0.02, 0.8, 0.3], [WIDTH / 2 + 0.3, 0.86, 0.3], [WIDTH / 2 + 0.3, 0.86, -0.3], [WIDTH / 2 - 0.02, 0.8, -0.3]],
                0.025,
                { color: BRASS, steps: 14, sides: 6, tension: 0.1 },
            );
            for (const x of [-1, 1]) {
                for (const z of [-1, 1]) {
                    kit.tube([[x * 0.8, 1.0, z * 0.46], [x * 0.8, 2.12, z * 0.46]], 0.03, { color: MILK, steps: 1, sides: 7 });
                }
            }
            canopy(kit, colors);
            kit.at([0, CANOPY + 0.42, 0], () => kit.box(0.44, 0.07, 0.36, { color: MILK, round: 0.03 }));
            kit.at([0, 1.02, 0.28], () => wares(kit));
            till(kit);
            kit.at([0, CANOPY + 0.47, 0], () => topper(kit));
        },
    };
}

/** The body rides above its axles. The wheels stand clear of its sides, under the edge of the counter. */
function body(kit: ShapeKit, [main, second]: readonly [string, string]): void {
    kit.at([0, 0.42, 0], () => {
        kit.box(WIDTH, 0.54, DEPTH, { color: light(main, 0.1), round: 0.07, fine: true, shade: groundShade(0.4, 0.86) });
        kit.at([0, -0.05, 0], () => kit.box(WIDTH - 0.1, 0.07, DEPTH - 0.1, { color: tint(main, 0.35), round: 0.02 }));
        for (const side of [-1, 1]) {
            for (const half of [-1, 1]) {
                kit.at([half * 0.41, 0.19, side * (DEPTH / 2 + 0.004)], () => {
                    kit.box(0.68, 0.3, 0.02, { color: second === MILK ? MILK : light(second, 0.35), round: 0.008 });
                    kit.at([0, 0.15, side * 0.016], () => kit.cut(star(5, 0.11, 0.05), 0.02, { color: main, bevel: 0.005 }));
                });
            }
        }
        kit.at([0, 0.54, 0], () => kit.box(WIDTH + 0.22, 0.06, DEPTH + 0.34, { color: '#d9a066', tile: 'planks', round: 0.025 }));
    });
}

function wheels(kit: ShapeKit): void {
    const radius = 0.29;
    const out = DEPTH / 2 + 0.085;
    for (const x of [-0.56, 0.56]) {
        kit.tube([[x, radius, -out], [x, radius, out]], 0.026, { color: IRON, steps: 1, sides: 7, keep: true });
        for (const z of [-out, out]) {
            // its hub faces out
            kit.at([x, radius, z], () => wheel(kit, radius), { tip: z > 0 ? PI / 2 : -PI / 2 });
        }
        for (const z of [-0.3, 0.3]) {
            kit.at([x, radius, z], () => kit.box(0.07, 0.13, 0.07, { color: IRON, round: 0.01 }));
        }
    }
}

/** A spoked wheel, lying flat. */
function wheel(kit: ShapeKit, radius: number): void {
    kit.spin([[radius - 0.05, -0.028], [radius, -0.028], [radius, 0.028], [radius - 0.05, 0.028], [radius - 0.05, -0.028]], { color: MILK, sides: 22 });
    kit.spin([[0, -0.04], [0.06, -0.035], [0.06, 0.045], [0.03, 0.06], [0, 0.06]], { color: BRASS, sides: 10 });
    for (let i = 0; i < 8; i++) {
        const angle = i / 8 * TAU;
        kit.tube([[sin(angle) * 0.05, 0, cos(angle) * 0.05], [sin(angle) * (radius - 0.04), 0, cos(angle) * (radius - 0.04)]], 0.015, { color: MILK, steps: 1, sides: 5 });
    }
}

/** Striped cloth, sagging between its corners. */
function canopy(kit: ShapeKit, [main, second]: readonly [string, string]): void {
    const halfWidth = 1.08;
    const halfDepth = 0.8;
    // each side: the way it faces, half its length, and how far out it is
    const sides = [[0, halfWidth, halfDepth], [PI / 2, halfDepth, halfWidth], [PI, halfWidth, halfDepth], [-PI / 2, halfDepth, halfWidth]];
    for (const [turn, half, out] of sides) {
        kit.at([0, 0, 0], () => {
            const stripes = half > 0.9 ? 8 : 6;
            for (let i = 0; i < stripes; i++) {
                const left = -1 + 2 * i / stripes;
                kit.sheet((u, v) => {
                    // 1 at the bottom edge, 0 at the top, where it narrows to the cap
                    const down = 1 - v;
                    const narrow = lerp(0.16, 1, down);
                    return [(left + u * 2 / stripes) * half * narrow, CANOPY + 0.44 * (1 - down) - 0.05 * sin(down * PI), out * narrow];
                }, 1, 5, { color: i % 2 ? second : main });
            }
            const flaps = round(2 * half / 0.24);
            const colors = Array.from({ length: flaps }, (_, i) => (floor(i * stripes / flaps) % 2 ? second : main));
            scallops(kit, 2 * half, 0.2, CANOPY + 0.01, out, colors);
        }, { turn });
    }
}

function till(kit: ShapeKit): void {
    kit.at([0.56, 1.02, -0.12], () => {
        kit.box(0.34, 0.22, 0.3, { color: '#5b6b7a', round: 0.03 });
        kit.at([0, 0.2, 0], () => kit.box(0.28, 0.16, 0.06, { color: '#8fd3e8', round: 0.02 }), { tip: -0.35 });
    });
}
