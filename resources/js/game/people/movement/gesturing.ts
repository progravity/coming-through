// Putting gestures on the arms. They ease in and out of them over the swinging walk.
import { type Bone, type Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, wrapAngle } from '../../shared/math.ts';
import { add } from '../../shared/vectors.ts';
import { BONE_INDEX, type BoneName, PARENT, type Side, SIDES } from '../skeleton.ts';
import { handRotation, limbRotation } from './angles.ts';
import { type BodyGuide, guideTo } from './body-guide.ts';
import { type Gesture, type GestureName, GESTURES, type HeldGesture } from './gestures.ts';
import { easing } from './spring.ts';
import type { Walker } from './walker.ts';

const { abs, atan2, cos, max, sin, sqrt } = Math;

/** What each arm does. Without a gesture it swings. */
export type Arms = Partial<Record<Side, GestureName | null>>;

/** How far one arm is into its gesture. */
export interface Hold {
    /** 0 is swinging, 1 fully in the gesture, and how fast that's changing. */
    w: number;
    v: number;
    /** The gesture it's in, or on its way out of. */
    gesture: GestureName | null;
    /** The turns of its four joints, easing toward the gesture's. They're null while the arm swings. */
    turns: Quaternion[] | null;
}

export const newHold = (): Hold => ({ w: 0, v: 0, gesture: null, turns: null });

/** Below this an arm only swings. */
const BARELY = 0.004;
/** How strongly an arm is drawn into and out of a gesture, and how much that's held back. */
const DRAW = { pull: 42, drag: 12.5 };
/** How quickly the joints follow, and once the arm is there and has nothing to move for. */
const FOLLOW = 8.5;
const HOLD_STILL = 60;
/** The share of turning the palm over that happens along the forearm, not at the wrist alone. */
const FOREARM_SHARE = 0.55;
/** How high someone points, in radians. */
const POINT_UP = 0.16;

/** The bones the arms hang from, parents first. */
const TRUNK: BoneName[] = ['root', 'hips', 'spine', 'chest', 'neck', 'head'];

// Kept between calls only to save making new ones every frame.
const from = new Quaternion();
const shoulder = new Vector3();
const toWrist = new Vector3();
const fingers = new Vector3();
const palm = new Vector3();
const outward = new Vector3();
const upperArmLine = new Vector3();
const forearmLine = new Vector3();
const front = new Vector3();
const upperArmTurn = new Quaternion();
const forearmTurn = new Quaternion();
const handTurn = new Quaternion();
const between = new Quaternion();
const part = new Quaternion();
/** The turns the gesture wants: upper arm, forearm, hand and fingers. */
const wanted = [new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion()];

/** Works out where one bone is in the person's own space. Its parent must be worked out already. */
function locate(bones: Bone[], name: BoneName): Matrix4 {
    const bone = bones[BONE_INDEX[name]];
    const parent = PARENT[name as keyof typeof PARENT];
    bone.updateMatrix();
    if (parent) {
        bone.matrixWorld.multiplyMatrices(bones[BONE_INDEX[parent]].matrixWorld, bone.matrix);
    } else {
        bone.matrixWorld.copy(bone.matrix);
    }
    return bone.matrixWorld;
}

export function applyGestures(walker: Walker, dt: number, time: number): void {
    const { act, bones, hold } = walker;
    walker.prop = 0;
    if (!act?.L && !act?.R && hold.L.w <= BARELY && hold.R.w <= BARELY) { return; }
    walker.guide ??= guideTo(walker.body);
    for (const name of TRUNK) {
        locate(bones, name);
    }
    for (const [name, side] of SIDES) {
        const wantedGesture = act?.[name] ?? null;
        if (!easeHold(hold[name], wantedGesture, dt)) { continue; }
        const gesture = GESTURES[hold[name].gesture!];
        solveArm(walker, walker.guide, gesture, name, side, time);
        moveJoints(walker, gesture, name, dt);
        if (gesture.prop && wantedGesture && hold[name].w > 0.45) {
            walker.prop = gesture.prop === 2 ? 2 : side;
        }
    }
}

/** Draws an arm into the gesture it's asked for, or back out of its last one. Returns false once it only swings. */
function easeHold(hold: Hold, wantedGesture: GestureName | null, dt: number): boolean {
    if (wantedGesture) {
        hold.gesture = wantedGesture;
    }
    hold.v += (((wantedGesture ? 1 : 0) - hold.w) * DRAW.pull - hold.v * DRAW.drag) * dt;
    hold.w = clamp(hold.w + hold.v * dt);
    if (hold.w < BARELY && !wantedGesture) {
        hold.turns = null;
        hold.v = 0;
        return false;
    }
    return true;
}

