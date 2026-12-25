// One object on its own, for the Places view.
import { Box3, type Group, Mesh } from 'three';
import { rng } from '../shared/seeded-random.ts';
import type { Cart } from './carts/cart.ts';
import { COLLECTIONS } from './catalog.ts';
import { makeLevels } from './levels.ts';
import type { ParkMaterials } from './materials.ts';
import { makeMovingCopies } from './moving-copies.ts';
import type { ParkObject } from './park-object.ts';
import { ShapeKit } from './shape-kit.ts';

export interface Showcase {
    group: Group;
    /** The room it needs, with everything that moves. */
    box: Box3;
    triangles: number;
    move(time: number): void;
}

const findObject = (name: string): ParkObject & Pick<Cart, 'spinner'> => {
    for (const { objects } of COLLECTIONS) {
        if (name in objects) { return objects[name]; }
    }
    throw new Error(`There is no ${name} in the park.`);
};

/** The same seed gives the same colors. */
export function makeShowcase(name: string, seed: number, { near, studioShadow }: ParkMaterials): Showcase {
    const object = findObject(name);
    const kit = new ShapeKit();
    object.build(kit, rng(seed));
    const geometry = kit.toGeometry();
    const { group } = makeLevels(geometry, { material: near, shadow: studioShadow });
    let triangles = geometry.index!.count / 3;
    const moves: ((time: number) => void)[] = [];
    for (const part of object.moving ?? []) {
        const { meshes, copies, move } = makeMovingCopies(part, { material: near, shadow: studioShadow });
        group.add(...meshes);
        triangles += meshes[0].geometry.index!.count / 3 * copies;
        moves.push(move);
    }
    const { spinner } = object;
    if (spinner) {
        const mesh = makeSpinner(spinner, near);
        mesh.position.set(0, spinner.y, spinner.z);
        group.add(mesh);
        moves.push((time) => { mesh.rotation.z = -time * spinner.speed; });
    }

    const box = new Box3().copy(geometry.boundingBox!);
    const { radius, height } = object.reach ?? {};
    if (radius) {
        box.min.x = -radius;
        box.min.z = -radius;
        box.max.x = radius;
        box.max.z = radius;
    }
    if (height) {
        box.max.y = height;
    }
    return { group, box, triangles, move: (time) => moves.forEach((move) => move(time)) };
}

export function makeSpinner(spinner: NonNullable<Cart['spinner']>, material: ParkMaterials['near']): Mesh {
    const kit = new ShapeKit();
    spinner.build(kit);
    return new Mesh(kit.toGeometry(), material);
}
