// Detail levels. People in the crowd get three simpler versions, made automatically from the full one: first drop what can never be
// seen (skin under a jacket, scalp under hair; see seen-triangles.ts), then merge points where it changes the shape least (see
// simplify.ts). All versions share one set of vertices and one texture, so they cost almost no memory and any new clothing gets
// them for free.
import { BufferAttribute, BufferGeometry } from 'three';
import type { Indices } from './simplify.ts';

/** What detail levels add to a person. */
export interface Levels {
    /** The full version, then the simpler ones. */
    lods: BufferGeometry[];
    /** The simpler ones again, for casting shadows: stage/actor.ts empties their draw range on screen, so they need geometries of their own. */
    shades: BufferGeometry[];
    /** How many triangles each of `lods` has. */
    lodTris: number[];
}

/** The same vertices joined into other triangles. */
function withTriangles(geometry: BufferGeometry, index: BufferAttribute): BufferGeometry {
    const other = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
        other.setAttribute(name, attribute);
    }
    other.setIndex(index);
    return other;
}

export function levelsOf(full: BufferGeometry, simplerIndices: Indices[]): Levels {
    const simpler = simplerIndices.map((indices) => withTriangles(full, new BufferAttribute(indices, 1)));
    const lods = [full, ...simpler];
    return {
        lods,
        shades: simpler.map((level) => withTriangles(level, level.index!)),
        lodTris: lods.map((level) => level.index!.count / 3),
    };
}
