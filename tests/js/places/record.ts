// What is recorded about the park, from whichever version of its code is given. scripts/places-fingerprints.mjs sends these
// functions into the page as text, so they may use nothing from outside themselves but each other and `digest`.
import type { BufferGeometry, Material, Object3D } from 'three';
import { digest } from '../people/fingerprint.ts';

type Random = () => number;

/** What moves on an object: its shape, the color of each copy, and where every copy is at a time. */
interface MovingPart {
    geometry: BufferGeometry;
    colors: ArrayBufferView;
    at(time: number): ArrayBufferView;
}

/** Something set out in the park, or part of the path's edge. */
interface PlacedObject {
    name: string;
    x: number;
    z: number;
    turn: number;
    geometry: BufferGeometry;
}

export interface TilePainter {
    name: string;
    /** The length one tile covers, in meters, or 0 if it's stretched over whatever wears it. */
    meters: number;
    paint(color: CanvasRenderingContext2D, mask: CanvasRenderingContext2D, random: Random): void;
}

/** The park being recorded, whichever version of it that is. */
export interface ParkCode {
    /** Everything the Places view lists, in order. */
    objects: { list: string; key: string; name: string }[];
    tiles: TilePainter[];
    shape(key: string, random: Random, simple: boolean): BufferGeometry;
    moving(key: string, simple: boolean): MovingPart[];
    showcase(key: string, seed: number): { group: Object3D; box: { min: Point; max: Point }; triangles: number; tick(time: number): void };
    build(tell: (message: string) => void): Promise<void>;
    group: Object3D;
    placed(): PlacedObject[];
    solids(): { x: number; z: number; r: number; patio?: boolean }[];
    patios(): { s: number; z: number; w: number }[];
    open(x: number, z: number): boolean;
    solidsNear(x: number, z: number, reach: number, hit: (dx: number, dz: number, r: number) => void): void;
    tick(time: number, middle: number, camera: { position: { x: number; z: number } }): void;
    setScenery(reduced: boolean): void;
    setShade(on: boolean): void;
    setTiles(size: number): void;
    /** The painted tiles, one after another, as red, green, blue and mask. */
    tilePixels(): { size: number; data: Uint8Array };
}

interface Point {
    x: number;
    y: number;
    z: number;
}

/** A shape and its colors. `auv` is where it is on its tile, and `layer` which tile. */
export function shapePrint({ attributes, index }: BufferGeometry): Promise<string> {
    const arrays = ['position', 'normal', 'auv', 'color', 'layer'].filter((name) => attributes[name]).map((name) => attributes[name].array as ArrayBufferView);
    return digest([...arrays, index!.array as ArrayBufferView]);
}

/** One object: its shape in both versions for several seeds, and its moving parts at several times. */
export async function objectPrints(code: ParkCode, key: string, rng: (seed: number) => Random): Promise<Record<string, string>> {
    const prints: Record<string, string> = {};
    for (const seed of [3, 1, 2, 4, 5, 6]) {
        let used = 0;
        const dice = rng(seed);
        const random = () => {
            used++;
            return dice();
        };
        prints[`seed ${seed}`] = await shapePrint(code.shape(key, random, false));
        prints[`seed ${seed}, simpler`] = `${used} ${await shapePrint(code.shape(key, rng(seed), true))}`;
        // the rest would all be the same
        if (!used) { break; }
    }
    for (const simple of [false, true]) {
        for (const [i, part] of code.moving(key, simple).entries()) {
            const name = `moving part ${i}${simple ? ', simpler' : ''}`;
            prints[name] = `${await shapePrint(part.geometry)} ${await digest([part.colors])}`;
            for (const time of simple ? [] : [0, 1.7, 13.3, 100.25, 1234.5]) {
                prints[`${name} at ${time}`] = await digest([part.at(time)]);
            }
        }
    }
    const { group, box, triangles, tick } = code.showcase(key, 3);
    tick(2.5);
    prints['in the Places view'] = await digest([
        JSON.stringify([triangles, box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]),
        ...await scenePrint(group),
    ]);
    return prints;
}

/** Everything drawn under a group: where it is, how it's drawn, and its shape. */
export async function scenePrint(root: Object3D, shapes = new Map<unknown, Promise<string>>()): Promise<string[]> {
    const lines: string[] = [];
    const materials: Material[] = [];
    const all: Object3D[] = [];
    root.traverse((object) => all.push(object));
    for (const object of all) {
        const { type, visible, position, quaternion, scale, renderOrder, frustumCulled, castShadow, receiveShadow } = object;
        const { geometry, material, instanceMatrix, instanceColor, count } = object as Object3D & {
            geometry?: BufferGeometry;
            material?: Material;
            instanceMatrix?: { array: ArrayBufferView };
            instanceColor?: { array: ArrayBufferView } | null;
            count?: number;
        };
        const line: unknown[] = [type, visible, position.toArray(), quaternion.toArray(), scale.toArray(), renderOrder, frustumCulled, castShadow, receiveShadow];
        if (geometry && material) {
            if (!materials.includes(material)) {
                materials.push(material);
                line.push(materialPrint(material));
            }
            if (!shapes.has(geometry.index)) { shapes.set(geometry.index, shapePrint(geometry)); }
            line.push(materials.indexOf(material), await shapes.get(geometry.index));
        }
        if (instanceMatrix) {
            line.push(count, await digest([instanceMatrix.array]), instanceColor ? await digest([instanceColor.array]) : 'no colors');
        }
        lines.push(JSON.stringify(line));
    }
    return lines;
}

