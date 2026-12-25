// Painting tops and jackets: folds, seams, pockets, buttons and zips. Places are [across, height]: `across` runs once
// round the body, with 0.5 at the front, and heights are in meters on the common figure.
import { brush, fillCircle, paintInside, seam, tracePath, type Area, type Pixel } from '../shared/canvas.ts';
import { brightness, light, tint } from '../shared/colors.ts';
import type { Random } from '../shared/seeded-random.ts';
import { AREAS, type AreaName } from './atlas.ts';
import { ARM_REACH, UPPER_BOTTOM, UPPER_TOP } from './garment-areas.ts';
import { paintEmblem, paintFabric } from './paint-cloth.ts';
import type { Cloth } from './recipe.ts';
import type { OuterName, TopName, Upper } from './wardrobe.ts';

const BOTH_SIDES = [1, -1] as const;
const DENIM_THREAD = '#e0a552';
const STITCHES = [6, 4];

interface UpperPainter {
    c: CanvasRenderingContext2D;
    area: Area;
    /** The pixel for a place on the garment. */
    at(across: number, height: number): Pixel;
    kind: TopName | OuterName;
    garment: Upper;
    cloth: Cloth;
    shade: string;
    deepShade: string;
}

export function paintUpper(
    c: CanvasRenderingContext2D,
    areas: { body: AreaName; arm: AreaName },
    kind: TopName | OuterName,
    garment: Upper,
    cloth: Cloth,
    random: Random,
): void {
    const raglan = cloth.pat === 'raglan';
    const sleeve: Cloth = raglan ? { ...cloth, col: cloth.col2, pat: '' } : cloth;
    paintFabric(c, areas.body, cloth, random);
    paintFabric(c, areas.arm, sleeve, random, 1.05);
    paintInside(c, AREAS[areas.body], (area) => {
        const at = (across: number, height: number): Pixel => [area.x(across), area.y((UPPER_TOP - height) / (UPPER_TOP - UPPER_BOTTOM))];
        const painter = { c, area, at, kind, garment, cloth, shade: tint(cloth.col, 0.26), deepShade: tint(cloth.col, 0.5) };
        paintBody(painter, random);
    });
    paintInside(c, AREAS[areas.arm], (area) => paintSleeve(c, area, kind, garment, cloth.col, sleeve.col));
}

function paintBody(painter: UpperPainter, random: Random): void {
    const { c, area, at, kind, garment, cloth } = painter;
    if (cloth.pat === 'block') {
        const [left, top] = at(0, 1.3);
        c.fillStyle = cloth.col2;
        c.fillRect(left, top, area.width, area.height);
        c.fillStyle = '#fff6e6';
        c.fillRect(left, top - 7, area.width, 7);
    }
    if (cloth.pat === 'graphic') {
        paintEmblem(c, ...at(0.5, 1.285), 46, cloth.col2, cloth.col, random);
    }
    paintFolds(painter);
    paintHem(painter);
    if (kind === 'shirt' || kind === 'tucked' || kind === 'polo' || kind === 'flannel') {
        paintButtons(painter);
        if (kind !== 'polo') {
            paintShirtPocket(painter);
        }
    }
    if (garment.hood) { paintHoodiePocket(painter); }
    if (kind === 'denim') { paintDenimJacket(painter); }
    if (kind === 'bomber' || kind === 'vest') { paintZip(painter); }
    if (kind === 'vest') { paintQuilting(painter); }
    if (kind === 'blazer') { paintBlazer(painter); }
    if (kind === 'sweater') { paintKnit(painter); }
}

/** Folds pulled from the armpits and gathered at the waist. */
function paintFolds({ c, at, garment: { hem }, shade }: UpperPainter): void {
    for (const side of BOTH_SIDES) {
        const from = (across: number, height: number) => at(0.5 + side * across, height);
        brush(c, [from(0.2, 1.3), from(0.15, 1.235), from(0.135, 1.16)], 5, shade, 0.85);
        brush(c, [from(0.215, 1.22), from(0.17, 1.17), from(0.12, 1.15)], 4, shade, 0.7);
        brush(c, [from(0.24, hem + 0.13), from(0.17, hem + 0.105), from(0.09, hem + 0.115)], 4.5, shade, 0.8);
        brush(c, [from(0.25, hem + 0.075), from(0.19, hem + 0.06), from(0.13, hem + 0.066)], 3.6, shade, 0.7);
        brush(c, [from(0.4, 1.3), from(0.37, 1.2), from(0.4, 1.1)], 5, shade, 0.6);
    }
}

