// The parts buildings are put together from.
import { Path, ShapeGeometry, Vector2 } from 'three';
import { tint } from '../../shared/colors.ts';
import { lerp } from '../../shared/math.ts';
import type { Vec3 } from '../../shared/vectors.ts';
import { doorway } from '../outlines.ts';
import { BRASS, CREAM, IRON, LAMPLIGHT, PAVING, WHITE } from '../palette.ts';
import { type BoxLook, groundShade, type Point2, type ShapeKit } from '../shape-kit.ts';
import type { TileName } from '../tiles/tiles.ts';

const { hypot, min, PI, round, sin } = Math;

/** Closer than this counts as the same point. */
const TOUCHING = 1e-4;

/** A flat pane with a tile stretched over it, such as glass or a shop display. */
export function pane(kit: ShapeKit, width: number, height: number, tile: TileName, arched = false): void {
    const flat = new ShapeGeometry(doorway(width, height, arched), 8);
    const { position } = flat.attributes;
    const points: Vec3[] = [];
    const onTile: Point2[] = [];
    for (let i = 0; i < position.count; i++) {
        points.push([position.getX(i), position.getY(i), 0]);
        onTile.push([position.getX(i) / width + 0.5, position.getY(i) / height]);
    }
    kit.put({ points, normals: points.map(() => [0, 0, 1]), onTile, corners: [...flat.index!.array] }, { tile, color: WHITE });
    flat.dispose();
}

/** A frame round an opening of a width and height. An arched one stands open at the bottom. */
export function frame(kit: ShapeKit, width: number, height: number, thickness: number, depth: number, color: string, arched = false): void {
    const look = { color, bevel: min(0.018, thickness * 0.33), bevelSteps: 1, curveSteps: 10 };
    if (arched) {
        // one outline, up the outside and back down the inside
        const outside = archLine(width + 2 * thickness, height + thickness);
        const inside = archLine(width, height);
        kit.cut(outside.concat(inside.reverse()), depth, look);
        return;
    }
    const outline = doorway(width + 2 * thickness, height + 2 * thickness);
    const opening = doorway(width, height).getPoints(10).map((p) => new Vector2(p.x, p.y + thickness));
    outline.holes.push(new Path(opening.reverse()));
    kit.at([0, -thickness, 0], () => kit.cut(outline, depth, look));
}

/** Points up one side of an arch and down the other, without its bottom edge. */
function archLine(width: number, height: number): Point2[] {
    const line = doorway(width, height, true).getPoints(10).slice(1)
        .map((p): Point2 => [p.x, p.y])
        .filter(([, y], i, all) => i < all.length - 1 || y > TOUCHING)
        .filter(([x, y], i, all) => !i || hypot(x - all[i - 1][0], y - all[i - 1][1]) > TOUCHING);
    if (line[line.length - 1][1] > TOUCHING) {
        line.push([-width / 2, 0]);
    }
    return line;
}

interface WindowShape {
    x: number;
    /** The bottom of the glass. */
    y: number;
    width: number;
    height: number;
    tile: TileName;
    color: string;
    arched?: boolean;
    /** How many panes side by side. */
    panes?: number;
    /** The color of its window box, if it has one. */
    box?: string;
}

/** A window in a deep frame, with a sill. */
export function wallWindow(kit: ShapeKit, { x, y, width, height, tile, color, arched, panes = 2, box }: WindowShape): void {
    kit.at([x, y, 0], () => {
        kit.at([0, 0, 0.015], () => pane(kit, width, height, tile, arched));
        kit.at([0, 0, 0.04], () => frame(kit, width, height, 0.075, 0.14, color, arched));
        for (let i = 1; i < panes; i++) {
            kit.at([-width / 2 + width * i / panes, 0, 0.035], () => kit.box(0.045, height - 0.02, 0.05, { color, round: 0.01 }));
        }
        kit.at([0, -0.13, 0.08], () => kit.box(width + 0.26, 0.08, 0.22, { color, round: 0.025 }));
        if (box) {
            kit.at([0, -0.1, 0.2], () => windowBox(kit, width, box));
        }
    });
}

function windowBox(kit: ShapeKit, width: number, color: string): void {
    kit.box(width * 0.92, 0.2, 0.24, { color, tile: 'planks', round: 0.03 });
    for (let i = 0; i < round(width / 0.4); i++) {
        kit.at([(i + 0.5) * 0.4 - width * 0.46 + 0.02, 0.24, 0], () => {
            kit.puff([0.22, 0.16, 0.16], { color: ['#e8506a', '#ffb63d', '#ff9ab0'][i % 3], tile: 'bloom', around: 9, up: 6, seed: i, lump: 0.08 });
        });
    }
}

interface DoorShape {
    x: number;
    width: number;
    height: number;
    color: string;
    trim: string;
    arched?: boolean;
    tile?: TileName;
}

