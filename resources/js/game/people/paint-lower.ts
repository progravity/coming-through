// Painting trousers, shorts and skirts. Places are [across, height], with heights in meters on the common figure: once
// round the body on the hips, with 0.5 at the front, and once round each leg.
import { brush, fillCircle, fillEllipse, paintInside, seam, tracePath, type Area, type Pixel } from '../shared/canvas.ts';
import { light, tint } from '../shared/colors.ts';
import type { Random } from '../shared/seeded-random.ts';
import { AREAS } from './atlas.ts';
import { HIPS_REACH, HIPS_TOP, LEG_REACH, LEG_TOP } from './garment-areas.ts';
import { paintFabric } from './paint-cloth.ts';
import type { Cloth } from './recipe.ts';
import type { BottomName, Skirt, Trousers } from './wardrobe.ts';

const BOTH_SIDES = [1, -1] as const;
const DENIM_THREAD = '#d99a4a';
const STITCHES = [6, 4];

interface TrousersPainter {
    c: CanvasRenderingContext2D;
    area: Area;
    /** The pixel for a place on the trousers. */
    at(across: number, height: number): Pixel;
    garment: Trousers;
    cloth: Cloth;
    denim: boolean;
    shade: string;
    deepShade: string;
    thread: string;
}

export function paintSkirt(c: CanvasRenderingContext2D, { pleats = 7 }: Skirt, cloth: Cloth, random: Random): void {
    paintFabric(c, 'hips', { ...cloth, pat: '' }, random);
    paintFabric(c, 'leg', cloth, random);
    paintInside(c, AREAS.leg, ({ x, y, width, height }) => {
        for (let i = 0; i < pleats; i++) {
            const middle = x((i + 0.5) / pleats);
            brush(c, [[middle, y(0.12)], [middle + 3, y(0.6)], [x((i + 0.45) / pleats), y(1)]], 5, tint(cloth.col, 0.28), 0.6);
        }
        c.fillStyle = tint(cloth.col, 0.14);
        c.fillRect(x(0), y(0), width, height * 0.035);
    });
}

export function paintTrousers(
    c: CanvasRenderingContext2D,
    kind: BottomName,
    garment: Trousers,
    cloth: Cloth & { belt?: string | null },
    random: Random,
): void {
    const denim = garment.paint === 'denim';
    const deepShade = tint(cloth.col, 0.5);
    const colors = { denim, shade: tint(cloth.col, 0.28), deepShade, thread: denim ? DENIM_THREAD : deepShade };
    paintFabric(c, 'hips', cloth, random);
    paintFabric(c, 'leg', cloth, random);
    paintInside(c, AREAS.leg, (area) => {
        const at = (across: number, height: number): Pixel => [area.x(across), area.y((LEG_TOP - height) / LEG_REACH)];
        paintLeg({ c, area, at, garment, cloth, ...colors }, kind);
    });
    if (garment.paint === 'plain') { return; }
    paintInside(c, AREAS.hips, (area) => {
        const at = (across: number, height: number): Pixel => [area.x(across), area.y((HIPS_TOP - height) / HIPS_REACH)];
        paintHips({ c, area, at, garment, cloth, ...colors }, cloth.belt);
    });
}