/** The side seams, and a stitched or ribbed bottom edge. */
function paintHem({ c, area, at, kind, garment, cloth, shade }: UpperPainter): void {
    seam(c, [at(0.25, 1.25), at(0.25, 0.7)], shade, 2);
    seam(c, [at(0.75, 1.25), at(0.75, 0.7)], shade, 2);
    if (!garment.gather) {
        seam(c, [at(0, garment.hem + 0.014), at(1, garment.hem + 0.014)], shade, 2, kind === 'denim' ? STITCHES : []);
        return;
    }
    c.fillStyle = tint(cloth.col, 0.13);
    c.fillRect(...at(0, garment.hem + 0.042), area.width, 90);
    c.fillStyle = shade;
    c.globalAlpha = 0.55;
    for (let i = 0; i < 80; i++) {
        c.fillRect(...at(i / 80, garment.hem + 0.04), 2, 90);
    }
    c.globalAlpha = 1;
}

function paintButtons({ c, area, at, kind, garment, cloth, shade, deepShade }: UpperPainter): void {
    const lowest = kind === 'polo' ? 1.31 : 0.7;
    // worn open, both edges show, a little to each side of the middle
    const offset = garment.open ? 0.012 : 0;
    for (const side of garment.open ? BOTH_SIDES : [0]) {
        const [middle, bottom] = at(0.5 + side * offset, lowest);
        const top = area.y(0);
        if (cloth.pat !== 'plaid') {
            const [, stripTop] = at(0, UPPER_TOP);
            c.fillStyle = tint(cloth.col, 0.1);
            c.fillRect(middle - 9, stripTop, 18, bottom - stripTop);
        }
        seam(c, [[middle + 9, top], [middle + 9, bottom]], shade, 2);
        seam(c, [[middle - 9, top], [middle - 9, bottom]], shade, 2);
    }
    const buttonColor = brightness(cloth.col) > 0.75 ? '#d8d2c8' : '#fbf4e8';
    for (let height = 1.4; height > lowest; height -= 0.072) {
        const [x, y] = at(0.5 + offset, height);
        c.fillStyle = deepShade;
        fillCircle(c, x, y + 1.5, 4);
        c.fillStyle = buttonColor;
        fillCircle(c, x, y, 3.6);
    }
}

function paintShirtPocket({ c, at, shade }: UpperPainter): void {
    const [x, y] = at(0.575, 1.33);
    c.strokeStyle = shade;
    c.lineWidth = 2.4;
    tracePath(c, [[x, y], [x + 46, y], [x + 46, y + 38], [x + 23, y + 47], [x, y + 38]], true);
    c.stroke();
    seam(c, [[x, y + 8], [x + 46, y + 8]], shade, 1.6);
}

function paintHoodiePocket({ c, at, cloth, deepShade }: UpperPainter): void {
    const top = 1.09;
    const bottom = 0.925;
    c.fillStyle = tint(cloth.col, 0.1);
    c.strokeStyle = deepShade;
    c.lineWidth = 2.6;
    tracePath(c, [at(0.44, top), at(0.56, top), at(0.63, 1.0), at(0.63, bottom), at(0.37, bottom), at(0.37, 1.0)], true);
    c.fill();
    c.stroke();
}

function paintDenimJacket({ c, area, at, cloth }: UpperPainter): void {
    const stitch = (...points: Pixel[]) => seam(c, points, DENIM_THREAD, 2, STITCHES);
    for (const side of BOTH_SIDES) {
        const from = (across: number, height: number) => at(0.5 + side * across, height);
        stitch(from(0, 1.355), from(0.25, 1.345));
        stitch(from(0.055, 1.35), from(0.04, 0.9));
        stitch(from(0.15, 1.35), from(0.11, 0.9));

        const [middle, top] = from(0.105, 1.345);
        const left = middle - 24;
        c.fillStyle = tint(cloth.col, 0.12);
        c.strokeStyle = DENIM_THREAD;
        c.lineWidth = 2;
        tracePath(c, [[left, top], [left + 48, top], [left + 48, top + 14], [left + 24, top + 23], [left, top + 14]], true);
        c.fill();
        c.stroke();
        c.fillStyle = '#d9b36a';
        fillCircle(c, left + 24, top + 14, 3.2);

        stitch(from(0.012, 1.45), from(0.012, 0.8));
        c.fillStyle = '#d9b36a';
        for (let height = 1.38; height > 0.95; height -= 0.075) {
            fillCircle(c, area.x(0.5 + side * 0.024), at(0, height)[1], 3.4);
        }
        stitch(from(0.5, 1.35), from(0.25, 1.35));
    }
    stitch(at(0, 0.965), at(1, 0.965));
}

