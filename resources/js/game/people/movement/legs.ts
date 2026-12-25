// Measuring someone's legs once, so that their steps can be fitted to them.
import { Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../../shared/vectors.ts';
import type { BoneName, Side } from '../skeleton.ts';
import { limbRotation } from './angles.ts';

export interface Leg {
    /** From the hips bone to the top of the leg. */
    hipOffset: Vector3;
    /** Undo the way the thigh and shin point at rest. */
    thighAtRest: Quaternion;
    shinAtRest: Quaternion;
}

export interface Legs extends Record<Side, Leg> {
    /** The heights of the hips bone, the tops of the legs, and the ankles, and how far forward the hips bone is. */
    hipsHeight: number;
    hipsForward: number;
    legTop: number;
    ankleHeight: number;
    /** The lengths of each part, and both together. */
    thigh: number;
    shin: number;
    reach: number;
}

export function measureLegs(joints: Record<BoneName, Vec3>): Legs {
    const at = (bone: BoneName) => new Vector3(...joints[bone]);
    const forward = new Vector3(0, 0, 1);
    const legOf = (side: Side): Leg & { thigh: number; shin: number } => {
        const hip = at(`thigh${side}`);
        const knee = at(`shin${side}`);
        const ankle = at(`foot${side}`);
        return {
            hipOffset: hip.clone().sub(at('hips')),
            thighAtRest: limbRotation(knee.clone().sub(hip), forward, new Quaternion()).invert(),
            shinAtRest: limbRotation(ankle.clone().sub(knee), forward, new Quaternion()).invert(),
            thigh: hip.distanceTo(knee),
            shin: knee.distanceTo(ankle),
        };
    };
    const left = legOf('L');
    const right = legOf('R');
    return {
        L: left,
        R: right,
        hipsHeight: joints.hips[1],
        hipsForward: joints.hips[2],
        legTop: joints.thighL[1],
        ankleHeight: joints.footL[1],
        thigh: right.thigh,
        shin: right.shin,
        reach: right.thigh + right.shin,
    };
}
