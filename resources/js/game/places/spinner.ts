// The part of a cart that spins: the pinwheel on its roof.
import { Mesh } from 'three';
import type { Cart } from './carts/cart.ts';
import type { ParkMaterials } from './materials.ts';
import { ShapeKit } from './shape-kit.ts';

export function makeSpinner(spinner: NonNullable<Cart['spinner']>, material: ParkMaterials['near']): Mesh {
    const kit = new ShapeKit();
    spinner.build(kit);
    return new Mesh(kit.toGeometry(), material);
}
