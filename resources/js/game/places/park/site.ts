// The park while it's being built: everything along the path, gathered into sections.
import { ShapeKit } from '../shape-kit.ts';
import { SECTION, SECTIONS, type Side, withinStretch } from './stretch.ts';
import type { Walkable } from './walkable.ts';

/** Which triangles something is made of, from the first corner up to the last. */
export interface Corners {
    full: [number, number];
    simple: [number, number];
}

/** One side of the path for the length of a section, in full and in a simpler version. */
export interface SectionShapes {
    full: ShapeKit;
    simple: ShapeKit;
    /** The middle of the section. */
    z: number;
    /** What reduced scenery leaves out. */
    optional: Corners[];
}

/** One object as it was put in the park. The tests use these. */
export interface PlacedObject {
    name: string;
    shape: ShapeKit;
    x: number;
    z: number;
    turn: number;
}

interface Spot {
    side: Side;
    along: number;
    x: number;
    turn: number;
    /** Reduced scenery leaves it out. */
    optional?: boolean;
}

export class Site {
    readonly sections: SectionShapes[] = Array.from({ length: SECTIONS * 2 }, (_, i) => ({
        full: new ShapeKit(),
        simple: new ShapeKit(true),
        z: -(Math.floor(i / 2) * SECTION + SECTION / 2),
        optional: [],
    }));
    readonly walkable: Walkable;
    private readonly onPlaced?: (object: PlacedObject) => void;

    constructor(walkable: Walkable, onPlaced?: (object: PlacedObject) => void) {
        this.walkable = walkable;
        this.onPlaced = onPlaced;
    }

    /** Builds something, in full and simpler, and puts it in the park. `build` runs twice and must do the same both times. */
    place(name: string, { side, along, x, turn, optional }: Spot, build: (kit: ShapeKit) => void): void {
        const at = withinStretch(along);
        const row = Math.floor(at / SECTION);
        const section = this.sections[row * 2 + (side > 0 ? 1 : 0)];
        const z = -(at - (row * SECTION + SECTION / 2));
        const before = { full: section.full.cornerCount, simple: section.simple.cornerCount };
        const full = new ShapeKit();
        build(full);
        this.onPlaced?.({ name, shape: full, x, z: -at, turn });
        section.full.append(full, x, z, turn);
        const simple = new ShapeKit(true);
        build(simple);
        section.simple.append(simple, x, z, turn);
        if (optional) {
            section.optional.push({ full: [before.full, section.full.cornerCount], simple: [before.simple, section.simple.cornerCount] });
        }
    }
}
