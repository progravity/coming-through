// Glass, a menu board and the park map: pictures that are stretched over whatever wears them.
import { fillEllipse } from '../../shared/canvas.ts';
import { TAU } from '../../shared/math.ts';
import { BRIGHT } from '../palette.ts';
import { disc, fadeDown, fillAll, keepColors, type Paint, polygon, TILE } from './painting.ts';

const { PI, sin } = Math;

/** Three slanting streaks of light across a window. */
export function streaks(c: CanvasRenderingContext2D): void {
    c.globalAlpha = 0.2;
    for (const [x, width] of [[90, 90], [215, 34], [390, 60]]) {
        polygon(c, [[x, 0], [x + width, 0], [x + width - 190, TILE], [x - 190, TILE]], '#fff');
    }
    c.globalAlpha = 1;
}

export const glass: Paint = (c, mask) => {
    keepColors(mask);
    fadeDown(c, [[0, '#a8dcec'], [0.55, '#6fb4d2'], [1, '#4d87b4']]);
    streaks(c);
};

/** A chalkboard with a dish at the top and five squiggles for its prices. */
export const menu: Paint = (c, mask) => {
    keepColors(mask);
    fillAll(c, '#35494a');
    c.strokeStyle = '#f6efe0';
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.strokeRect(26, 26, 460, 460);
    for (let i = 0; i < 5; i++) {
        const y = 210 + i * 54;
        disc(c, 82, y, 15, BRIGHT[i]);
        c.beginPath();
        for (let x = 120; x < 120 + 190 - i % 2 * 50; x += 14) { c.lineTo(x, y + sin(x * 0.9) * 5); }
        c.stroke();
        disc(c, 420, y, 7, '#ffd04a');
        disc(c, 444, y, 7, '#ffd04a');
    }
    c.strokeStyle = '#ffd04a';
    c.lineWidth = 12;
    c.beginPath();
    c.arc(256, 116, 46, PI, TAU);
    c.moveTo(196, 120);
    c.lineTo(316, 120);
    c.stroke();
};

/** Paths through a park, with a lake and colored pins. */
export const map: Paint = (c, mask) => {
    keepColors(mask);
    fillAll(c, '#bfe0a0');
    c.strokeStyle = '#f3e3c0';
    c.lineWidth = 34;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(60, 512);
    c.bezierCurveTo(60, 300, 240, 380, 250, 230);
    c.bezierCurveTo(260, 90, 420, 200, 460, 0);
    c.moveTo(250, 240);
    c.bezierCurveTo(330, 330, 420, 300, 512, 340);
    c.stroke();
    c.fillStyle = '#7cc4e0';
    fillEllipse(c, 130, 150, 80, 54, 0.3);
    for (const [x, y, color] of [[380, 420, 0], [150, 330, 1], [330, 120, 2], [430, 230, 4], [230, 440, 5], [60, 60, 6]]) {
        c.fillStyle = BRIGHT[color];
        c.beginPath();
        c.moveTo(x, y + 34);
        c.arc(x, y, 24, 0.8, PI - 0.8, true);
        c.fill();
        disc(c, x, y - 2, 10, '#fff');
    }
};
