// Draws the pieces of an object that move by themselves, such as the cars of a ride. All copies of a piece are one draw.
import { type BufferGeometry, Color, InstancedMesh, type Material, Object3D } from 'three';
import type { MovingPart } from './park-object.ts';
import { ShapeKit } from './shape-kit.ts';

export interface MovingCopies {
    /** The copies, and their shadows if they have any. */
    meshes: InstancedMesh[];
    copies: number;
    /** Puts every copy where it is at a time in seconds. */
    move(time: number): void;
}

interface CopiesLook {
    material: Material;
    shadow?: Material;
    /** Draws the simpler version, or draws it for the shadow only. */
    simple?: 'all' | 'shadow';
}

function buildPart(part: MovingPart, simple: boolean): BufferGeometry {
    const kit = new ShapeKit(simple);
    part.build(kit);
    return kit.toGeometry();
}

export function makeMovingCopies(part: MovingPart, { material, shadow, simple }: CopiesLook): MovingCopies {
    const { copies, colors } = part;
    const simpler = simple ? buildPart(part, true) : null;
    const geometry = simpler && simple === 'all' ? simpler : buildPart(part, false);
    const mesh = new InstancedMesh(geometry, material, copies);
    const meshes = [mesh];
    if (shadow) {
        const shadows = new InstancedMesh(simpler ?? geometry, shadow, copies);
        // they are always in the same places
        shadows.instanceMatrix = mesh.instanceMatrix;
        shadows.renderOrder = 1;
        meshes.push(shadows);
    }
    const color = new Color();
    for (let i = 0; i < copies; i++) {
        mesh.setColorAt(i, color.set(colors[i % colors.length]));
    }
    // three.js doesn't know where the copies have moved to, so it can't tell when they're out of view
    for (const each of meshes) { each.frustumCulled = false; }

    const copy = new Object3D();
    const move = (time: number) => {
        for (let i = 0; i < copies; i++) {
            copy.position.set(0, 0, 0);
            copy.rotation.set(0, 0, 0);
            copy.scale.set(1, 1, 1);
            part.place(i, time, copy);
            copy.updateMatrix();
            mesh.setMatrixAt(i, copy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
    };
    return { meshes, copies, move };
}
