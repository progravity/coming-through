import { BRASS, MILK } from '../palette.ts';
import type { ParkObject } from '../park-object.ts';
import { groundShade, type ShapeKit } from '../shape-kit.ts';

/** Posts are this far apart. */
const PANEL = 2;

/** Three loops of wrought iron fill each panel. */
const LOOPS = 3;

/** A railing along x, 2 or 4 meters long, with a post at both ends. */
export function buildRailing(kit: ShapeKit, length: 2 | 4): void {
    const panels = length / PANEL;
    for (let i = 0; i <= panels; i++) {
        kit.at([-length / 2 + i * PANEL, 0, 0], () => {
            kit.box(0.13, 0.95, 0.13, { color: '#e9dcc6', round: 0.03, shade: groundShade(0.3) });
            kit.at([0, 0.95, 0], () => {
                kit.box(0.18, 0.05, 0.18, { color: MILK, round: 0.015 });
                kit.at([0, 0.11, 0], () => kit.ball(0.075, { color: BRASS, sides: 9, rings: 6 }));
            });
        });
    }
    for (const [y, thickness] of [[0.86, 0.035], [0.16, 0.024]]) {
        kit.tube([[-length / 2, y, 0], [length / 2, y, 0]], thickness, { color: MILK, steps: 1, sides: 6 });
    }
    for (let i = 0; i < panels; i++) {
        const panel = -length / 2 + i * PANEL;
        for (let k = 0; k < LOOPS; k++) {
            const x = panel + 0.12 + k * 0.587;
            kit.tube([[x, 0.16, 0], [x + 0.02, 0.55, 0], [x + 0.29, 0.8, 0], [x + 0.565, 0.55, 0], [x + 0.585, 0.16, 0]], 0.017, { color: MILK, steps: 10, sides: 4 });
            kit.at([x + 0.29, 0.42, 0], () => kit.ball(0.05, { color: BRASS, rings: 4, sides: 6 }));
        }
    }
}

export const railing: ParkObject = {
    name: 'Railing',
    build: (kit) => buildRailing(kit, 4),
};
