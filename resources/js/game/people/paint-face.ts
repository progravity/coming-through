// Painting a face, like an illustration, straight from the front. Places are in meters: to the side of the middle of the
// face, and above the chin.
import { paintInside, type Pixel } from '../shared/canvas.ts';
import { blend, brightness, css, light, tint } from '../shared/colors.ts';
import { TAU } from '../shared/math.ts';
import { rng } from '../shared/seeded-random.ts';
import { AREAS, EYES, FACE_PIXELS_X, FACE_PIXELS_Y, faceX, faceY } from './atlas.ts';
import type { Face } from './recipe.ts';

/** A point to draw a straight line to, or two bends and the point a curve ends at. */
type Stop = readonly [number, number] | readonly [number, number, number, number, number, number];

export interface FaceLook {
    face: Face;
    skin: string;
    sex: 'm' | 'f';
    hairColor: string;
    eyes: string;
    stubble: boolean;
}

const EYE_HEIGHT = 0.1135;
const MOUTH_HEIGHT = 0.0472;
const BOTH_SIDES = [1, -1] as const;

/** Draws on the sheet in meters on the face instead of pixels. */
class FacePainter {
    readonly c: CanvasRenderingContext2D;

    constructor(c: CanvasRenderingContext2D) {
        this.c = c;
    }

    path(stops: readonly Stop[], close = false): void {
        const { c } = this;
        c.beginPath();
        stops.forEach((stop, i) => {
            if (!i) {
                c.moveTo(faceX(stop[0]), faceY(stop[1]));
            } else if (stop.length === 6) {
                c.bezierCurveTo(faceX(stop[0]), faceY(stop[1]), faceX(stop[2]), faceY(stop[3]), faceX(stop[4]), faceY(stop[5]));
            } else {
                c.lineTo(faceX(stop[0]), faceY(stop[1]));
            }
        });
        if (close) {
            c.closePath();
        }
    }

    shape(stops: readonly Stop[], color: string): void {
        this.c.fillStyle = color;
        this.path(stops, true);
        this.c.fill();
    }

    oval(x: number, y: number, radiusX: number, radiusY: number, color: string, alpha = 1, turn = 0): void {
        const { c } = this;
        c.globalAlpha = alpha;
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(faceX(x), faceY(y), radiusX * FACE_PIXELS_X, radiusY * FACE_PIXELS_Y, turn, 0, TAU);
        c.fill();
        c.globalAlpha = 1;
    }

    /** `width` is in pixels. */
    line(stops: readonly Stop[], color: string, width: number, alpha = 1): void {
        const { c } = this;
        c.globalAlpha = alpha;
        c.strokeStyle = color;
        c.lineWidth = width;
        this.path(stops);
        c.stroke();
        c.globalAlpha = 1;
    }
}

/** The measurements and colors the features share. */
function plan({ face, skin, sex, hairColor }: FaceLook) {
    const female = sex === 'f';
    const brow = brightness(hairColor) > 0.45 ? tint(hairColor, 0.35, '#5a3a22') : css(hairColor);
    return {
        female,
        shade: tint(skin, 0.24, '#7a2440'),
        deepShade: tint(skin, 0.55, '#4a1430'),
        brow,
        lash: female ? '#1c1218' : tint(brow, 0.55, '#120a10'),
        eyeWidth: 0.0166 * face.eyeS,
        eyeOpen: 0.0099 * face.eyeS * face.eyeOpen,
    };
}

type Plan = ReturnType<typeof plan>;

export function paintFace(c: CanvasRenderingContext2D, look: FaceLook): void {
    const painter = new FacePainter(c);
    const shared = plan(look);
    paintInside(c, AREAS.head, () => {
        paintSkin(painter, look, shared);
        for (const side of BOTH_SIDES) {
            paintEye(painter, look, shared, side);
        }
        paintNose(painter, look, shared);
        paintMouth(painter, look, shared);
    });
    paintClosedEyes(painter, look, shared);
}

function paintSkin(painter: FacePainter, { face, skin, hairColor, stubble }: FaceLook, { female, shade, deepShade }: Plan): void {
    const { c } = painter;
    c.fillStyle = skin;
    c.fillRect(...AREAS.head);
    // warmth on the cheeks
    for (const side of BOTH_SIDES) {
        painter.oval(side * 0.0475, 0.083, 0.0125, 0.0065, '#e0524a', female ? 0.13 : 0.07, side * -0.25);
    }
    if (face.freckles) {
        const random = rng(face.seed);
        for (let i = 0; i < 26; i++) {
            painter.oval((random() * 2 - 1) * 0.05, 0.078 + random() * 0.022, 0.0009, 0.0011, deepShade, 0.4);
        }
    }
    if (stubble) {
        c.globalAlpha = 0.2;
        painter.shape([
            [-0.09, 0.1], [-0.055, 0.062], [-0.032, 0.063, -0.018, 0.069, 0, 0.061], [0.018, 0.069, 0.032, 0.063, 0.055, 0.062],
            [0.09, 0.1], [0.09, -0.01], [-0.09, -0.01],
        ], tint(hairColor, 0.3));
        c.globalAlpha = 1;
    }
    if (face.age > 0.3) {
        paintAge(painter, face.age, shade);
    }
}

