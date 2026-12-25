// One body type's shape, as functions: give one a height and a direction and it gives a point on the surface. The skin
// and every garment are cut from these. All of it is on the common 1.75 m figure until `place` stretches it.
import { bump, curve, curves, lerp, signedPower, smoothstep, TAU } from '../shared/math.ts';
import { add, norm, type Vec3 } from '../shared/vectors.ts';
import type { BodyType } from './body-types.ts';
import { SIDES, weigh, type BoneName, type Weights } from './skeleton.ts';

const { sin, cos, abs, max, sign, PI } = Math;

/** Points round the torso, and round an arm or a leg. */
export const TORSO_POINTS = 16;
export const LIMB_POINTS = 10;

// Smoothing draws a ring in a little, the more so the fewer points it has. These make up for it.
const TORSO_ROUNDING = 1.026;
const LIMB_ROUNDING = 1.068;

/** How far the arms hang out from the body while someone is built, in radians. */
const ARM_ANGLE = 0.62;

/** Meters down the arm from the shoulder to the elbow and the wrist. */
const ELBOW = 0.285;
const WRIST = 0.525;

/** The height the legs end and the torso starts, for stretching. */
const HIP_HEIGHT = 0.9;
const COMMON_HEIGHT = 1.75;

/** The torso's outline at one height. `square` is 2 for an oval, and squarer above that. */
export type Outline = [halfWidth: number, front: number, back: number, center: number, square: number];

/** Outlines that take the place of the body's own, by height. null leaves the body's. */
export type Silhouette = (height: number) => Outline | null;

type ArmRadius = readonly [across: number, deep: number];
type LegRadius = readonly [side: number, front: number, back: number];

/** +1 for the person's left and -1 for their right. */
export type SideSign = 1 | -1;

export type Body = ReturnType<typeof makeBody>;

