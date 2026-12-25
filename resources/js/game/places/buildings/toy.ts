import { awning } from '../awning.ts';
import { star } from '../outlines.ts';
import { BRIGHT, CREAM, MILK, RED } from '../palette.ts';
import { groundShade, type ShapeKit } from '../shape-kit.ts';
import { SHOP, type Shop, USUAL_CLEARANCE } from './building.ts';
import { band, door, onPlinth, wallWindow, walls } from './parts.ts';

const { sin } = Math;

const BLUE = '#4d7fc0';
const GREEN = '#5a9e5c';
const YELLOW = '#ffd04a';
const { width, depth, height } = SHOP;

export const toy: Shop = {
    name: 'Toy shop',
    kind: 'shop',
    door: -0.55,
    clearance: USUAL_CLEARANCE,
    build(kit) {
        walls(kit, SHOP, { color: '#ffcf5a', tile: 'stucco' });
        band(kit, SHOP, { y: 0, height: 0.32, out: 0.06, color: BLUE });
        // battlements like building blocks
        [0, 5, 2, 0, 4, 5, 0].forEach((color, i) => {
            kit.at([-3 + i, height, -0.3], () => kit.box(0.62, 0.5, 0.6, { color: BRIGHT[color], round: 0.06 }));
        });
        band(kit, SHOP, { y: height - 0.14, height: 0.2, out: 0.08, color: BLUE });
        kit.at([0, height + 0.05, -depth / 2 - 0.2], () => kit.box(width - 0.4, 0.1, depth - 0.6, { color: '#c9a868' }));
        kit.at([-2.44, 0, 0.02], () => tower(kit));
        door(kit, { x: -0.55, width: 1.1, height: 2.2, color: GREEN, trim: CREAM, arched: true });
        wallWindow(kit, { x: 1.75, y: 0.74, width: 2.9, height: 1.5, tile: 'show-toy', color: CREAM, panes: 1 });
        kit.at([1.0, 0, 0], () => awning(kit, { width: 4.8, y: 2.95, z: 0.06, out: 1.0, fall: 0.42, colors: [RED, YELLOW, BLUE, GREEN] }));
        kit.at([3.25, 0, 0.5], () => blocks(kit));
        onPlinth(kit, { y: height + 0.4, z: -0.75, scale: 1.12, color: RED }, () => teddy(kit));
    },
};

/** A round tower with a pointed roof and a flag. */
function tower(kit: ShapeKit): void {
    kit.at([0, 0, -0.55], () => {
        kit.spin([[0, 0], [1.02, 0], [1.02, 0.3], [0.96, 0.32], [0.96, 4.0], [1.12, 4.1], [1.12, 4.28], [0, 4.3]], { color: '#e8604a', tile: 'brick', sides: 24, shade: groundShade(1, 0.87) });
        kit.at([0, 4.28, 0], () => {
            kit.spin([[1.32, 0], [0.95, 0.5], [0.5, 1.15], [0.08, 1.85], [0, 1.9]], { color: BLUE, tile: 'shingle', sides: 24, crease: -1 });
            kit.spin([[1.3, -0.03], [1.36, 0], [1.3, 0.05]], { color: CREAM, sides: 24 });
            kit.tube([[0, 1.85, 0], [0, 2.5, 0]], 0.03, { color: CREAM, steps: 1, sides: 6 });
            kit.sheet((u, v) => [u * 0.7, 2.46 - v * 0.36 * (1 - u * 0.75) - u * 0.06, 0.09 * sin(u * 5)], 7, 2, { color: YELLOW });
        });
        for (const y of [1.2, 2.85]) {
            kit.at([0, y, 0.97], () => wallWindow(kit, { x: 0, y: 0, width: 0.7, height: 0.95, tile: 'glass', color: CREAM, arched: true }));
        }
    });
}

/** Three big toy blocks, stacked a little crooked. */
function blocks(kit: ShapeKit): void {
    const stack = [
        { x: 0, y: 0, z: 0, color: RED, turn: 0.2 },
        { x: -0.02, y: 0.42, z: 0, color: BLUE, turn: -0.15 },
        { x: 0.02, y: 0.84, z: 0.02, color: GREEN, turn: 0.3 },
    ];
    for (const { x, y, z, color, turn } of stack) {
        kit.at([x, y, z], () => {
            kit.box(0.42, 0.42, 0.42, { color, round: 0.05 });
            kit.at([0, 0.21, 0.212], () => kit.cut(star(5, 0.13, 0.06), 0.02, { color: MILK, bevel: 0 }));
        }, { turn });
    }
}

function teddy(kit: ShapeKit): void {
    const fur = '#c48a55';
    const pale = '#ffe2bd';
    const dark = '#2a2030';
    kit.at([0, 0.42, 0], () => {
        kit.puff([0.44, 0.44, 0.38], { color: fur, lump: 0.01, around: 18, up: 12 });
        kit.at([0, -0.02, 0.2], () => kit.puff([0.28, 0.3, 0.22], { color: pale, lump: 0, around: 14, up: 10 }));
        for (const side of [-1, 1]) {
            // legs, with pale soles, then arms
            kit.at([side * 0.3, -0.28, 0.28], () => {
                kit.puff([0.17, 0.19, 0.26], { color: fur, lump: 0, around: 12, up: 9 });
                kit.at([0, 0.02, 0.2], () => kit.puff([0.1, 0.11, 0.08], { color: pale, lump: 0, around: 10, up: 8 }));
            });
            kit.at([side * 0.46, 0.08, 0.06], () => kit.puff([0.14, 0.28, 0.15], { color: fur, lump: 0, around: 12, up: 9 }), { tip: -0.3, roll: side * 0.5 });
        }
        kit.at([0, 0.66, 0.03], () => {
            kit.puff([0.41, 0.37, 0.36], { color: fur, lump: 0.01, around: 18, up: 12 });
            for (const side of [-1, 1]) {
                kit.at([side * 0.3, 0.28, 0], () => {
                    kit.puff([0.15, 0.15, 0.09], { color: fur, lump: 0, around: 12, up: 9 });
                    kit.at([0, 0, 0.05], () => kit.puff([0.09, 0.09, 0.06], { color: pale, lump: 0, around: 10, up: 8 }));
                });
                kit.at([side * 0.14, 0.06, 0.335], () => kit.ball(0.042, { color: dark, rings: 6, sides: 9 }));
            }
            // muzzle and nose
            kit.at([0, -0.09, 0.29], () => {
                kit.puff([0.17, 0.13, 0.13], { color: pale, lump: 0, around: 12, up: 9 });
                kit.at([0, 0.06, 0.115], () => kit.puff([0.06, 0.045, 0.04], { color: dark, lump: 0, around: 9, up: 7 }));
            });
        });
        // bow tie
        kit.at([0, 0.36, 0.32], () => {
            for (const side of [-1, 1]) {
                kit.at([side * 0.12, 0, 0], () => kit.puff([0.13, 0.1, 0.06], { color: RED, lump: 0, around: 10, up: 7 }));
            }
            kit.ball(0.055, { color: '#c43a2a', rings: 5, sides: 8 });
        });
    });
}
