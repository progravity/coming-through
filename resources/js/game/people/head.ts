// The head, drawn as outlines: seven lines from the chin to the crown, from straight ahead round to the back, with a
// smooth surface through them. The features are pushed out of, or into, the front.
import { bump, curve, curves, lerp, TAU } from '../shared/math.ts';
import type { Vec3 } from '../shared/vectors.ts';
import { faceX, faceY, SHEET, swatch, type UV } from './atlas.ts';
import type { Body } from './body.ts';
import type { GridPoint, PersonMesh } from './person-mesh.ts';
import type { Face } from './recipe.ts';
import { weigh } from './skeleton.ts';

const { sin, cos, abs, max, sign, exp, PI } = Math;

/** The angles of the seven outlines, from the front (0) to the back (π). */
const OUTLINE_ANGLES = [0, 0.384, 0.785, 1.187, PI / 2, 2.356, PI];

/** Each point is [distance out, height above the chin] in meters. */
const OUTLINES: [number, number][][] = [
    [[0.03, 0.012], [0.06, 0.002], [0.078, 0], [0.09, 0.012], [0.0862, 0.027], [0.0925, 0.047], [0.0925, 0.064], [0.0915, 0.082], [0.0885, 0.112], [0.0965, 0.136], [0.0955, 0.165], [0.082, 0.198], [0.05, 0.223], [0, 0.231]],
    [[0.03, 0.012], [0.058, 0.004], [0.076, 0.004], [0.0868, 0.015], [0.0865, 0.03], [0.0912, 0.048], [0.092, 0.065], [0.093, 0.084], [0.088, 0.112], [0.0965, 0.136], [0.096, 0.165], [0.083, 0.198], [0.05, 0.223], [0, 0.231]],
    [[0.03, 0.016], [0.055, 0.012], [0.07, 0.016], [0.0798, 0.026], [0.0835, 0.038], [0.0868, 0.052], [0.0888, 0.068], [0.0912, 0.087], [0.0872, 0.113], [0.0912, 0.137], [0.0918, 0.165], [0.082, 0.198], [0.05, 0.223], [0, 0.231]],
    [[0.03, 0.02], [0.052, 0.022], [0.062, 0.03], [0.0688, 0.04], [0.0728, 0.052], [0.0758, 0.063], [0.078, 0.077], [0.08, 0.093], [0.0798, 0.115], [0.0828, 0.138], [0.0848, 0.165], [0.078, 0.197], [0.05, 0.222], [0, 0.231]],
    [[0.03, 0.02], [0.05, 0.03], [0.0575, 0.038], [0.0628, 0.048], [0.0658, 0.059], [0.0682, 0.07], [0.0702, 0.083], [0.0722, 0.098], [0.0738, 0.117], [0.0762, 0.139], [0.0788, 0.165], [0.074, 0.196], [0.05, 0.221], [0, 0.231]],
    [[0.03, 0.02], [0.05, 0.03], [0.056, 0.042], [0.062, 0.053], [0.069, 0.066], [0.075, 0.078], [0.08, 0.091], [0.0845, 0.105], [0.089, 0.123], [0.092, 0.143], [0.0915, 0.167], [0.081, 0.197], [0.05, 0.221], [0, 0.231]],
    [[0.03, 0.02], [0.052, 0.03], [0.06, 0.042], [0.068, 0.054], [0.078, 0.067], [0.087, 0.08], [0.094, 0.093], [0.099, 0.107], [0.1035, 0.125], [0.1055, 0.145], [0.102, 0.169], [0.087, 0.198], [0.053, 0.221], [0, 0.231]],
];

// How much each of the seven outlines takes part in a change, front to back.
const LOW_SIDE = [0, 0.5, 1, 1.05, 0.8, 0.25, 0];
const CHIN_FRONT = [1, 0.8, 0.2, 0, 0, 0, 0];
const CHEEK = [0, 0.3, 1, 0.8, 0.3, 0, 0];
const CHIN_SIDE = [0, 0.8, 0.6, 0.2, 0, 0, 0];
const BROW = [1, 1, 0.8, 0.4, 0, 0, 0];

/** Places on the head are [angle from the front, ring], where the rings run from the chin (0) to the crown. */
export const CROWN = 13;

export type Head = ReturnType<typeof makeHead>;