export function makeBody(type: BodyType) {
    const female = type.sex === 'f';
    const [chestWidth, chestFront, chestBack] = type.chest;
    const [waistWidth, waistFront, waistBack] = type.waist;
    const [hipWidth, hipFront, hipBack] = type.hip;

    const outline = curves([
        [0.3, [hipWidth * 0.96, hipFront * 0.95, hipBack * 0.8, 0, 2.2]],
        [0.72, [hipWidth, hipFront * 0.97, hipBack * 0.92, 0, 2.2]],
        [0.86, [hipWidth, hipFront * 0.97, hipBack * 0.98, 0, 2.2]],
        [0.93, [hipWidth, hipFront, hipBack, 0, 2.25]],
        [1.0, [lerp(hipWidth, waistWidth, 0.32), lerp(hipFront, waistFront, 0.5), lerp(hipBack, waistBack, 0.5), 0, 2.3]],
        [female ? 1.095 : 1.075, [waistWidth, waistFront, waistBack, 0, 2.3]],
        [1.16, [lerp(waistWidth, chestWidth, 0.42), lerp(waistFront, chestFront, 0.5), lerp(waistBack, chestBack, 0.45), 0, 2.35]],
        [1.24, [chestWidth * 0.97, chestFront, chestBack * 0.95, 0, 2.45]],
        [1.31, [chestWidth, chestFront * 0.97, chestBack, -0.004, 2.5]],
        [1.38, [chestWidth * 0.95, chestFront * 0.8, chestBack * 0.96, -0.008, 2.5]],
        [1.44, [chestWidth * 0.8, chestFront * 0.58, chestBack * 0.82, -0.01, 2.3]],
    ]);
    const bustHeight = female ? 1.262 : 1.285;

    /** A point on the torso. The angle runs round from the front, toward the person's left. `ease` adds room for cloth. */
    function torso(angle: number, height: number, ease = 0, shape: Outline | null = null): Vec3 {
        const [halfWidth, front, back, center, square] = shape || outline(height);
        const s = sin(angle);
        const c = cos(angle);
        const power = 2 / square;
        const side = sign(s);
        let x = (halfWidth + ease) * TORSO_ROUNDING * signedPower(s, power);
        let z = center + (c > 0 ? front + ease : back + ease) * TORSO_ROUNDING * signedPower(c, power);
        const fromFront = abs(((angle + PI) % TAU + TAU) % TAU - PI);
        z += type.bust * 1.25 * bump(fromFront, 0.47, 0.4) * bump(height, bustHeight, 0.058)
            + type.pecs * bump(fromFront, 0.42, 0.42) * bump(height, bustHeight + 0.01, 0.055);
        x += side * type.bust * 0.3 * bump(fromFront, 0.75, 0.4) * bump(height, bustHeight, 0.055);
        z += type.belly * 1.15 * bump(fromFront, 0, 0.95) * bump(height, 1.045, 0.1);
        x += side * type.belly * 0.35 * bump(fromFront, 1.1, 0.6) * bump(height, 1.03, 0.09);
        z -= type.glutes * 1.3 * bump(fromFront, PI - 0.5, 0.42) * bump(height, 0.915, 0.07);
        if (height > 1.1) {
            z += 0.006 * bump(fromFront, PI, 0.2) * bump(height, 1.25, 0.15); // the hollow of the spine
        }
        return [x, height, z];
    }

    const { shoulder: shoulderWidth, neckSize, armSize, legSize } = type;
    const neckRadius = neckSize * (female ? 0.05 : 0.0555);
    const shoulderLine = curves([
        [0, [0, 1.432, 0.058]], [1, [0.05, 1.44, 0.058]], [2, [0.098, 1.442, 0.044]],
        [3, [shoulderWidth - 0.048, 1.43, 0.036]], [4, [shoulderWidth - 0.04, 1.447, -0.014]], [5, [shoulderWidth - 0.048, 1.436, -0.06]],
        [6, [0.1, 1.456, -0.075]], [7, [0.05, 1.462, -0.08]], [8, [0, 1.46, -0.078]],
    ]);

    /** The shoulder line, from the throat (0) over the left collarbone and shoulder to the back of the neck (8), then round the right side. */
    function shoulder(k: number, ease = 0): Vec3 {
        const along = k > 8 ? 16 - k : k;
        const point = shoulderLine(along) as Vec3;
        point[1] += (neckSize - 1) * 0.02 * bump(along, 4.2, 2.2);
        point[0] *= k > 8 ? -1 : 1;
        if (!ease) { return point; }
        return add(point, norm([point[0] * 0.5, 0.1, (point[2] + 0.01) * 1.1]), ease);
    }

    function neckRing(angle: number, height: number, radius: number, center: number, tilt = 0, ease = 0): Vec3 {
        const c = cos(angle);
        const s = sin(angle);
        return [(radius + ease) * s * TORSO_ROUNDING * 1.02, height - c * tilt, center + (radius + ease) * c * TORSO_ROUNDING];
    }

    /** Where the neck meets the shoulders, and collars sit. */
    const neckBase = (angle: number, ease = 0): Vec3 => neckRing(angle, 1.47 + ease * 0.4, neckRadius * 1.17, -0.016, 0.019, ease);

    const shoulderJoint = (side: SideSign): Vec3 => [side * (shoulderWidth - 0.017), 1.407, -0.013];
    /** Down the arm, and toward the body across it. */
    const armDir = (side: SideSign): Vec3 => [side * sin(ARM_ANGLE), -cos(ARM_ANGLE), 0];
    const armIn = (side: SideSign): Vec3 => [-side * cos(ARM_ANGLE), -sin(ARM_ANGLE), 0];

    const armRadius = curves([
        [0, [0.054 * armSize, 0.06 * armSize]],
        [0.08, [0.0505 * armSize, 0.0565 * armSize]],
        [0.16, [0.0455 * armSize, 0.05 * armSize]],
        [0.235, [0.0405 * armSize, 0.043 * armSize]],
        [0.285, [0.039 * armSize, 0.0415 * armSize]],
        [0.335, [0.0395 * armSize, 0.0435 * armSize]],
        [0.41, [0.034 * armSize, 0.037 * armSize]],
        [0.48, [0.0262 * lerp(1, armSize, 0.6), 0.0305 * lerp(1, armSize, 0.6)]],
        [0.525, [0.0205 * lerp(1, armSize, 0.5), 0.0285 * lerp(1, armSize, 0.5)]],
    ]);

    /** How far the forearm has turned by `along`, so that the hands rest with the thumbs forward. */
    const twist = (along: number): number => 0.42 * smoothstep(0.3, 0.53, along);

    /** Point i of LIMB_POINTS round the arm, `along` meters from the shoulder. Starts on the inside and goes forward. */
    function armPoint(side: SideSign, along: number, i: number, ease = 0, radius: ArmRadius | null = null): Vec3 {
        const angle = i / LIMB_POINTS * TAU;
        const [across, deep] = radius || armRadius(along);
        const turn = twist(along);
        const u = (across + ease) * cos(angle) * LIMB_ROUNDING;
        const v = (deep + ease) * sin(angle) * LIMB_ROUNDING;
        const inward = u * cos(turn) + v * sin(turn);
        const forward = v * cos(turn) - u * sin(turn);
        const middle = add(shoulderJoint(side), armDir(side), along);
        // the elbow sits a little back and the wrist a little forward
        const bend = forward - 0.02 * smoothstep(0.1, 0.285, along) + 0.034 * smoothstep(0.3, 0.53, along);
        return add(add(middle, armIn(side), inward), [0, 0, 1], bend);
    }

    const ankleSize = lerp(1, legSize, 0.5);
    const legRadius = curves([
        [0.05, [0.032, 0.034, 0.04]],
        [0.09, [0.031, 0.034, 0.04]],
        [0.15, [0.034 * ankleSize, 0.036 * ankleSize, 0.043 * ankleSize]],
        [0.25, [0.044 * legSize, 0.042 * legSize, 0.055 * legSize]],
        [0.34, [0.05 * legSize, 0.043 * legSize, 0.066 * legSize]],
        [0.42, [0.047 * legSize, 0.044 * legSize, 0.055 * legSize]],
        [0.485, [0.049 * legSize, 0.056 * legSize, 0.046 * legSize]],
        [0.55, [0.056 * legSize, 0.062 * legSize, 0.053 * legSize]],
        [0.64, [0.068 * legSize, 0.076 * legSize, 0.064 * legSize]],
        [0.72, [0.076 * legSize, 0.084 * legSize, 0.074 * legSize]],
        [0.79, [0.08 * legSize, 0.087 * legSize, 0.083 * legSize]],
    ]);
    const hipJointX = max(0.084, 0.079 * legSize + 0.004) + (hipWidth - 0.16) * 0.25;
    /** How far out, and how far forward, the middle of the leg is at each height. */
    const legX = curve([[0.05, hipJointX + 0.012], [0.49, hipJointX + 0.008], [0.79, hipJointX]]);
    const legZ = curve([[0.05, -0.02], [0.09, -0.018], [0.3, -0.006], [0.49, 0.006], [0.79, 0]]);

    /** Point i of LIMB_POINTS round the leg. Starts on the inside and goes forward. */
    function legPoint(side: SideSign, height: number, i: number, ease = 0, radius: LegRadius | null = null): Vec3 {
        const angle = i / LIMB_POINTS * TAU;
        const [across, front, back] = radius || legRadius(height);
        const c = cos(angle);
        const s = sin(angle);
        return [
            side * (legX(height) - (across + ease) * c * LIMB_ROUNDING),
            height,
            legZ(height) + (s > 0 ? front + ease : back + ease) * s * LIMB_ROUNDING,
        ];
    }

    // The final stretch to this person's height and leg length.
    const legLength = HIP_HEIGHT * type.tall * type.legLength;
    const torsoStretch = (COMMON_HEIGHT * type.tall - legLength) / (COMMON_HEIGHT - HIP_HEIGHT);
    const wide = lerp(1, type.tall, 0.6);
    const place = ([x, y, z]: Vec3): Vec3 => [
        x * wide,
        y < HIP_HEIGHT ? y * legLength / HIP_HEIGHT : legLength + (y - HIP_HEIGHT) * torsoStretch,
        z * wide,
    ];

    function placeJoints(): Record<BoneName, Vec3> {
        const joints: Partial<Record<BoneName, Vec3>> = {
            root: [0, 0, 0],
            hips: place([0, 0.95, 0]),
            spine: place([0, 1.05, -0.01]),
            chest: place([0, 1.2, -0.02]),
            neck: place([0, 1.468, -0.022]),
            head: place([0, 1.545, -0.004]),
        };
        for (const [name, side] of SIDES) {
            const elbow = add(add(shoulderJoint(side), armDir(side), ELBOW), [0, 0, -0.02]);
            const wrist = add(add(shoulderJoint(side), armDir(side), WRIST), [0, 0, 0.012]);
            joints[`clav${name}`] = place([side * 0.03, 1.435, 0]);
            joints[`upperArm${name}`] = place(shoulderJoint(side));
            joints[`forearm${name}`] = place(elbow);
            joints[`hand${name}`] = place(wrist);
            joints[`fingers${name}`] = place(add(wrist, armDir(side), 0.092));
            joints[`thigh${name}`] = place([side * hipJointX, 0.93, 0]);
            joints[`shin${name}`] = place([side * legX(0.49), 0.49, 0.004]);
            joints[`foot${name}`] = place([side * legX(0.085), 0.085, -0.018]);
            joints[`toe${name}`] = place([side * legX(0.085), 0.02, 0.085]);
        }
        return joints as Record<BoneName, Vec3>;
    }

    return {
        type,
        female,
        outline,
        torso,
        shoulder,
        neckRadius,
        neckRing,
        neckBase,
        shoulderJoint,
        armDir,
        armIn,
        armRadius,
        armPoint,
        twist,
        legRadius,
        legX,
        legPoint,
        place,
        /** How much wider and deeper than the common figure. */
        wide,
        joints: placeJoints(),
        /** The bottom of the chin's place on the body, and how large the head is drawn. */
        headAt: place([0, 1.51, 0.012]),
        headSize: 1.055 * lerp(1, type.tall, 0.35),
    };
}