/** A door with a window in it, a frame, a knob and a step. */
export function door(kit: ShapeKit, { x, width, height, color, trim, arched, tile }: DoorShape): void {
    const glassWidth = width * 0.62;
    const glassHeight = height * (arched ? 0.42 : 0.48);
    kit.at([x, 0, 0], () => {
        kit.at([0, 0, 0.02], () => kit.cut(doorway(width, height, arched), 0.07, { color, tile, bevel: 0.012, bevelSteps: 1 }));
        kit.at([0, height * 0.42, 0.062], () => pane(kit, glassWidth, glassHeight, 'glass', arched));
        kit.at([0, height * 0.42, 0.07], () => frame(kit, glassWidth, glassHeight, 0.035, 0.04, trim, arched));
        kit.at([0, height * 0.1, 0.06], () => kit.box(glassWidth, height * 0.24, 0.03, { color: tint(color, 0.14), round: 0.012 }));
        kit.at([0, 0, 0.05], () => frame(kit, width, height, 0.1, 0.18, trim, arched));
        kit.at([width * 0.4, height * 0.44, 0.11], () => kit.ball(0.045, { color: BRASS, rings: 5, sides: 8 }));
        kit.at([0, 0, 0.2], () => kit.box(width + 0.5, 0.1, 0.5, { color: PAVING, tile: 'stone', round: 0.03 }));
    });
}

interface Size {
    width: number;
    depth: number;
}

/** The body of a building. */
export function walls(kit: ShapeKit, { width, depth, height }: Size & { height: number }, look: BoxLook): void {
    kit.at([0, 0, -depth / 2], () => kit.box(width, height, depth, { round: 0.06, skip: ['y-'], shade: groundShade(1.1, 0.87), ...look }));
}

/** A band all the way round a building, sticking out a little. */
export function band(kit: ShapeKit, { width, depth }: Size, { y, height, out, ...look }: { y: number; height: number; out: number } & BoxLook): void {
    kit.at([0, y, -depth / 2], () => kit.box(width + out * 2, height, depth + out * 2, { round: min(0.05, height * 0.4), ...look }));
}

export function wallLamp(kit: ShapeKit, x: number, y: number, color = IRON): void {
    kit.at([x, y, 0], () => {
        kit.tube([[0, -0.1, 0.02], [0, 0.1, 0.16], [0, 0.16, 0.3], [0, 0.08, 0.34]], 0.02, { color, steps: 10, sides: 5 });
        kit.at([0, -0.12, 0.34], () => {
            kit.ball(0.1, { color: LAMPLIGHT, tile: 'glow', rings: 6, sides: 10 });
            kit.spin([[0.15, 0.06], [0.1, 0.15], [0.02, 0.19], [0, 0.19]], { color, sides: 10 });
        });
    });
}

interface Shrub {
    x: number;
    z: number;
    color: string;
    /** How tall the shrub is against its usual meter. */
    tall?: number;
    seed?: number;
}

/** A shrub in a tub. */
export function shrubTub(kit: ShapeKit, { x, z, color, tall = 1, seed = 1 }: Shrub): void {
    kit.at([x, 0, z], () => {
        kit.spin([[0, 0], [0.2, 0], [0.27, 0.4], [0.3, 0.42], [0.3, 0.48], [0.25, 0.47], [0, 0.44]], { color, sides: 12 });
        kit.at([0, 0.5 + 0.42 * tall, 0], () => kit.puff([0.3, 0.5 * tall, 0.3], { color: '#74bb5c', tile: 'leaf', around: 12, up: 9, lump: 0.07, seed }));
    });
}

interface Gable extends Size {
    /** The top of the walls, and how much higher the ridge is. */
    y: number;
    rise: number;
    /** How far the roof overhangs. */
    over: number;
    color: string;
    /** What the triangles under its two ends are made of. */
    wall: string;
    wallTile?: TileName;
}

/** A pitched roof with its ridge running front to back. */
export function gableRoof(kit: ShapeKit, { width, depth, y, rise, over, color, wall, wallTile }: Gable): void {
    const half = width / 2 + over;
    const shingleLength = 1.8;
    for (const side of [-1, 1]) {
        kit.sheet((u, v) => [
            side * half * v,
            y + rise * (1 - v) - 0.06 * sin(v * PI),
            lerp(over, -depth - over, side > 0 ? u : 1 - u),
        ], 6, 5, {
            color,
            tile: 'shingle',
            onTile: (u, v) => [u * (depth + 2 * over) / shingleLength, -v * hypot(half, rise) / shingleLength],
        });
    }
    for (const side of [-1, 1]) {
        for (const z of [over, -depth - over]) {
            kit.tube([[0, y + rise + 0.01, z], [side * half * 0.5, y + rise * 0.5 - 0.055, z], [side * half, y, z]], 0.055, { color: CREAM, steps: 6, sides: 6 });
        }
    }
    kit.tube([[0, y + rise + 0.03, over], [0, y + rise + 0.03, -depth - over]], 0.08, { color: CREAM, steps: 1, sides: 7 });
    for (const z of [-0.05, -depth + 0.05]) {
        kit.at([0, y - 0.02, z], () => {
            kit.cut([[-width / 2, 0], [width / 2, 0], [0, rise * (width / 2) / half]], 0.1, { color: wall, tile: wallTile, bevel: 0.01 });
        });
    }
}

/** Stands a rooftop symbol on a plinth. Symbols are big and simple, to be read from down the path. */
export function onPlinth(kit: ShapeKit, { y, z, scale = 1.15, color = CREAM }: { y: number; z: number; scale?: number; color?: string }, symbol: () => void): void {
    kit.at([0, y, z], () => {
        kit.box(1.9, 0.16, 1.0, { color, round: 0.04 });
        kit.at([0, 0.16, 0], symbol, { scale });
    });
}
