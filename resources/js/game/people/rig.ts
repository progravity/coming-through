// Hanging a built person on bones, ready to be posed.
import { Bone, Matrix4, Skeleton, SkinnedMesh, Sphere, Vector3, type BufferGeometry, type Material } from 'three';
import { add, cross, norm, scale, type Vec3 } from '../shared/vectors.ts';
import type { Body, SideSign } from './body.ts';
import type { Person } from './person.ts';
import { BONE_INDEX, BONES, PARENT, type Side } from './skeleton.ts';

/** A skeleton that is only worked out again after `dirty` is set, because a standing or distant person's pose rarely changes. */
export class PosedSkeleton extends Skeleton {
    dirty = true;

    override update(): void {
        if (this.dirty) {
            this.dirty = false;
            super.update();
        }
    }
}

export interface Rig {
    mesh: SkinnedMesh;
    /** The dark outline, hidden until it's asked for. */
    ink: SkinnedMesh;
    /** In the order of BONES. */
    bones: Bone[];
    /** Across each palm, for what the hand holds. */
    grip: Record<Side, Vector3>;
}

export function makeRig({ geo, mat, bp, B }: Pick<Person, 'geo' | 'mat' | 'bp' | 'B'>, inkMaterial: Material): Rig {
    const bones = makeBones(bp);
    const skeleton = new PosedSkeleton(bones);
    const mesh = skinnedMesh(geo, mat, skeleton);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const ink = skinnedMesh(geo, inkMaterial, skeleton);
    ink.visible = false;
    mesh.add(ink);
    const around = new Sphere(new Vector3(0, 0.9, 0), 1.3);
    mesh.boundingSphere = around;
    ink.boundingSphere = around;
    return { mesh, ink, bones, grip: { L: gripOf(B, 1), R: gripOf(B, -1) } };
}

function makeBones(joints: Person['bp']): Bone[] {
    const bones = BONES.map((name) => {
        const bone = new Bone();
        bone.name = name;
        return bone;
    });
    BONES.forEach((name, i) => {
        const parent = PARENT[name];
        bones[i].position.set(...add(joints[name], parent ? joints[parent] : [0, 0, 0], -1));
        if (parent) {
            bones[BONE_INDEX[parent]].add(bones[i]);
        }
    });
    bones[0].updateMatrixWorld(true);
    return bones;
}

/** The skeleton lives in the person's own space, so walking around the world never touches it. */
function skinnedMesh(geometry: BufferGeometry, material: Material, skeleton: Skeleton): SkinnedMesh {
    const mesh = new SkinnedMesh(geometry, material);
    mesh.bindMode = 'detached';
    mesh.bind(skeleton, new Matrix4());
    mesh.frustumCulled = false; // stage/detail.ts decides who is in view
    return mesh;
}

function gripOf(body: Body, side: SideSign): Vector3 {
    const turn = body.twist(0.53);
    const forward: Vec3 = [0, 0, 1];
    const towardPalm = add(scale(body.armIn(side), Math.cos(turn)), forward, -Math.sin(turn));
    return new Vector3(...norm(cross(body.armDir(side), towardPalm)));
}
