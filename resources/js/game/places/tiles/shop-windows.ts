// Shop windows: a warm room, shelves, and things to buy. Behind glass, so streaks of light go over the top.
import { fillEllipse } from '../../shared/canvas.ts';
import { blend } from '../../shared/colors.ts';
import { TAU } from '../../shared/math.ts';
import { BRIGHT, CREAM, MILK, RED } from '../palette.ts';
import { disc, fadeDown, keepColors, type Paint, polygon, roundedBox, TILE } from './painting.ts';
import { streaks } from './pictures.ts';

const { cos, floor, PI, sin } = Math;

type Canvas = CanvasRenderingContext2D;

const WOOD = '#8a5a3c';
const EYES = '#222';

function room(c: Canvas, wall: string, floorColor: string): void {
    // lamplight warms it toward the floor
    fadeDown(c, [[0, wall], [1, blend(wall, '#fff1c9', 0.45)]]);
    c.fillStyle = floorColor;
    c.fillRect(0, 440, TILE, 72);
}

function shelf(c: Canvas, y: number, color = WOOD): void {
    c.fillStyle = color;
    c.fillRect(0, y, TILE, 16);
    // its shadow on the wall
    c.fillStyle = '#0002';
    c.fillRect(0, y + 16, TILE, 10);
}

/** Jars of sweets over a row of swirly lollipops. */
function candy(c: Canvas): void {
    room(c, '#b8628c', '#8a4a6c');
    shelf(c, 190, '#fff');
    shelf(c, 350, '#fff');
    for (let i = 0; i < 6; i++) {
        const x = 22 + i * 82;
        roundedBox(c, x, 88, 62, 102, 12, '#e8f6fb');
        for (let k = 0; k < 16; k++) {
            disc(c, x + 10 + (k % 4) * 14, 178 - floor(k / 4) * 14, 8, BRIGHT[(i + (k % 3 ? 0 : 2)) % 7]);
        }
        roundedBox(c, x + 6, 74, 50, 18, 6, RED);
    }
    for (let i = 0; i < 5; i++) {
        const x = 58 + i * 100;
        c.fillStyle = '#fff';
        c.fillRect(x - 4, 270, 8, 80);
        disc(c, x, 256, 34, BRIGHT[(i * 2) % 7]);
        c.strokeStyle = '#fff';
        c.lineWidth = 7;
        c.beginPath();
        for (let t = 0; t < 14; t += 0.4) { c.lineTo(x + cos(t) * t * 2.1, 256 + sin(t) * t * 2.1); }
        c.stroke();
    }
}

/** Snow globes over a row of sun hats. */
function souvenir(c: Canvas): void {
    room(c, '#3d7f8f', '#6b4a3a');
    shelf(c, 210);
    shelf(c, 372);
    for (let i = 0; i < 5; i++) {
        const x = 52 + i * 102;
        disc(c, x, 160, 38, '#d8f1f8');
        c.fillStyle = '#fff';
        c.fillRect(x - 30, 176, 60, 14);
        polygon(c, [[x, 132], [x + 18, 176], [x - 18, 176]], '#4f9a55');
        roundedBox(c, x - 34, 190, 68, 20, 5, WOOD);
    }
    for (let i = 0; i < 4; i++) {
        const x = 62 + i * 128;
        c.fillStyle = BRIGHT[i + 1];
        fillEllipse(c, x, 356, 54, 14);
        c.beginPath();
        c.ellipse(x, 344, 32, 36, 0, PI, TAU);
        c.fill();
        c.fillStyle = '#fff';
        c.fillRect(x - 32, 334, 64, 10);
    }
}

/** Teddy bears over a row of building blocks. */
function toy(c: Canvas): void {
    room(c, '#4f6fb8', WOOD);
    shelf(c, 200, '#ffce4a');
    shelf(c, 366, '#ffce4a');
    for (let i = 0; i < 4; i++) {
        const x = 64 + i * 128;
        const fur = ['#b07a4a', '#e0c097', '#8a5d3f', '#d08a5a'][i];
        disc(c, x - 26, 112, 15, fur);
        disc(c, x + 26, 112, 15, fur);
        disc(c, x, 138, 36, fur);
        disc(c, x, 184, 34, fur);
        disc(c, x, 150, 15, '#fff0d8');
        disc(c, x - 12, 130, 4.5, EYES);
        disc(c, x + 12, 130, 4.5, EYES);
        disc(c, x, 144, 5, EYES);
    }
    for (let i = 0; i < 6; i++) {
        roundedBox(c, 18 + i * 82, 296, 70, 70, 8, BRIGHT[i]);
        roundedBox(c, 32 + i * 82, 310, 42, 42, 5, MILK);
        disc(c, 53 + i * 82, 331, 12, BRIGHT[(i + 3) % 7]);
    }
}

