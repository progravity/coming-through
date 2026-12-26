// A finished shape as three.js wants it.
import { BufferAttribute, BufferGeometry } from 'three';
import type { PersonShape } from './person-mesh.ts';

export function geometryOf({ positions, normals, uvs, boneIndices, boneWeights, indices }: PersonShape): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    geometry.setAttribute('skinIndex', new BufferAttribute(boneIndices, 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(boneWeights, 4));
    geometry.setIndex(new BufferAttribute(indices, 1));
    return geometry;
}