/** Works out the turns that put the wrist where the gesture wants it, into `wanted`. */
function solveArm(walker: Walker, guide: BodyGuide, gesture: Gesture, name: Side, side: 1 | -1, time: number): void {
    const { bones, grip } = walker;
    const collarbone = locate(bones, `clav${name}`);
    shoulder.copy(bones[BONE_INDEX[`upperArm${name}`]].position).applyMatrix4(collarbone);
    // from the bone the gesture moves with, or nothing when it points into the distance
    from.identity();
    if (gesture.far) {
        reachOut(walker, guide, side);
    } else {
        reachTo(walker, guide, gesture, side, time);
        from.setFromRotationMatrix(bones[BONE_INDEX[gesture.on]].matrixWorld);
    }
    outward.set(...gesture.elbow(side)).applyQuaternion(from);
    fingers.applyQuaternion(from);
    palm.set(...gesture.palm(side)).applyQuaternion(from);

    const { upperArm, forearm } = guide;
    toWrist.sub(shoulder);
    const length = clamp(toWrist.length(), abs(upperArm - forearm) + 0.02, (upperArm + forearm) * 0.995);
    toWrist.normalize();
    const along = (upperArm ** 2 - forearm ** 2 + length * length) / (2 * length);
    const out = sqrt(max(0, upperArm ** 2 - along * along));
    outward.addScaledVector(toWrist, -outward.dot(toWrist)).normalize();
    upperArmLine.copy(toWrist).multiplyScalar(along).addScaledVector(outward, out);
    forearmLine.copy(toWrist).multiplyScalar(length).sub(upperArmLine);
    front.copy(outward).negate();

    const rest = guide[name];
    limbRotation(upperArmLine, front, upperArmTurn).multiply(rest.upperArmAtRest);
    limbRotation(forearmLine, front, forearmTurn).multiply(rest.forearmAtRest);
    handRotation(fingers, palm, handTurn).multiply(rest.handAtRest);
    turnForearm(rest.axis);

    wanted[0].setFromRotationMatrix(collarbone).invert().multiply(upperArmTurn);
    wanted[1].copy(upperArmTurn).invert().multiply(forearmTurn);
    wanted[2].copy(forearmTurn).invert().multiply(handTurn);
    wanted[3].setFromAxisAngle(grip[name], gesture.curl + 0.03 * sin(time * 1.7 + side));
}

/** Aims an arm at whatever is being pointed at. */
function reachOut({ pointYaw }: Walker, { upperArm, forearm }: BodyGuide, side: 1 | -1): void {
    const yaw = pointYaw ?? side * 0.4;
    fingers.set(sin(yaw) * cos(POINT_UP), sin(POINT_UP), cos(yaw) * cos(POINT_UP));
    toWrist.copy(fingers).multiplyScalar((upperArm + forearm) * 0.975);
    toWrist.addVectors(shoulder, toWrist);
}

/** Finds where on the body the wrist goes. */
function reachTo({ body, bones, style }: Walker, guide: BodyGuide, gesture: HeldGesture, side: 1 | -1, time: number): void {
    const { on, at, fingers: point, move } = gesture;
    const place = add(at(guide, side), body.bp[on], -1);
    toWrist.set(...(add(place, move ? move(time + style.seed, side) : [0, 0, 0])));
    toWrist.applyMatrix4(bones[BONE_INDEX[on]].matrixWorld);
    fingers.set(...point(side, guide));
}

/** Turning the palm over happens along the forearm, not at the wrist alone. */
function turnForearm(axis: Vector3): void {
    between.copy(forearmTurn).invert().multiply(handTurn);
    const twist = 2 * atan2(between.x * axis.x + between.y * axis.y + between.z * axis.z, between.w);
    forearmTurn.multiply(part.setFromAxisAngle(axis, wrapAngle(twist) * FOREARM_SHARE));
}

/** Eases the joints toward the gesture, and mixes that into the swing by how far the arm is in it. */
function moveJoints({ bones, hold: holds }: Walker, gesture: Gesture, name: Side, dt: number): void {
    const hold = holds[name];
    const joints = [
        bones[BONE_INDEX[`upperArm${name}`]],
        bones[BONE_INDEX[`forearm${name}`]],
        bones[BONE_INDEX[`hand${name}`]],
        bones[BONE_INDEX[`fingers${name}`]],
    ];
    hold.turns ??= joints.map(({ quaternion }) => quaternion.clone());
    const follow = easing(FOLLOW, dt);
    const settled = hold.w > 0.97 && (gesture.far || !gesture.move);
    const share = settled ? max(follow, easing(HOLD_STILL, dt) * 0.5) : follow;
    hold.turns.forEach((turn, i) => {
        turn.slerp(wanted[i], share);
        joints[i].quaternion.slerp(turn, hold.w);
    });
}