/** T-shirts on a rail over folded piles. */
function clothing(c: Canvas): void {
    const rail = '#6b5a72';
    room(c, '#e9dccb', '#b08a68');
    c.fillStyle = rail;
    c.fillRect(0, 74, TILE, 10);
    for (let i = 0; i < 5; i++) {
        const x = 52 + i * 102;
        c.strokeStyle = rail;
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(x, 80);
        c.lineTo(x, 104);
        c.stroke();
        polygon(c, [
            [x - 20, 104], [x + 20, 104], [x + 50, 134], [x + 36, 156], [x + 28, 148], [x + 30, 250],
            [x - 30, 250], [x - 28, 148], [x - 36, 156], [x - 50, 134],
        ], BRIGHT[(i * 2 + 1) % 7]);
        c.fillStyle = '#fff8';
        c.fillRect(x - 30, 180, 60, 16);
    }
    shelf(c, 384, '#b08a68');
    for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 3; k++) {
            roundedBox(c, 24 + i * 124, 356 - k * 26, 92, 25, 7, BRIGHT[(i + k * 2) % 7]);
        }
    }
}

/** Two shelves of bright drinks, each with a straw. */
function drinks(c: Canvas): void {
    room(c, '#5bb7a4', '#c9a36b');
    shelf(c, 196, '#fff');
    shelf(c, 366, '#fff');
    ['#ff8a4a', '#ffd04a', '#e8506a', '#8ecb5a', '#6fb4e0', '#b07ad0'].forEach((color, i) => {
        const x = 44 + i * 85;
        for (const [y, size] of [[196, 1], [366, 1.15]]) {
            polygon(c, [[x - 24 * size, y - 92 * size], [x + 24 * size, y - 92 * size], [x + 18 * size, y], [x - 18 * size, y]], '#eafaff');
            polygon(c, [[x - 22 * size, y - 74 * size], [x + 22 * size, y - 74 * size], [x + 17 * size, y - 3], [x - 17 * size, y - 3]], color);
            c.strokeStyle = RED;
            c.lineWidth = 6;
            c.beginPath();
            c.moveTo(x + 2, y - 60 * size);
            c.lineTo(x + 12 * size, y - 118 * size);
            c.stroke();
        }
    });
}

/** Three lamps, each lighting a table between two seats. */
function diner(c: Canvas): void {
    const dark = '#4a3a52';
    room(c, '#d8694c', dark);
    for (let i = 0; i < 3; i++) {
        const x = 90 + i * 170;
        c.fillStyle = dark;
        c.fillRect(x - 3, 0, 6, 90);
        polygon(c, [[x - 46, 128], [x + 46, 128], [x + 18, 84], [x - 18, 84]], '#ffe08a');
        c.globalAlpha = 0.28;
        polygon(c, [[x - 46, 128], [x + 46, 128], [x + 100, 440], [x - 100, 440]], '#fff1b0');
        c.globalAlpha = 1;
    }
    for (let i = 0; i < 3; i++) {
        const x = 90 + i * 170;
        roundedBox(c, x - 78, 300, 34, 140, 14, '#3f9c95');
        roundedBox(c, x + 44, 300, 34, 140, 14, '#3f9c95');
        roundedBox(c, x - 40, 350, 80, 14, 6, CREAM);
        c.fillStyle = '#6b5a72';
        c.fillRect(x - 5, 364, 10, 76);
        disc(c, x - 14, 342, 9, RED);
        roundedBox(c, x + 6, 326, 14, 24, 4, '#fff');
    }
}

const behindGlass = (show: (c: Canvas) => void): Paint => (c, mask) => {
    keepColors(mask);
    show(c);
    streaks(c);
};

export const candyWindow = behindGlass(candy);
export const souvenirWindow = behindGlass(souvenir);
export const toyWindow = behindGlass(toy);
export const clothingWindow = behindGlass(clothing);
export const drinksWindow = behindGlass(drinks);
export const dinerWindow = behindGlass(diner);
