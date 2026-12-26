// Knees and ankles, fitted between the hips and the feet. A planted heel comes up early if the leg runs out of length.
import { type Bone, Euler, Quaternion, Vector3 } from 'three';
import { clamp, smoothstep, wrapAngle } from '../../shared/math.ts';
import { BONE_INDEX, type Side } from '../skeleton.ts';
import { limbRotation } from './angles.ts';
import type { Foot, Motion } from './motion.ts';
import { easing } from './spring.ts';
import { type Ankle, tiltAnkle } from './tilt.ts';
import type { Walker } from './walker.ts';

const { abs, cos, exp, hypot, max, min, sin, sqrt } = Math;

/** The share of a leg's length it can use while standing on it. The rest keeps the knee from locking. */
const STANDING_REACH = 0.9965;
/** The most a heel comes up to make up for that, in radians. */
const HIGHEST_HEEL = 1.1;
/** How soon a leg eases as it nears its full length, in meters. */
const SOFT_REACH = 0.012;
/** How much sooner in the air while changing to or from a run, when a foot can be left so far behind that the knee would snap. */
const CHANGING_SOFTER = 0.09;
/** How fast a planted foot tilts, in radians a second. It comes down faster than it goes up. */
const TILT_SPEED = { crowd: 13.5, player: 17, down: 1.6, running: 15 };

// Kept between calls only to save making new ones every frame.
const ankle: Ankle = { y: 0, z: 0 };
const hip = new Vector3();
const toAnkle = new Vector3();
const kneeward = new Vector3();
const kneeSide = new Vector3();
const kneeAxis = new Vector3();
const shinFront = new Vector3();
const thighLine = new Vector3();
const shinLine = new Vector3();
const thighTurn = new Quaternion();
const shinTurn = new Quaternion();
const footTurn = new Quaternion();
const undo = new Quaternion();
const footAngles = new Euler();

export function poseLeg(walker: Walker, motion: Motion, hips: Bone, name: Side): void {
    const { bones, legs } = walker;
    const { thigh, shin, reach } = legs;
    const foot = motion.feet[name];
    const leg = legs[name];
    const { running } = motion.now;
    hip.copy(leg.hipOffset).applyQuaternion(hips.quaternion).add(hips.position);

    let yaw = foot.airYaw;
    if (foot.planted) {
        yaw = foot.yaw;
        tiltFoot(walker, motion, foot);
        const { x, z } = foot.local;
        tiltAnkle(foot.pitch, legs.ankleHeight, ankle, foot.tip);
        toAnkle.set(x + ankle.z * sin(yaw - motion.facing), ankle.y, z + ankle.z * cos(yaw - motion.facing));
        foot.toe = -(max(0, foot.pitch) - foot.tip);
        if (running > 0) { followAnkle(foot, toAnkle, motion.now.dt); }
    } else {
        toAnkle.set(foot.local.x, foot.airHeight, foot.local.z);
    }
    toAnkle.sub(hip);
    const full = toAnkle.length();
    const soft = foot.planted ? SOFT_REACH : SOFT_REACH + CHANGING_SOFTER * 4 * running * (1 - running) * smoothstep(0, 0.3, foot.swing) * (1 - smoothstep(0.55, 0.9, foot.swing));
    const limit = reach - 0.0008 - soft;
    const length = full < limit ? full : limit + soft * (1 - exp((limit - full) / soft));
    toAnkle.normalize();

    // the knee points between the foot and the hips
    const footYaw = wrapAngle(yaw - motion.facing);
    const kneeYaw = footYaw * 0.55 + motion.hipTwist.x * 0.45;
    kneeward.set(sin(kneeYaw) + foot.side * 0.02, 0, cos(kneeYaw)).normalize();
    const along = (thigh ** 2 - shin ** 2 + length * length) / (2 * length);
    const out = sqrt(max(0, thigh ** 2 - along * along));
    kneeSide.copy(kneeward).addScaledVector(toAnkle, -kneeward.dot(toAnkle)).normalize();
    thighLine.copy(toAnkle).multiplyScalar(along).addScaledVector(kneeSide, out);
    shinLine.copy(toAnkle).multiplyScalar(length).sub(thighLine);

    limbRotation(thighLine, kneeward, thighTurn).multiply(leg.thighAtRest);
    shinFront.copy(kneeward);
    if (running > 0) {
        // a runner's shin folds up until it points straight back, where only the knee's own hinge says which way is forward
        kneeAxis.crossVectors(kneeward, thighLine).normalize();
        shinFront.lerp(kneeSide.crossVectors(shinLine, kneeAxis).normalize(), running);
    }
    limbRotation(shinLine, shinFront, shinTurn).multiply(leg.shinAtRest);
    footTurn.setFromEuler(footAngles.set(foot.pitch, footYaw, 0, 'YXZ'));
    bones[BONE_INDEX[`thigh${name}`]].quaternion.copy(undo.copy(hips.quaternion).invert().multiply(thighTurn));
    bones[BONE_INDEX[`shin${name}`]].quaternion.copy(undo.copy(thighTurn).invert().multiply(shinTurn));
    bones[BONE_INDEX[`foot${name}`]].quaternion.copy(undo.copy(shinTurn).invert().multiply(footTurn));
    bones[BONE_INDEX[`toe${name}`]].rotation.x = foot.toe;
}

