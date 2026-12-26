// Paints the tiles and hands them to the graphics chip as one texture.
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three';
import { rng } from '../../shared/seeded-random.ts';
import { fillAll, TILE } from './painting.ts';
import { TILES } from './tiles.ts';

/** Makes a square canvas of a size in pixels. */
export type NewCanvas = (size: number) => HTMLCanvasElement;

export class TileTexture {
    /** What the materials read. Empty until the tiles are first painted. */
    readonly uniform: { value: DataArrayTexture | null } = { value: null };
    private readonly newCanvas: NewCanvas;
    private size: number;

    /** `size` is how many pixels across each tile is. */
    constructor(newCanvas: NewCanvas, size: number) {
        this.newCanvas = newCanvas;
        this.size = size;
    }

    paint(): void {
        this.uniform.value = paintTiles(this.newCanvas, this.size);
    }

    /** Paints them again at another size, if they have been painted. */
    resize(size: number): void {
        if (this.size === size) { return; }
        this.size = size;
        const old = this.uniform.value;
        if (!old) { return; }
        this.paint();
        old.dispose();
    }
}

function paintTiles(newCanvas: NewCanvas, size: number): DataArrayTexture {
    const paints = Object.values(TILES).map(({ paint }) => paint);
    const data = new Uint8Array(size * size * 4 * paints.length);
    const makeContext = () => {
        const context = newCanvas(size).getContext('2d', { willReadFrequently: true })!;
        context.scale(size / TILE, size / TILE);
        return context;
    };
    const color = makeContext();
    const mask = makeContext();
    paints.forEach((paint, i) => {
        for (const canvas of [color, mask]) {
            canvas.globalAlpha = 1;
            fillAll(canvas, '#fff');
        }
        color.save();
        mask.save();
        paint(color, mask, rng(i * 77 + 5));
        color.restore();
        mask.restore();
        copyTile(data, i, size, color.getImageData(0, 0, size, size).data, mask.getImageData(0, 0, size, size).data);
    });

    const texture = new DataArrayTexture(data, size, size, paints.length);
    texture.format = RGBAFormat;
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
}

/** Copies one tile into the texture, with its mask as alpha. A canvas starts at the top and a texture at the bottom. */
function copyTile(data: Uint8Array, tile: number, size: number, color: Uint8ClampedArray, mask: Uint8ClampedArray): void {
    // a whole pixel at a time, with alpha in its last byte
    const to = new Uint32Array(data.buffer, tile * size * size * 4, size * size);
    const colors = new Uint32Array(color.buffer);
    const masks = new Uint32Array(mask.buffer);
    for (let y = 0; y < size; y++) {
        const from = (size - 1 - y) * size;
        for (let x = 0; x < size; x++) {
            to[y * size + x] = (colors[from + x] & 0xFFFFFF) | (masks[from + x] << 24);
        }
    }
}
