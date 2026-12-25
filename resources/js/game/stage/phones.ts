// The phones in people's hands, drawn together in one go.
import { BoxGeometry, BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, type Scene, Vector3 } from 'three';
import type { SideSign } from '../people/body.ts';
import { BONE_INDEX } from '../people/skeleton.ts';
import { add, cross, scale, type Vec3 } from '../shared/vectors.ts';
import type { Actor } from './actor.ts';
import { MOST_PEOPLE } from './blob-shadows.ts';

const { abs, cos, sin } = Math;

const CASE_COLOR = 0.13;
const SCREEN_COLOR = [0.62, 0.86, 0.95];
/** The corners of the side that's the screen. */
const SCREEN_CORNERS = { from: 16, to: 20 };
/** Further off than this level, nobody can tell. */
const FARTHEST_LEVEL = 2;
/** `prop` for one held up in both hands. */
const IN_BOTH = 2;

export class Phones {
    private readonly mesh: InstancedMesh;
    /** Where a phone is, in its holder's own space. */
    private readonly held = new Matrix4();
    private readonly matrix = new Matrix4();
    private readonly a = new Vector3();
    private readonly b = new Vector3();
    private readonly c = new Vector3();
    private readonly middle = new Vector3();
    private readonly up = new Vector3();

    constructor(scene: Scene) {
        this.mesh = new InstancedMesh(makePhone(), new MeshBasicMaterial({ vertexColors: true }), MOST_PEOPLE);
        this.mesh.count = 0;
        this.mesh.frustumCulled = false;
        scene.add(this.mesh);
    }

    place(actors: readonly Actor[]): void {
        const { held, matrix, mesh } = this;
        let count = 0;
        for (const actor of actors) {
            if (!actor.prop || !actor.seen || actor.lod > FARTHEST_LEVEL) { continue; }
            actor.mesh.updateMatrix();
            if (abs(actor.prop) === IN_BOTH) {
                this.holdInBoth(actor);
            } else {
                this.holdInOne(actor, actor.prop > 0 ? 1 : -1);
            }
            mesh.setMatrixAt(count, matrix.multiplyMatrices(actor.mesh.matrix, held));
            count++;
        }
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
    }

    /** Sideways between the fingers of both hands, for a picture. */
    private holdInBoth({ bones }: Actor): void {
        const { a, b, c, held, middle, up } = this;
        const left = a.setFromMatrixPosition(bones[BONE_INDEX.fingersL].matrixWorld);
        const right = b.setFromMatrixPosition(bones[BONE_INDEX.fingersR].matrixWorld);
        middle.copy(left).add(right).multiplyScalar(0.5);
        const across = left.sub(right).normalize();
        const back = c.set(0, 0, -1).addScaledVector(across, across.z).normalize();
        up.crossVectors(across, back);
        held.makeBasis(up, across, back).setPosition(middle.x, middle.y - 0.012, middle.z + 0.004);
    }

    /** Along the palm. */
    private holdInOne({ body: { B: body }, bones }: Actor, side: SideSign): void {
        const { a, b, c, held, matrix } = this;
        const turn = body.twist(0.53);
        const palm = add(scale(body.armIn(side), cos(turn)), [0, 0, 1], -sin(turn));
        const along = body.armDir(side);
        const across = cross(along, palm);
        const position: Vec3 = add(add([0, 0, 0], along, 0.1), palm, 0.03);
        matrix.makeBasis(a.set(...across), b.set(...along), c.set(...palm)).setPosition(...position);
        held.multiplyMatrices(bones[BONE_INDEX[side > 0 ? 'handL' : 'handR']].matrixWorld, matrix);
    }
}

function makePhone(): BoxGeometry {
    const phone = new BoxGeometry(0.074, 0.15, 0.0085);
    const colors = new Float32Array(phone.attributes.position.count * 3).fill(CASE_COLOR);
    for (let i = SCREEN_CORNERS.from; i < SCREEN_CORNERS.to; i++) { colors.set(SCREEN_COLOR, i * 3); }
    phone.setAttribute('color', new BufferAttribute(colors, 3));
    return phone;
}