/** How a material draws, with what it adds to three.js's shaders. Spaces and comments in the shaders don't count. */
export function materialPrint(material: Material): string {
    const settings = ['type', 'visible', 'transparent', 'opacity', 'side', 'depthWrite', 'depthTest', 'vertexColors', 'fog', 'stencilWrite', 'stencilFunc', 'stencilRef', 'stencilZPass'];
    const values = material as unknown as Record<string, unknown>;
    const own = material as Material & { color?: { getHexString(): string }; uniforms?: Record<string, { value: unknown }>; vertexShader?: string; fragmentShader?: string };
    const shader = {
        uniforms: {} as Record<string, unknown>,
        vertexShader: own.vertexShader ?? 'void main() {\n#include <color_vertex>\n#include <project_vertex>\n}',
        fragmentShader: own.fragmentShader ?? 'void main() {\n#include <color_fragment>\n#include <opaque_fragment>\n#include <fog_fragment>\n}',
    };
    material.onBeforeCompile(shader as never, null as never);
    const plain = (text: string) => text.replace(/\/\/.*$/gm, '').replace(/\s+/g, ' ').replace(/ ?([^\w#<> ]) ?/g, '$1').trim();
    const uniforms = Object.entries(own.uniforms ?? {}).map(([name, { value }]) => [name, JSON.stringify(value)]);
    return JSON.stringify([
        settings.map((name) => values[name]), own.color?.getHexString(), material.customProgramCacheKey().length < 20 && material.customProgramCacheKey(),
        uniforms, Object.keys(shader.uniforms), plain(shader.vertexShader), plain(shader.fragmentShader),
    ]);
}

/** The whole park: what is where, the finished stretches, everywhere people can go, and what's drawn as the crowd walks through. */
export async function parkPrints(code: ParkCode): Promise<Record<string, string | Record<string, string>>> {
    const messages: string[] = [];
    await code.build((message) => messages.push(message));
    const prints: Record<string, string | Record<string, string>> = { 'what it says while loading': messages.join(' | ') };

    const objects: Record<string, string> = {};
    for (const [i, { name, x, z, turn, geometry }] of code.placed().entries()) {
        const at = (n: number) => n.toFixed(2);
        // the numbers are here to be read, and in the hash to be exact
        objects[`${i} ${name}`] = `${at(x)} ${at(z)} ${at(turn)} ${await digest([new Float64Array([x, z, turn])])} ${await shapePrint(geometry)}`;
    }
    prints.objects = objects;
    prints['solid things'] = `${code.solids().length} ${await digest([new Float64Array(code.solids().flatMap(({ x, z, r, patio }) => [x, z, r, patio ? 1 : 0]))])}`;
    prints.patios = `${code.patios().length} ${await digest([new Float64Array(code.patios().flatMap(({ s, z, w }) => [s, z, w]))])}`;

    // a little past where the park repeats, at both ends
    const standing: number[] = [];
    for (let z = -125; z <= 5; z += 0.1) {
        for (let x = -9; x <= 9; x += 0.1) { standing.push(code.open(x, z) ? 1 : 0); }
    }
    prints['where the player may stand'] = `${standing.filter(Boolean).length} of ${standing.length} ${await digest([new Uint8Array(standing)])}`;
    const near: number[] = [];
    for (let z = -125; z <= 5; z += 0.25) {
        for (let x = -9; x <= 9; x += 0.25) {
            code.solidsNear(x, z, 1.2, (dx, dz, r) => near.push(dx, dz, r));
            near.push(Infinity);
        }
    }
    for (let z = -400; z <= 400; z += 7.3) { code.solidsNear(1, z, 7, (dx, dz, r) => near.push(dx, dz, r)); }
    prints['solid things near'] = `${near.length} ${await digest([new Float64Array(near)])}`;

    const shapes = new Map<unknown, Promise<string>>();
    const walk = async (name: string, places: [number, number, number, number][]) => {
        const seen: Record<string, string> = {};
        for (const [time, middle, x, z] of places) {
            code.tick(time, middle, { position: { x, z } });
            const lines = await scenePrint(code.group, shapes);
            seen[`at ${z}`] = `${lines.length} ${await digest(lines)}`;
        }
        prints[name] = seen;
    };
    const steps = Array.from({ length: 27 }, (_, i) => i);
    await walk('walking on', steps.map((i) => [i * 6.1, -9 - i * 14, 0.4, 15.5 - i * 14]));
    await walk('walking back', steps.map((i) => [200 + i * 5.3, -370 + i * 19, -1.2, -390 + i * 19]));
    code.setScenery(true);
    await walk('with reduced scenery', steps.slice(0, 9).map((i) => [400 + i * 3, -9 - i * 45, 0, 15.5 - i * 45]));
    code.setShade(false);
    await walk('without shadows either', [[430, -9, 0, 15.5]]);
    code.setScenery(false);
    code.setShade(true);
    await walk('with everything back', [[440, -9, 0, 15.5]]);
    return prints;
}

/** Each tile as painted, at one size. */
export async function tilePrints(code: ParkCode, size: number): Promise<Record<string, string>> {
    code.setTiles(size);
    const pixels = code.tilePixels();
    const length = size * size * 4;
    const prints: Record<string, string> = { size: String(pixels.size) };
    for (const [i, { name, meters }] of code.tiles.entries()) {
        prints[`${i} ${name}`] = `${meters} ${await digest([pixels.data.subarray(i * length, (i + 1) * length)])}`;
    }
    return prints;
}