/** One person's head, as functions that give a point on it, in meters from the bottom of the chin. */
export function makeHead(face: Face, body: Body) {
    const { female } = body;
    const full = max(0, face.full);
    const thin = max(0, -face.full);

    const outlines = OUTLINES.map((points, i) => curves(points.map(([radius, height], j) => {
        let out = radius * face.wide;
        out += bump(j, 3.4, 2.1) * LOW_SIDE[i] * (0.0065 * face.jaw + 0.0105 * full - 0.0035 * thin - (female ? 0.003 : 0));
        out += bump(j, 6.6, 1.3) * CHEEK[i] * (0.0028 * face.cheek + 0.006 * full - 0.002 * thin);
        out += bump(j, 3, 0.9) * CHIN_SIDE[i] * 0.004 * face.chinW;
        if (i > 3 && j < 5) {
            out += full * 0.008;
        }
        if (female && j === 9) {
            out -= 0.0022 * BROW[i];
        }
        const up = height
            + bump(j, 2.8, 1) * CHIN_FRONT[i] * (face.chinL - full * 0.001)
            + (j < 3 ? CHIN_FRONT[i] * -full * 0.004 : 0);
        return [j, [out, up]] as const;
    })));

    /** A point on the plain head, without its features. */
    function base(angle: number, ring: number): Vec3 {
        const fromFront = abs(angle);
        let i = 0;
        while (i < 5 && fromFront > OUTLINE_ANGLES[i + 1]) {
            i++;
        }
        const at = outlines.map((outline) => outline(ring));
        const span = OUTLINE_ANGLES[i + 1] - OUTLINE_ANGLES[i];
        const t = (fromFront - OUTLINE_ANGLES[i]) / span;
        const t2 = t * t;
        const t3 = t2 * t;
        // past the front or the back, the outlines repeat in reverse on the other side
        const outlineAt = (k: number) => at[k < 0 ? -k : k > 6 ? 12 - k : k];
        const angleAt = (k: number) => (k < 0 ? -OUTLINE_ANGLES[-k] : k > 6 ? TAU - OUTLINE_ANGLES[12 - k] : OUTLINE_ANGLES[k]);
        const [out, height] = [0, 1].map((k) => {
            const slope0 = (outlineAt(i + 1)[k] - outlineAt(i - 1)[k]) / (angleAt(i + 1) - angleAt(i - 1)) * span;
            const slope1 = (outlineAt(i + 2)[k] - outlineAt(i)[k]) / (angleAt(i + 2) - angleAt(i)) * span;
            return (2 * t3 - 3 * t2 + 1) * outlineAt(i)[k]
                + (t3 - 2 * t2 + t) * slope0
                + (3 * t2 - 2 * t3) * outlineAt(i + 1)[k]
                + (t3 - t2) * slope1;
        });
        return [out * sin(angle), height, out * cos(angle)];
    }

    const noseTip = 0.0775 + face.noseL;
    const noseOut = curve([
        [0.058, 0], [0.0635, 0.001], [0.068, 0.0155 * face.noseP], [noseTip, 0.0235 * face.noseP + face.noseUp * 0.001],
        [noseTip + 0.009, 0.0185 * face.noseP], [0.1, 0.0115 * face.bridge * face.noseP], [0.117, 0.0058 * face.bridge], [0.133, 0.001], [0.15, 0],
    ]);
    const noseWidth = curve([[0.06, 0.0115], [0.068, 0.0115], [noseTip, 0.0105], [0.09, 0.0082], [0.115, 0.0074], [0.14, 0.011]]);

    /** A point on the finished face. */
    function surface(angle: number, ring: number): Vec3 {
        const point = base(angle, ring);
        const [x, y, z] = point;
        if (z < 0.02) { return point; }
        const side = abs(x);
        let out = 0;
        // the nose and its wings
        if (y > 0.055 && y < 0.152) {
            out += noseOut(y) * exp(-((side / (noseWidth(y) * face.noseW)) ** 2.4));
        }
        out += 0.0075 * face.noseP * bump(side, 0.0125 * face.noseW, 0.0052) * bump(y, 0.0728, 0.0062);
        // the eye sockets, and the eyes in them
        out -= 0.0062 * bump(side, face.eyeX - 0.004, 0.0165) * bump(y, 0.1155, 0.0115);
        out += 0.0042 * bump(side, face.eyeX, 0.0115) * bump(y, 0.1125, 0.0085);
        // the lips, the line between them, and the groove above
        out += 0.0036 * face.lip * bump(side, 0, 0.016) * bump(y, 0.0512, 0.0042)
            + 0.0042 * face.lip * bump(side, 0, 0.0145) * bump(y, 0.0418, 0.0045)
            - 0.0026 * bump(side, 0, 0.02) * bump(y, 0.0468, 0.0021)
            - 0.0018 * bump(side, 0, 0.004) * bump(y, 0.059, 0.005);
        // folds beside the mouth, with age
        out -= face.age * 0.0022 * bump(side, 0.0265, 0.004) * bump(y, 0.058, 0.012);
        return [x, y, z + out];
    }

    /** The ring that is at some height, going round at one angle. */
    function ringAt(angle: number, height: number): number {
        let low = 5;
        let high = CROWN;
        for (let i = 0; i < 18; i++) {
            const middle = (low + high) / 2;
            if (base(angle, middle)[1] < height) {
                low = middle;
            } else {
                high = middle;
            }
        }
        return low;
    }

    const { headSize, headAt } = body;
    /** From a point on the head to its place on the person. */
    const place = ([x, y, z]: Vec3): Vec3 => [headAt[0] + x * headSize, headAt[1] + y * headSize, headAt[2] + z * headSize];

    return { face, base, surface, ringAt, place };
}

