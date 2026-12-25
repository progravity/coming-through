// One object's meshes: in full, in a simpler version for further away, and its shadow.
import { type BufferGeometry, Group, type Material, Mesh } from 'three';

export interface Levels {
    group: Group;
    full: Mesh;
    /** Hidden to begin with. */
    simple: Mesh | null;
    shadow: Mesh | null;
}

interface LevelsLook {
    material: Material;
    simple?: BufferGeometry;
    shadow?: Material;
}

export function makeLevels(geometry: BufferGeometry, { material, simple: simpler, shadow: shadowMaterial }: LevelsLook): Levels {
    const group = new Group();
    const full = new Mesh(geometry, material);
    group.add(full);
    let simple: Mesh | null = null;
    if (simpler) {
        simple = new Mesh(simpler, material);
        simple.visible = false;
        group.add(simple);
    }
    let shadow: Mesh | null = null;
    if (shadowMaterial) {
        // nobody can tell that a shadow is of the simpler version
        shadow = new Mesh(simpler ?? geometry, shadowMaterial);
        shadow.renderOrder = 1;
        group.add(shadow);
    }
    return { group, full, simple, shadow };
}
