// The rotations that put limbs and hands along a direction.
import { Matrix4, Vector3, type Quaternion } from 'three';

// Kept between calls only to save making new ones every frame.
const across = new Vector3();
const up = new Vector3();
const forward = new Vector3();
const basis = new Matrix4();

/** The rotation of a limb that points along `direction`, with its front as near `front` as it can be. Limbs point down at rest. */
export function limbRotation(direction: Vector3, front: Vector3, out: Quaternion): Quaternion {
    up.copy(direction).multiplyScalar(-1).normalize();
    across.crossVectors(up, front).normalize();
    forward.crossVectors(across, up);
    return out.setFromRotationMatrix(basis.makeBasis(across, up, forward));
}

/** The rotation of a hand whose fingers point along `fingers`, with its palm facing as near `palm` as it can. */
export function handRotation(fingers: Vector3, palm: Vector3, out: Quaternion): Quaternion {
    up.copy(fingers).normalize();
    forward.copy(palm);
    forward.addScaledVector(up, -up.dot(forward)).normalize();
    across.crossVectors(up, forward);
    return out.setFromRotationMatrix(basis.makeBasis(across, up, forward));
}
