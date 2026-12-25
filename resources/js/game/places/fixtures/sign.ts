import { Shape } from 'three';
import { star } from '../outlines.ts';
import { MILK, RED } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { type EdgeFixture, oneCircle } from './fixture.ts';

const { cos, floor, PI, sin } = Math;

const ARROW_COLORS = [RED, '#3f9c95', '#ffb63d', '#4d7fc0'];

/** Each arrow's height, the way it points, and the picture on it. */
const ARROWS: { y: number; turn: number; picture(kit: ShapeKit): void }[] = [
    {
        y: 2.25,
        turn: 0.3,
        // a big wheel
        picture(kit) {
            kit.spin([[0.05, 0], [0.075, 0.012], [0.05, 0.024]], { color: MILK, sides: 12 });
            for (let k = 0; k < 6; k++) {
                kit.tube([[0, 0.012, 0], [sin(k * PI / 3) * 0.07, 0.012, cos(k * PI / 3) * 0.07]], 0.007, { color: MILK, steps: 1, sides: 4 });
            }
        },
    },
    {
        y: 1.96,
        turn: PI - 0.35,
        picture(kit) {
            kit.at([0, 0.012, 0], () => kit.cut(star(5, 0.085, 0.04), 0.02, { color: MILK, bevel: 0.005 }), { tip: -PI / 2 });
        },
    },
    {
        y: 1.67,
        turn: -0.2,
        // a person
        picture(kit) {
            kit.spin([[0, 0], [0.03, 0], [0.05, 0.02], [0, 0.02]], { color: MILK, sides: 10 });
            kit.at([0, 0.012, -0.05], () => kit.ball(0.045, { color: MILK, rings: 5, sides: 8 }));
        },
    },
];

function arrowOutline(): Shape {
    const arrow = new Shape();
    arrow.moveTo(-0.1, -0.12);
    arrow.lineTo(0.56, -0.12);
    arrow.lineTo(0.72, 0);
    arrow.lineTo(0.56, 0.12);
    arrow.lineTo(-0.1, 0.12);
    return arrow;
}

export const sign: EdgeFixture = {
    name: 'Signpost',
    out: 5.5,
    room: 0.75,
    solid: oneCircle(5.5, 0.28),
    build(kit, random) {
        kit.spin([
            [0, 0], [0.2, 0], [0.21, 0.08], [0.1, 0.14], [0.065, 0.2], [0.055, 2.5], [0.09, 2.52], [0.1, 2.58], [0.05, 2.66], [0, 2.7],
        ], { color: '#8a5d3f', tile: 'bark', sides: 10 });
        const outline = arrowOutline();
        ARROWS.forEach(({ y, turn, picture }, i) => {
            kit.at([0, y, 0], () => kit.at([0, 0, 0.055], () => {
                kit.cut(outline, 0.05, { color: ARROW_COLORS[(i + floor(random() * 4)) % 4], bevel: 0.014 });
                kit.at([0.2, 0, 0.035], () => picture(kit), { tip: PI / 2 });
            }), { turn });
        });
    },
};
