// The park's code in the form record.ts wants. scripts/places-fingerprints.mjs sends this into the page as text and gives it
// window.D.places, so apart from types it may use nothing from outside itself.
import type { Material } from 'three';
import type { COLLECTIONS } from '../../../resources/js/game/places/catalog.ts';
import type { makeMovingCopies } from '../../../resources/js/game/places/moving-copies.ts';
import type { Park } from '../../../resources/js/game/places/park/park.ts';
import type { PlacedObject } from '../../../resources/js/game/places/park/site.ts';
import type { ShapeKit } from '../../../resources/js/game/places/shape-kit.ts';
import type { makeShowcase } from '../../../resources/js/game/places/showcase.ts';
import type { TILES } from '../../../resources/js/game/places/tiles/tiles.ts';
import type { ParkCode } from './record.ts';

interface PlacesCode {
    park: Park;
    COLLECTIONS: typeof COLLECTIONS;
    TILES: typeof TILES;
    ShapeKit: typeof ShapeKit;
    makeMovingCopies: typeof makeMovingCopies;
    makeShowcase: typeof makeShowcase;
}

export function parkCode({ park, COLLECTIONS: collections, TILES: tiles, ShapeKit: Kit, makeMovingCopies: makeCopies, makeShowcase: showOff }: PlacesCode): ParkCode {
    const objects = Object.assign({}, ...collections.map((collection) => collection.objects)) as (typeof collections)[number]['objects'];
    const placed: PlacedObject[] = [];
    const { walkable } = park;
    return {
        objects: collections.flatMap(({ title, objects: list }) => Object.entries(list).map(([key, { name }]) => ({ list: title, key, name }))),
        tiles: Object.entries(tiles).map(([name, { meters, paint }]) => ({ name, meters, paint })),
        shape(key, random, simple) {
            const kit = new Kit(simple);
            objects[key].build(kit, random);
            return kit.toGeometry();
        },
        moving: (key, simple) => (objects[key].moving ?? []).map((part) => {
            const { meshes: [mesh], move } = makeCopies(part, { material: null as unknown as Material, simple: simple ? 'all' : undefined });
            return {
                geometry: mesh.geometry,
                colors: mesh.instanceColor!.array,
                at(time) {
                    move(time);
                    return mesh.instanceMatrix.array.slice();
                },
            };
        }),
        showcase(key, seed) {
            const { group, box, triangles, move } = showOff(key, seed, park.prepare());
            return { group, box, triangles, tick: move };
        },
        build: (tell) => park.build(tell, { onPlaced: (object) => { placed.push(object); } }),
        group: park.group,
        placed: () => placed.map(({ name, shape, x, z, turn }) => ({ name, x, z, turn, geometry: shape.toGeometry() })),
        // tables and shrubs outside restaurants were marked as being on a patio
        solids: () => walkable.solids.map((solid) => ({ ...solid, patio: Math.abs(solid.x) > 6 })),
        patios: () => walkable.patios.map(({ side, z, width }) => ({ s: side, z, w: width })),
        open: (x, z) => walkable.open(x, z),
        solidsNear: (x, z, reach, hit) => walkable.solidsNear(x, z, reach, hit),
        tick: (time, middle, camera) => park.move(time, middle, camera),
        setScenery: (reduced) => park.setScenery(reduced),
        setShade: (on) => park.setShadows(on),
        setTiles: (size) => park.setTiles(size),
        tilePixels() {
            const { width, data } = park.tiles.uniform.value!.image;
            return { size: width, data: data as Uint8Array };
        },
    };
}