function paintAge(painter: FacePainter, age: number, shade: string): void {
    const alpha = age * 0.55;
    for (const side of BOTH_SIDES) {
        painter.line([[side * 0.0165, 0.072], [side * 0.026, 0.065, side * 0.029, 0.055, side * 0.0285, 0.047]], shade, 3.2, alpha);
        painter.line([[side * 0.051, 0.112], [side * 0.056, 0.1115, side * 0.058, 0.11, side * 0.061, 0.107]], shade, 2.4, alpha);
        painter.line([[side * 0.02, 0.1], [side * 0.028, 0.095, side * 0.038, 0.096, side * 0.043, 0.1]], shade, 2.6, alpha);
    }
    if (age > 0.6) {
        for (const y of [0.158, 0.167]) {
            painter.line([[-0.03, y], [-0.01, y + 0.004, 0.01, y + 0.004, 0.03, y]], shade, 2.4, alpha * 0.8);
        }
    }
}

function paintEye(painter: FacePainter, { face, skin, eyes }: FaceLook, shared: Plan, side: 1 | -1): void {
    const { c } = painter;
    const { female, shade, deepShade, eyeWidth, eyeOpen: open } = shared;
    const y = EYE_HEIGHT;
    const tilt = face.eyeTilt;
    /** From -1 at the corner by the nose to 1 at the outer corner. */
    const across = (a: number) => side * (face.eyeX + a * eyeWidth);
    const inner = [across(-1), y - 0.0018 - tilt * 0.5] as const;
    const outer = [across(1), y + 0.001 + tilt] as const;
    const upperLid: Stop = [across(-0.62), y + open * 1.05, across(0.35), y + open * 1.35 + tilt * 0.5, ...outer];
    const lowerLid: Stop = [across(0.55), y - open * 0.95, across(-0.4), y - open * 1.05, ...inner];

    // the fold of the lid
    painter.line([
        [across(-0.8), y + open * 0.95],
        [across(-0.3), y + open * 1.75, across(0.5), y + open * 1.75, across(1.12), y + open * 0.75 + tilt],
    ], shade, 3.4);

    c.save();
    painter.shape([inner, upperLid, lowerLid], blend('#fbf6ef', skin, 0.13));
    c.clip();
    const irisX = side * (face.eyeX - 0.0004) + face.gaze * 0.003;
    const irisY = y + 0.0006;
    const iris = 0.0092 * face.eyeS;
    painter.oval(irisX, irisY, iris, iris * 1.36, tint(eyes, 0.6, '#120a18'));
    painter.oval(irisX, irisY - 0.0004, iris * 0.8, iris * 1.08, eyes);
    painter.oval(irisX, irisY - iris * 0.5, iris * 0.56, iris * 0.44, light(eyes, 0.5), 0.75);
    painter.oval(irisX, irisY, iris * 0.42, iris * 0.58, '#130c14');
    // the lid's shadow
    c.globalAlpha = 0.3;
    painter.shape([
        [across(-1.2), y + 0.02], [across(1.2), y + 0.02], [across(1.2), y + open * 0.55],
        [across(0), y + open * 0.75, across(-0.5), y + open * 0.6, across(-1.2), y + open * 0.3],
    ], '#4a3a70');
    c.globalAlpha = 1;
    // glints
    painter.oval(irisX + 0.0026, irisY + 0.0034, 0.0019, 0.0024, '#fff');
    painter.oval(irisX - 0.003, irisY - 0.0036, 0.001, 0.0012, '#fff', 0.8);
    c.restore();

    // the upper lid and lashes: thick, tapering
    const thick = female ? 0.0036 : 0.0024;
    const lashTip: Stop = female ? [across(1.26), y + 0.0052 + tilt] : [across(1.08), y + 0.0012 + tilt];
    painter.shape([
        inner, upperLid, lashTip,
        [across(0.8), y + open * 1.28 + thick + tilt, across(-0.5), y + open * 1.2 + thick, ...inner],
    ], shared.lash);
    painter.line([
        [across(0.92), y - 0.001 + tilt * 0.8],
        [across(0.5), y - open * 0.95, across(0), y - open * 1.02, across(-0.45), y - open * 0.86],
    ], deepShade, 2.2, 0.55);

    paintBrow(painter, face, shared.brow, side);
}

function paintBrow(painter: FacePainter, face: Face, color: string, side: 1 | -1): void {
    const { browT: thick, browArch: arch, browTilt: tilt } = face;
    const y = EYE_HEIGHT + face.browY;
    const across = (a: number) => side * (face.eyeX - 0.0015 + a * 0.0205);
    painter.shape([
        [across(-1), y - thick - tilt],
        [across(-0.4), y + arch - thick * 0.8, across(0.4), y + arch * 1.6 - thick * 0.6, across(1.08), y - 0.003 + tilt * 0.4],
        [across(0.4), y + arch * 1.6 + thick * 1.5, across(-0.4), y + arch + thick * 1.7, across(-1), y + thick - tilt],
    ], color);
}

