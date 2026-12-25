// Helpers for painting on a canvas.
import { TAU } from './math.ts';

/** [left, top, width, height] in pixels. */
export type Rect = readonly [number, number, number, number];

/** [x, y] in pixels. */
export type Pixel = readonly [number, number];

/** An area of a canvas: x and y turn 0 to 1 across and down it into pixels. */
export interface Area {
    x(u: number): number;
    y(v: number): number;
    width: number;
    height: number;
}

/** Paints inside a rectangle, with round line ends, and lets nothing spill out of it. */
export function paintInside(c: CanvasRenderingContext2D, rect: Rect, paint: (area: Area) => void): void {
    const [left, top, width, height] = rect;
    c.save();
    c.beginPath();
    c.rect(left, top, width, height);
    c.clip();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    paint({ x: (u) => left + u * width, y: (v) => top + v * height, width, height });
    c.restore();
}

/** A stroke that swells in the middle and tapers at both ends. */
export function brush(c: CanvasRenderingContext2D, points: readonly [Pixel, Pixel, Pixel], width: number, color: string, alpha = 1): void {
    const [start, bend, end] = points;
    const acrossX = -(end[1] - start[1]);
    const acrossY = end[0] - start[0];
    const length = Math.hypot(acrossX, acrossY) || 1;
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(...start);
    c.quadraticCurveTo(bend[0] + acrossX / length * width, bend[1] + acrossY / length * width, ...end);
    c.quadraticCurveTo(bend[0] - acrossX / length * width, bend[1] - acrossY / length * width, ...start);
    c.fill();
    c.globalAlpha = 1;
}

/** A line of even width, or of stitches when given a dash. */
export function seam(c: CanvasRenderingContext2D, points: readonly Pixel[], color: string, width = 2, dash: number[] = []): void {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    tracePath(c, points);
    c.stroke();
    c.setLineDash([]);
}

/** Starts a path of straight lines through the points. */
export function tracePath(c: CanvasRenderingContext2D, points: readonly Pixel[], close = false): void {
    c.beginPath();
    points.forEach((point, i) => {
        if (i) {
            c.lineTo(...point);
        } else {
            c.moveTo(...point);
        }
    });
    if (close) {
        c.closePath();
    }
}

export function fillCircle(c: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    c.beginPath();
    c.arc(x, y, radius, 0, TAU);
    c.fill();
}

export function fillEllipse(c: CanvasRenderingContext2D, x: number, y: number, radiusX: number, radiusY: number, turn = 0): void {
    c.beginPath();
    c.ellipse(x, y, radiusX, radiusY, turn, 0, TAU);
    c.fill();
}