/** Notes how a runner's planted ankle is moving, so that it can go on the same way as it leaves the ground. */
function followAnkle({ ankle: now }: Foot, { y, z }: Vector3, dt: number): void {
    if (dt > 0) {
        now.aheadSpeed = (z - now.ahead) / dt;
        now.upSpeed = (y - now.height) / dt;
    }
    now.ahead = z;
    now.height = y;
}

/** Eases a planted foot toward the tilt it should have. */
function tiltFoot({ brisk, legs }: Walker, motion: Motion, foot: Foot): void {
    const { dt, effort, running, sideways, turningFar } = motion.now;
    const { standing } = motion;
    let wanted = foot.wantedPitch;
    if (!standing || abs(foot.pitch) > 0.001) {
        const longest = legs.reach * STANDING_REACH;
        // by the time a runner's leg is stretched, their heel is higher than that anyway
        const alreadyUp = running > 0 && wanted > HIGHEST_HEEL * 0.7;
        if (foot.stance > 0.3 && !alreadyUp && legLength(legs.ankleHeight, motion, foot, max(0, wanted)) > longest) {
            wanted = raiseHeel(legs.ankleHeight, motion, foot, max(0, wanted), longest);
        }
        if (!standing) {
            const push = 0.4 * (1 - running) * min(1, effort) * (1 - 0.85 * max(sideways, turningFar));
            wanted += push * smoothstep(0.76, 1, foot.stance) ** 1.5;
        }
    }
    const most = ((brisk ? TILT_SPEED.player : TILT_SPEED.crowd) + TILT_SPEED.running * running) * dt;
    foot.pitch += clamp((wanted - foot.pitch) * easing(standing ? 10 : 60 + 1500 * running, dt), -most * TILT_SPEED.down, most);
}

/** How long the leg would have to be with its foot tilted this much. */
function legLength(ankleHeight: number, { facing }: Motion, { local, tip, yaw }: Foot, pitch: number): number {
    tiltAnkle(pitch, ankleHeight, ankle, tip);
    return hypot(
        local.x + ankle.z * sin(yaw - facing) - hip.x,
        local.z + ankle.z * cos(yaw - facing) - hip.z,
        ankle.y - hip.y,
    );
}

/** The least tilt that lets the leg reach, found by halving the range twelve times. */
function raiseHeel(ankleHeight: number, motion: Motion, foot: Foot, from: number, longest: number): number {
    let low = from;
    let high = HIGHEST_HEEL;
    for (let i = 0; i < 12; i++) {
        const middle = (low + high) / 2;
        if (legLength(ankleHeight, motion, foot, middle) > longest) {
            low = middle;
        } else {
            high = middle;
        }
    }
    return high;
}
