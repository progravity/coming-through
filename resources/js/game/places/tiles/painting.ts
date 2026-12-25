// Helpers for painting tiles. Every tile is painted as if it were 512 pixels across, whatever size it ends up.
import { fillCircle } from '../../shared/canvas.ts';
import type { Random } from '../../shared/seeded-random.ts';

const { cos, sin } = Math;

export const TILE = 512;

/** Shade inside tiles: cool, never gray. */
export const SHADE = '#8b7fa8';

/**
 * Paints a tile. The color canvas starts white, and white takes the object's own color. The mask starts white too: where it's
 * painted black, the tile keeps the colors it was painted in.
 */
export type Paint = (color: CanvasRenderingContext2D, mask: CanvasRenderingContext2D, random: Random) => void;

/** Paints something again on the far side of any edge it crosses, so the tile repeats without a seam. */
export function acrossEdges(x: number, y: number, reach: number, paint: (x: number, y: number) => void): void {
    for (const moveX of [0, TILE, -TILE]) {
        for (const moveY of [0, TILE, -TILE]) {
            const [left, top] = [x + moveX, y + moveY];
            if (left < -reach || left > TILE + reach || top < -reach || top > TILE + reach) { continue; }
            paint(left, top);
        }
    }
}

interface Strokes {
    count: number;
    color: string;
    width: number;
    length: number;
    /** The way they run, in radians from level. */
    angle: number;
    alpha: number;
}

/** Loose brush strokes all over the tile. */
export function strokes(c: CanvasRenderingContext2D, random: Random, { count, color, width, length, angle, alpha }: Strokes): void {
    c.strokeStyle = color;
    c.lineCap = 'round';
    for (let i = 0; i < count; i++) {
        const startX = random() * TILE;
        const startY = random() * TILE;
        const direction = angle + (random() - 0.5) * 0.3;
        const reach = length * (0.5 + random());
        c.globalAlpha = alpha * (0.4 + random() * 0.6);
        c.lineWidth = width * (0.5 + random());
        acrossEdges(startX, startY, 80, (x, y) => {
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + cos(direction) * reach, y + sin(direction) * reach);
            c.stroke();
        });
    }
    c.globalAlpha = 1;
}

export function fillAll(c: CanvasRenderingContext2D, color: string): void {
    c.fillStyle = color;
    c.fillRect(0, 0, TILE, TILE);
}

/** Keeps every painted color as it is, whatever color the object has. */
export const keepColors = (mask: CanvasRenderingContext2D): void => fillAll(mask, '#000');

export function disc(c: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
    c.fillStyle = color;
    fillCircle(c, x, y, radius);
}

export function roundedBox(c: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, corner: number | number[], color: string): void {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, width, height, corner);
    c.fill();
}

/** A filled shape with straight sides. */
export function polygon(c: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], color: string): void {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => {
        if (i) {
            c.lineTo(x, y);
        } else {
            c.moveTo(x, y);
        }
    });
    c.fill();
}

/** Fills the tile with a color that changes from top to bottom. Stops go from 0 to 1. */
export function fadeDown(c: CanvasRenderingContext2D, stops: readonly (readonly [number, string])[], top = 0, height = TILE): void {
    const fade = c.createLinearGradient(0, top, 0, top + height);
    for (const [at, color] of stops) { fade.addColorStop(at, color); }
    c.fillStyle = fade;
    c.fillRect(0, top, TILE, height);
}