/** Everything on the head moves with it. */
export const HEAD_WEIGHTS = weigh({ head: 1 });

/** The face is painted from the front, so past the temples the paint's edge is carried round to the back. */
function headUV([x, y]: Vec3, angle: number): UV {
    const across = abs(angle) < 1.25 ? x : sign(angle || 1) * max(abs(x), 0.0775);
    return [faceX(across) / SHEET, 1 - faceY(y) / SHEET];
}

export function addHead(mesh: PersonMesh, head: Head, detailed: boolean): void {
    // most of the rings go to the face, and most of the columns to its front
    const rings: number[] = [];
    const addRings = (from: number, to: number, count: number) => {
        for (let i = 0; i < count; i++) {
            rings.push(lerp(from, to, i / count));
        }
    };
    addRings(0, 2, detailed ? 4 : 2);
    addRings(2, 9.2, detailed ? 46 : 22);
    addRings(9.2, CROWN, detailed ? 12 : 7);
    rings.push(CROWN);
    const columns = detailed ? 80 : 40;
    const angles = Array.from({ length: columns + 1 }, (_, i) => {
        const s = i / columns * 2 - 1;
        return PI * (0.45 * s + 0.55 * s ** 3);
    });
    mesh.addGrid(rings.map((ring) => angles.map((angle): GridPoint => {
        const point = head.surface(angle, ring);
        return { position: head.place(point), uv: headUV(point, angle), weights: HEAD_WEIGHTS };
    })));
}

/** An ear, from its hollow out over the rim and back to the head: how far across each ring is, and how far out it stands. */
const EAR_DETAILED = { hollow: 3, across: [0, 0.35, 0.62, 0.78, 0.92, 1, 0.97, 0.72], out: [0.0035, 0.0035, 0.0055, 0.0115, 0.0135, 0.0115, 0.006, -0.004] };
const EAR_SIMPLE = { hollow: 2, across: [0, 0.55, 0.85, 1, 0.72], out: [0.0035, 0.005, 0.0125, 0.01, -0.004] };

export function addEars(mesh: PersonMesh, head: Head, detailed: boolean): void {
    const { hollow, across, out } = detailed ? EAR_DETAILED : EAR_SIMPLE;
    const columns = detailed ? 18 : 9;
    const size = head.face.ear;
    const last = across.length - 1;
    for (const side of [1, -1]) {
        const middle = head.base(side * 1.66, 7.6);
        mesh.addGrid(across.map((radius, i) => Array.from({ length: columns }, (_, j): GridPoint => {
            const angle = j / columns * TAU;
            const up = sin(angle);
            const forward = cos(angle);
            // wider at the top, with a lobe below
            const y = radius * 0.0325 * size * up;
            const z = radius * size * 0.0185 * forward * (1 + 0.3 * up) * (up < -0.3 ? 0.85 : 1);
            const tiltedY = y * 0.97 - z * -0.22;
            const tiltedZ = z * 0.97 - y * 0.24;
            const flare = out[i] * (0.62 - 0.5 * forward) * 1.5 + (i > 2 && i < last ? 0.002 : 0) - (i === last ? 0.004 : 0);
            return {
                position: head.place([middle[0] + side * flare, middle[1] + 0.008 + tiltedY, middle[2] + 0.002 + tiltedZ]),
                uv: swatch(i < hollow ? 'skinDark' : 'skin'),
                weights: HEAD_WEIGHTS,
            };
        })), { wrap: true, flip: side < 0 });
    }
}
