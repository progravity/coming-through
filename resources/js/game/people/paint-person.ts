// Painting everything someone is and wears onto one sheet.
import { fillCircle, fillEllipse, paintInside, seam, tracePath } from '../shared/canvas.ts';
import { css, tint } from '../shared/colors.ts';
import { rng, type Random } from '../shared/seeded-random.ts';
import { AREAS, SHEET, SWATCHES, swatchRect, type Swatch } from './atlas.ts';
import { BODY_TYPES } from './body-types.ts';
import { paintEmblem, paintFabric } from './paint-cloth.ts';
import { paintFace } from './paint-face.ts';
import { paintHair } from './paint-hair.ts';
import { paintSkirt, paintTrousers } from './paint-lower.ts';
import { paintUpper } from './paint-upper.ts';
import type { Recipe } from './recipe.ts';
import { BOTTOMS, OUTERS, TOPS, type ShoeName } from './wardrobe.ts';

const BOTH_SIDES = [1, -1] as const;

/** Paints the whole sheet, over whatever was there. The canvas must be SHEET pixels square. */
export function paintPerson(c: CanvasRenderingContext2D, recipe: Recipe): void {
    const random = rng(recipe.seed + 5);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.fillStyle = recipe.skin;
    c.fillRect(0, 0, SHEET, SHEET);
    paintFace(c, { ...recipe, sex: BODY_TYPES[recipe.type].sex });
    paintHair(c, recipe.hairColor);
    paintClothes(c, recipe, random);
    paintShoes(c, recipe.shoes, recipe.colors.shoes);
    paintHat(c, recipe, random);
    paintBag(c, recipe.colors.bag.col, random);
    paintSwatches(c, recipe);
}

function paintClothes(c: CanvasRenderingContext2D, recipe: Recipe, random: Random): void {
    const { colors } = recipe;
    const top = TOPS[recipe.top];
    paintUpper(c, { body: 'top', arm: 'topArm' }, recipe.top, top, colors.top, random);
    const outer = OUTERS[recipe.outer];
    if (outer && recipe.outer !== 'none') {
        paintUpper(c, { body: 'out', arm: 'outArm' }, recipe.outer, outer, colors.outer, random);
    }
    if (top.dress) {
        paintSkirt(c, top.dress, colors.top, random);
        return;
    }
    const bottom = BOTTOMS[recipe.bottom];
    if (bottom.skirt === undefined) {
        paintTrousers(c, recipe.bottom, bottom, colors.bottom, random);
    } else {
        paintSkirt(c, bottom, colors.bottom, random);
    }
}

function paintShoes(c: CanvasRenderingContext2D, kind: ShoeName, { col, col2 }: Recipe['colors']['shoes']): void {
    const shade = tint(col, 0.42);
    paintInside(c, AREAS.shoe, ({ x, y, width, height }) => {
        c.fillStyle = col;
        c.fillRect(x(0), y(0), width, height);
        if (kind === 'sneaker' || kind === 'hightop') {
            // the tongue, a stripe or a round badge on each side, and the heel
            c.fillStyle = kind === 'hightop' ? '#f6f3ec' : tint(col, 0.1);
            fillEllipse(c, x(0.5), y(1), width * 0.1, height * 0.52);
            c.fillStyle = col2;
            for (const side of BOTH_SIDES) {
                if (kind === 'sneaker') {
                    tracePath(c, [
                        [x(0.5 + side * 0.16), y(0.42)], [x(0.5 + side * 0.21), y(0.42)],
                        [x(0.5 + side * 0.3), y(0.9)], [x(0.5 + side * 0.23), y(0.9)],
                    ]);
                    c.fill();
                } else {
                    fillCircle(c, x(0.5 + side * 0.3), y(0.3), 11);
                }
            }
            c.fillRect(x(0), y(0.12), width * 0.06, height * 0.8);
            c.fillRect(x(0.94), y(0.12), width * 0.06, height * 0.8);
        }
        if (kind === 'loafer') {
            c.fillStyle = shade;
            c.fillRect(x(0.38), y(0.42), width * 0.24, 9);
        } else {
            for (let i = 0; i < (kind === 'boot' ? 5 : 4); i++) {
                const laceY = y(0.2 + i * 0.095);
                seam(c, [[x(0.425), laceY], [x(0.575), laceY + 4]], shade, 6);
                seam(c, [[x(0.425), laceY], [x(0.575), laceY + 4]], kind === 'boot' ? '#e6c98f' : '#fffdf6', 4);
            }
        }
        if (kind === 'boot') {
            seam(c, [[x(0), y(0.93)], [x(1), y(0.93)]], '#e6c98f', 2.4, [5, 4]);
            seam(c, [[x(0.36), y(0.6)], [x(0.3), y(0.1)]], shade, 2.4);
            seam(c, [[x(0.64), y(0.6)], [x(0.7), y(0.1)]], shade, 2.4);
        }
    });
}

