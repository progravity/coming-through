// One person's landmarks, measured on top of their clothes, for their hands to find.
import { Quaternion, Vector3 } from 'three';
import { add, scale, type Vec3 } from '../../shared/vectors.ts';
import type { SideSign } from '../body.ts';
import { type BoneName, type Side, SIDES } from '../skeleton.ts';
import { drape } from '../upper.ts';
import { OUTERS, TOPS } from '../wardrobe.ts';
import { handRotation, limbRotation } from './angles.ts';
import type { BuiltPerson } from './walker.ts';

export interface ArmGuide {
    /** Undo the way each part points at rest. */
    upperArmAtRest: Quaternion;
    forearmAtRest: Quaternion;
    handAtRest: Quaternion;
    /** Along the forearm. */
    axis: Vector3;
}

export interface BodyGuide extends Record<Side, ArmGuide> {
    /** The person's own height for a height on the common figure. */
    heightOf(y: number): number;
    /** The height of the chin. */
    chin: number;
    hoodie: boolean;
    /** How far out a backpack's straps are. */
    strapX: number;
    /** Inside a trouser pocket. */
    pocket(side: SideSign): Vec3;
    /** On the clothes at an angle round from the front and a height, and `out` meters off them. */
    beside(side: SideSign, angle: number, y: number, out: number): Vec3;
    /** How far forward the clothes are at the front, or at an angle round from it. */
    front(y: number, angle?: number): number;
    /** The lengths of the upper arm and forearm. */
    upperArm: number;
    forearm: number;
}

/** Hands stay this far off the clothes, in meters. */
const CLEAR = 0.008;

export function guideTo({ B: body, bp: joints, o: recipe }: BuiltPerson): BodyGuide {
    const garment = OUTERS[recipe.outer] || TOPS[recipe.top];
    const ease = garment.ease + CLEAR;
    const cloth = drape(body, garment.fall);
    const onClothes = (angle: number, y: number, out: number) => body.place(body.torso(angle, y, ease + out, cloth(y)));
    const between = (from: BoneName, to: BoneName) => add(joints[to], joints[from], -1);
    const lengthOf = (from: BoneName, to: BoneName) => Math.hypot(...between(from, to));
    const forward = new Vector3(0, 0, 1);
    const turn = body.twist(0.53);

    const armGuide = ([name, side]: readonly [Side, SideSign]): ArmGuide => {
        const upperArm = new Vector3(...between(`upperArm${name}`, `forearm${name}`)).normalize();
        const forearm = new Vector3(...between(`forearm${name}`, `hand${name}`)).normalize();
        const palm = add(scale(body.armIn(side), Math.cos(turn)), [0, 0, 1], -Math.sin(turn));
        return {
            upperArmAtRest: limbRotation(upperArm, forward, new Quaternion()).invert(),
            forearmAtRest: limbRotation(forearm, forward, new Quaternion()).invert(),
            handAtRest: handRotation(new Vector3(...body.armDir(side)), new Vector3(...palm), new Quaternion()).invert(),
            axis: forearm,
        };
    };
    return {
        L: armGuide(SIDES[0]),
        R: armGuide(SIDES[1]),
        heightOf: (y) => body.place([0, y, 0])[1],
        chin: body.headAt[1],
        hoodie: recipe.outer === 'hoodie',
        strapX: body.type.shoulder * 0.5 * body.wide,
        pocket: (side) => body.place(body.torso(side * 1.0, 0.955, -0.03)),
        beside: (side, angle, y, out) => onClothes(side * angle, y, out),
        front: (y, angle = 0) => onClothes(angle, y, 0)[2],
        upperArm: lengthOf('upperArmL', 'forearmL'),
        forearm: lengthOf('forearmL', 'handL'),
    };
}
