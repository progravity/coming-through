// Everything the park is drawn with: the painted tiles, and the materials that share them.
import type { MeshBasicMaterial, MeshToonMaterial, Texture } from 'three';
import type { SeeThrough } from '../shared/see-through.ts';
import { makeGroundShadow } from './ground-shadow.ts';
import { makeParkMaterial } from './material.ts';
import type { TileTexture } from './tiles/tile-texture.ts';

export interface ParkMaterials {
    near: MeshToonMaterial;
    far: MeshToonMaterial;
    /** Shadows on the path and grass. */
    shadow: MeshBasicMaterial;
    /** Shadows on the plain floor of the Places view. */
    studioShadow: MeshBasicMaterial;
    ground: MeshToonMaterial;
}

/**
 * The order matters: three.js draws solid things in the order their materials were made, and where the ground meets something far
 * away, a few pixels depend on which came first.
 */
export function makeParkMaterials(tiles: TileTexture, ramp: Texture, seeThrough: SeeThrough): ParkMaterials {
    return {
        near: makeParkMaterial('near', tiles.uniform, ramp, seeThrough),
        far: makeParkMaterial('far', tiles.uniform, ramp, seeThrough),
        shadow: makeGroundShadow('#4c4668', 0.36, 0.036),
        studioShadow: makeGroundShadow('#1c4a5c', 0.3, 0.004),
        ground: makeParkMaterial('ground', tiles.uniform, ramp, seeThrough),
    };
}