function paintNose(painter: FacePainter, { face }: FaceLook, { shade, deepShade }: Plan): void {
    const wide = face.noseW;
    for (const side of BOTH_SIDES) {
        painter.oval(side * 0.0062 * wide, 0.0672, 0.0036, 0.0022, deepShade, 0.75, side * -0.35);
        painter.line([
            [side * 0.0128 * wide, 0.0705],
            [side * 0.0158 * wide, 0.073, side * 0.0155 * wide, 0.078, side * 0.0125 * wide, 0.0805],
        ], shade, 3, 0.8);
    }
}

function paintMouth(painter: FacePainter, { face, skin }: FaceLook, { female, shade }: Plan): void {
    const { c } = painter;
    const { mouthW: half, lip } = face;
    const y = MOUTH_HEIGHT;
    const corner = y + face.smile;
    const color = blend(skin, '#a8283c', female ? 0.42 : 0.24);
    // the upper lip, then the lower
    painter.shape([
        [-half, corner],
        [-half * 0.6, y + 0.0036 * lip + face.smile * 0.5, -0.007, y + 0.0066 * lip, 0, y + 0.0046 * lip],
        [0.007, y + 0.0066 * lip, half * 0.6, y + 0.0036 * lip + face.smile * 0.5, half, corner],
        [half * 0.5, y - 0.0004, -half * 0.5, y - 0.0004, -half, corner],
    ], tint(color, 0.12));
    painter.shape([
        [-half * 0.94, corner - 0.0004],
        [-half * 0.5, y - 0.0002, half * 0.5, y - 0.0002, half * 0.94, corner - 0.0004],
        [half * 0.55, y - 0.0095 * lip, -half * 0.55, y - 0.0095 * lip, -half * 0.94, corner - 0.0004],
    ], light(color, 0.1));
    painter.oval(0.002, y - 0.0042 * lip, 0.006, 0.0013, '#fff', female ? 0.3 : 0.12);
    if (face.teeth) {
        c.save();
        painter.shape([
            [-half * 0.82, corner - 0.0002],
            [-half * 0.4, y + 0.0012, half * 0.4, y + 0.0012, half * 0.82, corner - 0.0002],
            [half * 0.42, y - 0.0075, -half * 0.42, y - 0.0075, -half * 0.82, corner - 0.0002],
        ], '#5a1622');
        c.clip();
        c.fillStyle = '#fffaf2';
        c.fillRect(faceX(-half), faceY(y + 0.003), half * 2 * FACE_PIXELS_X, 14);
        c.restore();
    }
    // the line between the lips, the corners, and the shadow under the mouth
    painter.line([
        [-half * 1.03, corner + 0.0004],
        [-half * 0.5, y - 0.0006, half * 0.5, y - 0.0006, half * 1.03, corner + 0.0004],
    ], tint(color, 0.62, '#30101c'), 3.2);
    for (const side of BOTH_SIDES) {
        painter.line([[side * half * 1.03, corner + 0.0004], [side * (half * 1.03 + 0.0018), corner + 0.0026]], shade, 3);
    }
    painter.line([[-0.007, y - 0.0135], [-0.003, y - 0.0152, 0.003, y - 0.0152, 0.007, y - 0.0135]], shade, 3, 0.7);
}

/** Copies the finished eyes to the `blink` area and closes them there. The material switches to them for a blink. */
function paintClosedEyes(painter: FacePainter, { face, skin }: FaceLook, { female, shade, lash, eyeWidth, eyeOpen: open }: Plan): void {
    const { c } = painter;
    const [left, top, width, height] = AREAS.blink;
    const eyes: Pixel = [faceX(EYES.left), faceY(EYES.top)];
    const y = EYE_HEIGHT;
    c.save();
    c.beginPath();
    c.rect(left, top, width, height);
    c.clip();
    c.drawImage(c.canvas, ...eyes, width, height, left, top, width, height);
    c.translate(left - eyes[0], top - eyes[1]);
    for (const side of BOTH_SIDES) {
        const across = (a: number) => side * (face.eyeX + a * eyeWidth);
        painter.oval(side * face.eyeX, y, eyeWidth * 1.3, open * 1.55, skin);
        painter.line([
            [across(-1), y - 0.001],
            [across(-0.4), y - open * 0.95, across(0.5), y - open * 0.95, across(1.1), y + face.eyeTilt],
        ], lash, female ? 7 : 5);
        painter.line([
            [across(-0.7), y + open * 0.5],
            [across(-0.2), y + open * 1.0, across(0.4), y + open * 1.0, across(0.95), y + open * 0.4],
        ], shade, 3);
    }
    c.restore();
}