/** The two halves of an open zip, and slanted pockets. */
function paintZip({ c, area, at, kind, cloth, deepShade }: UpperPainter): void {
    for (const side of BOTH_SIDES) {
        c.fillStyle = '#d6d3cb';
        c.fillRect(area.x(0.5) + (side > 0 ? 2 : -7), area.y(0), 5, area.height);
        if (kind === 'bomber') {
            const pocket = [at(0.5 + side * 0.15, 1.1), at(0.5 + side * 0.105, 1.0)];
            seam(c, pocket, deepShade, 6);
            seam(c, pocket, light(cloth.col, 0.28), 1.6);
        } else {
            seam(c, [at(0.5 + side * 0.16, 1.06), at(0.5 + side * 0.1, 1.0)], deepShade, 4);
        }
    }
}

function paintQuilting({ c, at, shade }: UpperPainter): void {
    for (let i = 0; i < 12; i++) {
        seam(c, [at(0, 1.44 - i * 0.068), at(1, 1.44 - i * 0.068)], shade, 2.4);
    }
}

/** Lapels, pocket flaps and a button. */
function paintBlazer({ c, at, cloth, deepShade }: UpperPainter): void {
    for (const side of BOTH_SIDES) {
        const from = (across: number, height: number) => at(0.5 + side * across, height);
        c.fillStyle = tint(cloth.col, 0.14);
        c.strokeStyle = deepShade;
        c.lineWidth = 2.6;
        tracePath(c, [from(0, 1.5), from(0.1, 1.47), from(0.105, 1.375), from(0.075, 1.368), from(0.098, 1.345), from(0, 1.1)], true);
        c.fill();
        c.stroke();
        const [middle, top] = from(0.12, 1.0);
        c.fillStyle = tint(cloth.col, 0.12);
        c.fillRect(middle - 28, top, 56, 13);
        c.strokeRect(middle - 28, top, 56, 13);
        c.fillStyle = deepShade;
        fillCircle(c, ...from(0.02, 1.08), 5);
    }
}

function paintKnit({ c, area, shade }: UpperPainter): void {
    c.globalAlpha = 0.35;
    c.fillStyle = shade;
    for (let i = 0; i < 64; i++) {
        c.fillRect(area.x(i / 64), area.y(0), 1.6, area.height);
    }
    c.globalAlpha = 1;
}

/** Folds round the elbow and above the cuff, then the cuff. Places are [round the arm, meters from the shoulder]. */
function paintSleeve(c: CanvasRenderingContext2D, area: Area, kind: TopName | OuterName, garment: Upper, bodyColor: string, sleeveColor: string): void {
    const shade = tint(sleeveColor, 0.24);
    const at = (around: number, along: number): Pixel => [area.x(around), area.y(along / ARM_REACH)];
    const end = garment.sleeve || 0.5;
    for (const [around, along, tilt] of [[0.3, 0.27, 1], [0.62, 0.29, -1], [0.45, 0.31, 1], [0.8, 0.265, -1]]) {
        brush(c, [at(around - 0.1, along - 0.012 * tilt), at(around, along + 0.008), at(around + 0.11, along + 0.014 * tilt)], 4.6, shade, 0.8);
    }
    for (const around of [0.25, 0.7]) {
        brush(c, [at(around - 0.1, end - 0.07), at(around, end - 0.06), at(around + 0.12, end - 0.075)], 4, shade, 0.7);
    }
    if (garment.cuff && garment.gather) {
        c.fillStyle = tint(bodyColor, 0.13);
        c.fillRect(...at(0, end - 0.035), area.width, area.height);
        c.fillStyle = shade;
        c.globalAlpha = 0.55;
        for (let i = 0; i < 26; i++) {
            c.fillRect(...at(i / 26, end - 0.033), 2, area.height);
        }
        c.globalAlpha = 1;
    } else {
        seam(c, [at(0, end - 0.012), at(1, end - 0.012)], shade, 2);
    }
    if (kind === 'denim') {
        seam(c, [at(0, end - 0.035), at(1, end - 0.035)], DENIM_THREAD, 2, [5, 4]);
    }
}
