import { Shape } from 'three';
import { lerp, TAU } from '../../shared/math.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { awning } from '../awning.ts';
import { drinkCup } from '../drink-cup.ts';
import { CREAM } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { SHOP, type Shop } from './building.ts';
import { band, door, onPlinth, wallWindow, walls } from './parts.ts';

const { cos, PI, sin } = Math;

const WALL = '#a9dccb';
const TEAL = '#3f8f84';
const ORANGE = '#ff8a5a';
const { depth, height } = SHOP;

/** The rounded roof: half its width, and how high it rises. */
const ROOF = { half: 3.62, rise: 1.7 };

export const drinks: Shop = {
    name: 'Drinks shop',
    kind: 'shop',
    door: 2.35,
    // room for the stools
    clearance: 0.72,
    build(kit) {
        walls(kit, SHOP, { color: WALL, tile: 'planks', onEnd: true });
        band(kit, SHOP, { y: 0, height: 0.3, out: 0.06, color: TEAL });
        barrelRoof(kit);
        kit.at([0, 3.42, 0.02], () => citrusSlice(kit));
        door(kit, { x: 2.35, width: 1.1, height: 2.2, color: ORANGE, trim: CREAM });
        // a serving hatch with stools instead of a second window
        wallWindow(kit, { x: -1.05, y: 1.06, width: 4.1, height: 1.24, tile: 'show-drinks', color: CREAM, panes: 1 });
        kit.at([-1.05, 0.94, 0.32], () => kit.box(4.4, 0.09, 0.62, { color: '#d9a066', tile: 'planks', round: 0.03 }));
        for (let i = 0; i < 4; i++) {
            kit.at([-2.55 + i, 0, 0.82], () => {
                kit.spin([[0, 0], [0.17, 0], [0.17, 0.03], [0.035, 0.06], [0.03, 0.62], [0.17, 0.64], [0.19, 0.69], [0.17, 0.74], [0, 0.75]], { color: i % 2 ? '#ffb63d' : ORANGE, sides: 12 });
            });
        }
        kit.at([-1.05, 0, 0], () => awning(kit, { width: 4.5, y: 2.98, z: 0.06, out: 1.1, fall: 0.42, colors: [TEAL, CREAM] }));
        onPlinth(kit, { y: height + 1.62, z: -0.9, scale: 1.1 }, () => drinkCup(kit, 1.15, 0.43, '#ff8a4a'));
    },
};

function barrelRoof(kit: ShapeKit): void {
    const { half, rise } = ROOF;
    kit.sheet((u, v) => {
        const angle = lerp(PI, 0, u);
        return [cos(angle) * half, height + sin(angle) * rise, lerp(0.45, -depth - 0.3, v)];
    }, 20, 4, { color: ORANGE, tile: 'stripe', onTile: (u, v) => [v * 6.7, u * 5] });
    // the walls carry on up to fill both ends
    for (const z of [-0.06, -depth + 0.06]) {
        kit.at([0, height - 0.02, z], () => {
            const end = new Shape();
            end.moveTo(-3.46, 0);
            end.lineTo(3.46, 0);
            end.absellipse(0, 0, 3.46, 1.6, 0, PI, false);
            kit.cut(end, 0.1, { color: WALL, tile: 'planks', bevel: 0.01, curveSteps: 20 });
        });
    }
    const edge = Array.from({ length: 15 }, (_, i): Vec3 => {
        const angle = PI * i / 14;
        return [cos(angle) * half, height + sin(angle) * rise, 0.45];
    });
    kit.tube(edge, 0.1, { color: CREAM, steps: 28, sides: 8 });
}

/** A round slice of orange on the front, under the roof. */
function citrusSlice(kit: ShapeKit): void {
    kit.at([0, 0.45, 0], () => {
        kit.spin([[0, 0], [0.62, 0], [0.62, 0.06], [0, 0.06]], { color: CREAM, sides: 24 });
        kit.spin([[0, 0.061], [0.5, 0.062]], { color: '#ffb63d', sides: 24 });
        for (let i = 0; i < 8; i++) {
            kit.at([0, 0.07, 0], () => {
                kit.at([0, 0, 0.29], () => kit.box(0.12, 0.02, 0.26, { color: '#ffe08a', round: 0.01 }));
            }, { turn: i / 8 * TAU });
        }
    }, { tip: PI / 2 });
}
