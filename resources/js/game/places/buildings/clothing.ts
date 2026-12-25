import { Shape } from 'three';
import { awning } from '../awning.ts';
import { star } from '../outlines.ts';
import { BRASS, CREAM, MILK } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { SHOP, type Shop, USUAL_CLEARANCE } from './building.ts';
import { band, door, onPlinth, shrubTub, wallWindow, walls } from './parts.ts';

const NAVY = '#33526e';
const { width, depth, height } = SHOP;

export const clothing: Shop = {
    name: 'Clothes shop',
    kind: 'shop',
    door: 0,
    clearance: USUAL_CLEARANCE,
    build(kit) {
        walls(kit, SHOP, { color: '#f1e3d3', tile: 'stone' });
        band(kit, SHOP, { y: 0, height: 0.34, out: 0.06, color: NAVY });
        // flat columns with brass tops
        for (const x of [-3.28, -0.98, 0.98, 3.28]) {
            kit.at([x, 0.34, 0.03], () => {
                kit.box(0.34, height - 0.5, 0.2, { color: CREAM, round: 0.03 });
                kit.at([0, height - 0.58, 0], () => kit.box(0.46, 0.16, 0.3, { color: BRASS, round: 0.03 }));
            });
        }
        kit.at([0, height - 0.1, 0.02], () => cornice(kit));
        kit.at([0, height + 0.56, 0], () => rooftop(kit));
        door(kit, { x: 0, width: 1.2, height: 2.3, color: NAVY, trim: CREAM });
        for (const side of [-1, 1]) {
            wallWindow(kit, { x: side * 2.12, y: 0.62, width: 1.86, height: 1.72, tile: 'show-clothing', color: NAVY, panes: 1 });
            kit.at([side * 2.12, 0, 0], () => awning(kit, { width: 2.1, y: 2.92, z: 0.06, out: 0.85, fall: 0.4, colors: [NAVY, NAVY, CREAM, CREAM] }));
            shrubTub(kit, { x: side * 0.98, z: 0.6, color: NAVY, tall: 1.15, seed: side + 3 });
        }
        onPlinth(kit, { y: height + 0.6, z: -0.6 }, () => tShirt(kit));
    },
};

/** A deep band with a row of small blocks under its edge. */
function cornice(kit: ShapeKit): void {
    band(kit, SHOP, { y: 0, height: 0.5, out: 0.08, color: NAVY });
    kit.at([0, 0.5, 0], () => band(kit, SHOP, { y: 0, height: 0.16, out: 0.2, color: CREAM }));
    for (let i = 0; i < 22; i++) {
        kit.at([-3.36 + i * 0.32, 0.38, 0.16], () => kit.box(0.14, 0.12, 0.12, { color: CREAM, round: 0.015 }));
    }
}

/** A low wall along the front, with a brass ball at each corner. */
function rooftop(kit: ShapeKit): void {
    for (const x of [-3.3, 3.3]) {
        kit.at([x, 0, -0.2], () => {
            kit.box(0.46, 0.5, 0.46, { color: CREAM, round: 0.04 });
            kit.at([0, 0.72, 0], () => kit.ball(0.24, { color: BRASS, rings: 8, sides: 12 }));
        });
    }
    for (const side of [-1, 1]) {
        kit.at([side * 2.1, 0, -0.2], () => kit.box(2, 0.3, 0.2, { color: CREAM, round: 0.04 }));
    }
    kit.at([0, 0, -depth / 2 - 0.3], () => kit.box(width - 0.6, 0.08, depth - 0.8, { color: '#b9aab8' }));
}

function tShirt(kit: ShapeKit): void {
    const shirt = new Shape();
    shirt.moveTo(-0.4, 0);
    shirt.lineTo(0.4, 0);
    shirt.lineTo(0.38, 0.72);
    shirt.lineTo(0.52, 0.6);
    shirt.lineTo(0.74, 0.82);
    shirt.lineTo(0.42, 1.2);
    shirt.quadraticCurveTo(0.3, 1.28, 0.18, 1.28);
    // the neck
    shirt.quadraticCurveTo(0, 1.1, -0.18, 1.28);
    shirt.quadraticCurveTo(-0.3, 1.28, -0.42, 1.2);
    shirt.lineTo(-0.74, 0.82);
    shirt.lineTo(-0.52, 0.6);
    shirt.lineTo(-0.38, 0.72);
    shirt.lineTo(-0.4, 0);
    kit.at([0, 0.05, 0], () => {
        kit.cut(shirt, 0.3, { color: '#4d7fc0', bevel: 0.07, bevelSteps: 3 });
        kit.at([0, 0.6, 0.16], () => kit.cut(star(5, 0.24, 0.11), 0.05, { color: '#ffd04a', bevel: 0.015 }));
        kit.tube([[-0.2, 1.27, 0.1], [0, 1.13, 0.14], [0.2, 1.27, 0.1]], 0.035, { color: MILK, steps: 10, sides: 6 });
        kit.tube([[-0.38, 0.06, 0.1], [0, 0.05, 0.16], [0.38, 0.06, 0.1]], 0.03, { color: MILK, steps: 8, sides: 6 });
    });
}