function paintHat(c: CanvasRenderingContext2D, { hat, colors: { hat: { col, col2 } } }: Recipe, random: Random): void {
    const shade = tint(col, 0.28);
    c.fillStyle = col;
    c.fillRect(...AREAS.hat);
    paintInside(c, AREAS.hat, ({ x, y, width, height }) => {
        if (hat === 'cap') {
            for (let i = 0; i < 6; i++) {
                seam(c, [[x((i + 0.5) / 6), y(0)], [x((i + 0.5) / 6), y(1)]], shade, 2);
            }
            paintEmblem(c, x(0.5), y(0.68), 34, col2, col, random);
        }
        if (hat === 'sunhat') {
            c.globalAlpha = 0.4;
            for (let i = 0; i < 16; i++) {
                seam(c, [[x(0), y(i / 16)], [x(1), y(i / 16)]], shade, 2);
            }
            c.globalAlpha = 1;
            c.fillStyle = col2;
            c.fillRect(x(0), y(0.76), width, height * 0.2);
        }
        if (hat === 'beanie') {
            c.globalAlpha = 0.45;
            c.fillStyle = shade;
            for (let i = 0; i < 40; i++) {
                c.fillRect(x(i / 40), y(0), 2, height);
            }
            c.globalAlpha = 1;
        }
    });
}

function paintBag(c: CanvasRenderingContext2D, col: string, random: Random): void {
    paintFabric(c, 'bag', { col, col2: '', pat: '' }, random);
    paintInside(c, AREAS.bag, ({ x, y }) => {
        seam(c, [[x(0), y(0.26)], [x(1), y(0.26)]], tint(col, 0.4), 3);
        seam(c, [[x(0), y(0.29)], [x(1), y(0.29)]], '#d8d2c4', 2, [5, 3]);
    });
}

function paintSwatches(c: CanvasRenderingContext2D, { skin, hairColor, top, colors }: Recipe): void {
    const plain: Record<Swatch, string> = {
        skin,
        skinDark: tint(skin, 0.24, '#7a2440'),
        hair: css(hairColor),
        hairDark: tint(hairColor, 0.3),
        sole: '#f7f4ec',
        white: '#f6f3ec',
        metal: '#c9ccd2',
        dark: '#2b2630',
        accent: colors.hat.col2,
        lens: '#33405c',
        topTrim: TOPS[top].collar ? colors.top.col : tint(colors.top.trim || colors.top.col, 0.12),
        outTrim: tint(colors.outer.col, 0.1),
        botTrim: colors.bottom.col,
        shoe: colors.shoes.col,
        hatTrim: tint(colors.hat.col, 0.1),
        bagTrim: tint(colors.bag.col, 0.22),
    };
    for (const name of SWATCHES) {
        c.fillStyle = plain[name];
        c.fillRect(...swatchRect(name));
    }
}
