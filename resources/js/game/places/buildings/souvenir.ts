import { rng } from '../../shared/seeded-random.ts';
import { awning } from '../awning.ts';
import { CREAM, MILK, PAVING, RED, WHITE } from '../palette.ts';
import type { Point2, ShapeKit } from '../shape-kit.ts';
import { SHOP, type Shop, USUAL_CLEARANCE } from './building.ts';
import { band, door, gableRoof, shrubTub, wallLamp, wallWindow, walls } from './parts.ts';

const { cos, PI, sin } = Math;

const WALL = '#5fb0a8';
const CORAL = '#d8694c';
const { width, height } = SHOP;

export const souvenir: Shop = {
    name: 'Souvenir shop',
    kind: 'shop',
    door: -1.9,
    clearance: USUAL_CLEARANCE,
    build(kit) {
        walls(kit, SHOP, { color: WALL, tile: 'siding' });
        band(kit, SHOP, { y: 0, height: 0.3, out: 0.05, color: PAVING, tile: 'stone' });
        gableRoof(kit, { ...SHOP, y: height, rise: 1.9, over: 0.5, color: CORAL, wall: WALL, wallTile: 'siding' });
        for (const side of [-1, 1]) {
            kit.at([side * (width / 2 - 0.08), 0.3, -0.05], () => kit.box(0.22, height - 0.3, 0.22, { color: CREAM, round: 0.03 }));
        }
        // a small window under the roof
        kit.at([0, 3.78, 0.03], () => wallWindow(kit, { x: 0, y: 0, width: 0.9, height: 0.82, tile: 'glass', color: CREAM, arched: true }));
        door(kit, { x: -1.9, width: 1.1, height: 2.2, color: '#ffb63d', trim: CREAM });
        wallWindow(kit, { x: 1.05, y: 0.72, width: 3.3, height: 1.5, tile: 'show-souvenir', color: CREAM, panes: 3, box: CORAL });
        awning(kit, { width: 6.3, y: 2.95, z: 0.06, out: 1.1, fall: 0.42, colors: ['#ffb63d', CREAM] });
        wallLamp(kit, -3.05, 2.05);
        shrubTub(kit, { x: -3.0, z: 0.55, color: CORAL });
        kit.at([0, height + 1.95, -1.5], () => {
            kit.box(1.6, 0.3, 1.2, { color: CREAM, round: 0.04 });
            kit.at([0, 0.3, 0], () => snowGlobe(kit), { scale: 1.2 });
        });
    },
};

function snowGlobe(kit: ShapeKit): void {
    kit.spin([[0, 0], [0.52, 0], [0.55, 0.06], [0.5, 0.22], [0.42, 0.26], [0, 0.26]], { color: '#8a5a3c', sides: 20 });
    kit.at([0, 0.72, 0], () => {
        kit.spin([[0.4, -0.46], [0.55, -0.2], [0.6, 0], [0.55, 0.25], [0.4, 0.45], [0.2, 0.57], [0, 0.6]], { color: '#bfe8f6', sides: 20, crease: -1 });
    });
    kit.at([0, 0.3, 0.1], () => {
        const tree: Point2[] = [[0, 0], [0.2, 0], [0.1, 0.2], [0.15, 0.2], [0.07, 0.4], [0.09, 0.4], [0, 0.62]];
        kit.at([-0.12, 0, 0.34], () => kit.spin(tree, { color: '#4f9a55', sides: 9 }));
        kit.at([0.2, 0, 0.3], () => {
            kit.box(0.2, 0.18, 0.2, { color: MILK, round: 0.02 });
            kit.at([0, 0.18, 0], () => kit.spin([[0.17, 0], [0, 0.16]], { color: RED, sides: 4, from: PI / 4 }));
        });
    });
    // snowflakes on the glass
    const random = rng(9);
    for (let i = 0; i < 14; i++) {
        const around = (random() - 0.5) * 2.4;
        const up = random() * 1.6 - 0.3;
        kit.at([sin(around) * cos(up) * 0.6, 0.74 + sin(up) * 0.55, cos(around) * cos(up) * 0.6], () => kit.ball(0.028, { color: WHITE, rings: 4, sides: 6 }));
    }
}