/** How strongly each bone pulls a point of the torso, from its height and how far out it is. */
export function torsoWeights(height: number, x: number): Weights {
    const left = smoothstep(-0.07, 0.07, x);
    const thigh = 0.32 * smoothstep(0.95, 0.84, height) + 0.5 * smoothstep(0.82, 0.55, height);
    const hips = smoothstep(1.07, 0.97, height);
    const chest = smoothstep(1.09, 1.23, height);
    const collarbone = smoothstep(0.07, 0.16, abs(x)) * smoothstep(1.26, 1.43, height) * 0.75;
    return weigh({
        hips: hips * (1 - thigh),
        thighL: hips * thigh * left,
        thighR: hips * thigh * (1 - left),
        spine: (1 - hips) * (1 - chest),
        chest: chest * (1 - collarbone),
        [x > 0 ? 'clavL' : 'clavR']: chest * collarbone,
    });
}

/** The same for an arm, `along` meters from the shoulder. */
export function armWeights(side: SideSign, along: number): Weights {
    const name = side > 0 ? 'L' : 'R';
    const forearm = smoothstep(0.235, 0.335, along);
    const hand = smoothstep(0.485, 0.55, along);
    const collarbone = 0.62 * smoothstep(0.13, 0.01, along);
    return weigh({
        [`clav${name}`]: collarbone,
        [`upperArm${name}`]: (1 - forearm) * (1 - collarbone),
        [`forearm${name}`]: forearm * (1 - hand),
        [`hand${name}`]: hand,
    });
}

/** The same for a leg. */
export function legWeights(side: SideSign, height: number): Weights {
    const name = side > 0 ? 'L' : 'R';
    const shin = smoothstep(0.555, 0.425, height);
    const foot = smoothstep(0.125, 0.06, height);
    const hips = 0.3 * smoothstep(0.7, 0.82, height);
    return weigh({
        hips,
        [`thigh${name}`]: (1 - shin) * (1 - hips),
        [`shin${name}`]: shin * (1 - foot),
        [`foot${name}`]: foot,
    });
}
