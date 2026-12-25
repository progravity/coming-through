// Flat outlines that several objects are cut from.
import { Shape } from 'three';
import type { Point2 } from './shape-kit.ts';

const { cos, PI, sin } = Math;

/** A star with `points` points, `outer` and `inner` meters from its middle. */
export const star = (points: number, outer: number, inner: number, turn = 0): Point2[] => Array.from({ length: points * 2 }, (_, i) => {
    const radius = i % 2 ? inner : outer;
    const angle = i / points * PI + PI / 2 + turn;
    return [cos(angle) * radius, sin(angle) * radius];
});

/** How far an outline curves in at the top, for a round arch and for a corner that only looks square. */
const ROUND = 0.5;
const SQUARE = 0.001;

/** A doorway standing on y = 0, with a round or a square top. */
export function doorway(width: number, height: number, arched = false): Shape {
    const half = width / 2;
    const curve = half * (arched ? ROUND : SQUARE) * 2;
    const shape = new Shape();
    shape.moveTo(-half, 0);
    shape.lineTo(half, 0);
    shape.lineTo(half, height - curve);
    shape.bezierCurveTo(half, height - curve * 0.45, half * 0.55, height, 0, height);
    shape.bezierCurveTo(-half * 0.55, height, -half, height - curve * 0.45, -half, height - curve);
    shape.lineTo(-half, 0);
    return shape;
}
