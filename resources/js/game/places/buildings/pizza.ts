import { Shape } from 'three';
import { lerp } from '../../shared/math.ts';
import { awning } from '../awning.ts';
import { CREAM } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { RESTAURANT, type Restaurant } from './building.ts';
import { band, door, gableRoof, shrubTub, wallWindow, walls } from './parts.ts';

const { PI, sin } = Math;

const BRICK = '#d87a58';
const STONE = '#e6d6c4';
const GREEN = '#4a8a55';
const { height } = RESTAURANT;

export const pizza: Restaurant = {
    name: 'Pizzeria',
    kind: 'restaurant',
    door: 0,
    tables: GREEN,
    build(kit) {
        walls(kit, RESTAURANT, { color: BRICK, tile: 'brick' });
        band(kit, RESTAURANT, { y: 0, height: 0.4, out: 0.06, color: STONE, tile: 'stone' });
        gableRoof(kit, { ...RESTAURANT, y: height, rise: 1.7, over: 0.55, color: '#c4583c', wall: BRICK, wallTile: 'brick' });
        // the chimney of the pizza oven
        kit.at([2.9, height + 0.2, -2.4], () => {
            kit.box(0.9, 2.1, 0.9, { color: '#c96a4a', tile: 'brick' });
            kit.at([0, 2.1, 0], () => kit.box(1.1, 0.16, 1.1, { color: STONE, tile: 'stone' }));
        });
        for (const side of [-1, 1]) {
            wallWindow(kit, { x: side * 2.65, y: 0.85, width: 2.2, height: 2.0, tile: 'show-diner', color: CREAM, arched: true, panes: 3 });
            for (const shutter of [-1, 1]) {
                kit.at([side * 2.65 + shutter * 1.42, 0.85, 0.05], () => kit.box(0.42, 1.6, 0.06, { color: GREEN, tile: 'siding', round: 0.02 }));
            }
        }
        door(kit, { x: 0, width: 1.4, height: 2.6, color: GREEN, trim: CREAM, arched: true, tile: 'planks' });
        awning(kit, { width: 7.6, y: 3.55, z: 0.06, out: 1.35, fall: 0.5, colors: [GREEN, CREAM, '#d8432f', CREAM] });
        shrubTub(kit, { x: -1.15, z: 0.5, color: STONE, tall: 1.2, seed: 2 });
        shrubTub(kit, { x: 1.15, z: 0.5, color: STONE, tall: 1.2, seed: 5 });
        kit.at([0, height + 1.35, 0.05], () => {
            kit.at([0, 0.2, -0.35], () => kit.box(1.5, 0.5, 0.9, { color: CREAM, round: 0.04 }));
            kit.at([0, 0.62, -0.3], () => slice(kit), { scale: 1.3 });
        });
    },
};

/** A slice of pizza, standing on its point. */
function slice(kit: ShapeKit): void {
    const cheese = '#ffc94a';
    kit.at([0, 0.08, 0], () => {
        const outline = new Shape();
        outline.moveTo(0, 0);
        outline.lineTo(0.68, 1.22);
        outline.quadraticCurveTo(0, 1.52, -0.68, 1.22);
        outline.lineTo(0, 0);
        kit.cut(outline, 0.16, { color: cheese, bevel: 0.035 });
        kit.tube([[-0.7, 1.2, 0], [-0.36, 1.36, 0], [0, 1.41, 0], [0.36, 1.36, 0], [0.7, 1.2, 0]], 0.125, { color: '#d9964a', steps: 16, sides: 9 });
        // pepperoni
        for (const [x, y] of [[-0.24, 0.95], [0.22, 1.04], [0.04, 0.62], [0.3, 0.8], [-0.1, 1.18]]) {
            kit.at([x, y, 0.08], () => kit.spin([[0.12, 0], [0.12, 0.03], [0.1, 0.045], [0, 0.045]], { color: '#d2442f', sides: 14 }), { tip: PI / 2 });
        }
        // basil
        for (const [x, y, roll] of [[-0.02, 0.9, 0.5], [0.12, 0.42, -0.6], [-0.34, 1.12, 1]]) {
            kit.at([x, y, 0.1], () => kit.puff([0.1, 0.045, 0.02], { color: '#5a9e4a', around: 8, up: 5, lump: 0 }), { roll });
        }
        // a drip of cheese near the point
        kit.sheet((u, v) => [lerp(-0.1, 0.06, u) * (1 - v * 0.6) - 0.1, 0.26 - v * 0.2, 0.09 + 0.02 * sin(u * PI)], 4, 4, { color: cheese });
    });
}