function paintLeg({ c, area, at, garment, cloth, denim, shade, deepShade, thread }: TrousersPainter, kind: BottomName): void {
    const stitches = denim ? STITCHES : [];
    if (denim) {
        // worn paler over the thigh
        const [x, y] = at(0.25, 0.64);
        c.fillStyle = light(cloth.col, 0.2);
        c.globalAlpha = 0.3;
        fillEllipse(c, x, y, 44, 62);
        c.globalAlpha = 0.26;
        fillEllipse(c, x, y, 44 * 0.6, 62 * 0.74);
        c.globalAlpha = 1;
    }
    // folds at the knee, the ankle and the hip
    for (const [across, height, tilt] of [[0.14, 0.505, 1], [0.34, 0.485, -1], [0.22, 0.465, 1], [0.75, 0.49, 1], [0.66, 0.515, -1]]) {
        brush(c, [at(across - 0.06, height + 0.01 * tilt), at(across, height - 0.004), at(across + 0.07, height + 0.012 * tilt)], 3.4, shade, 0.85);
    }
    if (garment.hem < 0.12) {
        for (const [across, height] of [[0.2, 0.16], [0.4, 0.125], [0.65, 0.15], [0.85, 0.12]]) {
            brush(c, [at(across - 0.08, height), at(across, height - 0.012), at(across + 0.09, height + 0.004)], 3.4, shade, 0.85);
        }
    }
    for (const across of [0.1, 0.33]) {
        brush(c, [at(across, 0.84), at(across + 0.05, 0.8), at(across + 0.11, 0.79)], 4.4, shade, 0.8);
    }
    if (garment.paint !== 'plain') {
        seam(c, [at(0.5, 0.9), at(0.5, 0)], thread, 2.2, stitches);
    }
    if (kind === 'joggers') {
        c.fillStyle = cloth.col2;
        c.fillRect(area.x(0.475), area.y(0), area.width * 0.05, area.height);
    }
    seam(c, [at(0, garment.hem + 0.018), at(1, garment.hem + 0.018)], garment.cuff ? deepShade : thread, 2, stitches);
    if (kind === 'cargo') {
        const [x, y] = at(0.5, 0.7);
        c.strokeStyle = deepShade;
        c.lineWidth = 2.6;
        c.fillStyle = tint(cloth.col, 0.1);
        c.fillRect(x - 42, y, 84, 38);
        c.strokeRect(x - 42, y, 84, 38);
        c.fillStyle = tint(cloth.col, 0.2);
        c.fillRect(x - 45, y - 3, 90, 12);
        c.strokeRect(x - 45, y - 3, 90, 12);
    }
}

function paintHips(painter: TrousersPainter, belt?: string | null): void {
    const { c, area, at, garment, denim, shade, deepShade, thread } = painter;
    const { waist } = garment;
    // the waistband and the fly
    seam(c, [at(0, waist - 0.035), at(1, waist - 0.035)], thread, 2.2, denim ? STITCHES : []);
    seam(c, [at(0.5, waist - 0.035), at(0.5, 0.86)], deepShade, 2.6);
    if (garment.paint !== 'jogger') {
        seam(c, [at(0.512, waist - 0.035), at(0.52, 0.92), at(0.5, 0.89)], thread, 2, [5, 4]);
        c.fillStyle = '#c9a45c';
        fillCircle(c, ...at(0.5, waist - 0.017), 5);
    }
    for (const side of BOTH_SIDES) {
        paintPockets(painter, side);
    }
    brush(c, [at(0.5, 0.9), at(0.46, 0.885), at(0.42, 0.87)], 4, shade, 0.8);
    brush(c, [at(0.5, 0.9), at(0.54, 0.885), at(0.58, 0.87)], 4, shade, 0.8);
    if (belt) {
        const [x, y] = at(0.5, waist - 0.016);
        c.fillStyle = belt;
        c.fillRect(area.x(0), area.y((HIPS_TOP - waist + 0.001) / HIPS_REACH), area.width, area.height * 0.115);
        c.fillStyle = '#d8c9a0';
        c.fillRect(x - 11, y - 8, 22, 17);
        c.fillStyle = belt;
        c.fillRect(x - 6, y - 4, 12, 9);
    }
}

/** A front pocket's curved edge and a back pocket. */
function paintPockets({ c, at, garment, cloth, thread }: TrousersPainter, side: 1 | -1): void {
    c.strokeStyle = thread;
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(...at(0.5 + side * 0.1, garment.waist - 0.035));
    c.quadraticCurveTo(...at(0.5 + side * 0.13, 0.945), ...at(0.5 + side * 0.22, 0.94));
    c.stroke();

    const [x, y] = at(0.5 + side * 0.4, 0.975);
    c.fillStyle = tint(cloth.col, 0.08);
    c.lineWidth = 2;
    tracePath(c, [[x - 27, y], [x + 27, y], [x + 26, y + 42], [x, y + 53], [x - 26, y + 42]], true);
    c.fill();
    c.stroke();
}
