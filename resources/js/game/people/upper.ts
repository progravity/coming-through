// Tops, dresses' top halves and jackets. Each is cut from the wearer's own body with room added, so any of them fits any
// body type, and hangs from the widest point above it instead of clinging.
import { bump, clamp, curves, lerp, smoothstep, TAU } from '../shared/math.ts';
import type { Vec3 } from '../shared/vectors.ts';
import { swatch, type AreaName, type Swatch, type UV } from './atlas.ts';
import { addArm, addTorso, type ArmOptions, type Neckline } from './body-cage.ts';
import type { Body, Outline, Silhouette } from './body.ts';
import { Cage } from './cage.ts';
import { upperUV } from './garment-areas.ts';
import { clump } from './hair.ts';
import { addTube } from './parts.ts';
import type { GridPoint, PersonMesh } from './person-mesh.ts';
import { SIDES, weigh } from './skeleton.ts';
import type { Upper } from './wardrobe.ts';

const { sin, cos, abs, max, min, PI } = Math;

/** Above this, cloth lies on the shoulders and follows the body. */
const DRAPE_TOP = 1.31;

/** The outline of cloth hanging off the body. `fall`, `gather` and `hem` are the garment's; see wardrobe.ts. */
export function drape({ type, outline }: Body, fall: number, gather = 0, hem = 0): Silhouette {
    const step = 0.02;
    // the outline leaves out the bust, belly and seat, which the cloth has to clear too
    const frontOf = (y: number) => type.bust * 1.05 * bump(y, 1.262, 0.058) + type.belly * 1.1 * bump(y, 1.045, 0.1);
    const backOf = (y: number) => type.glutes * 1.15 * bump(y, 0.915, 0.07);
    let widest = 0;
    let frontmost = 0;
    let rearmost = 0;
    const hanging: [number, Outline][] = [];
    for (let y = 1.32; y > 0.2; y -= step) {
        const [halfWidth, front, back, center, square] = outline(y);
        widest = max(halfWidth, widest - fall * step);
        frontmost = max(front + frontOf(y), frontmost - fall * step);
        rearmost = max(back + backOf(y), rearmost - fall * step);
        const gathered = gather ? gather * smoothstep(hem + 0.05, hem + 0.01, y) : 0;
        hanging.push([y, [
            lerp(widest, halfWidth, gathered),
            lerp(max(front, frontmost - frontOf(y)), front, gathered),
            lerp(max(back, rearmost - backOf(y)), back, gathered),
            center,
            lerp(square, 2.25, 0.5),
        ]]);
    }
    const through = curves(hanging.reverse());
    return (height) => (height > DRAPE_TOP ? null : through(height));
}

const NECKLINES: Record<NonNullable<Upper['neck']>, Neckline> = {
    crew: { depth: [0.004, 0.003, 0.001] },
    v: { depth: [0.105, 0.045, 0.008], pinch: 0.5 },
    scoop: { depth: [0.082, 0.07, 0.03, 0, 0, 0, 0.012, 0.03, 0.034] },
};
const OPEN_NECKLINE: Neckline = { depth: [0.02, 0.006] };
const LAPEL_NECKLINE: Neckline = { depth: [0.1, 0.05, 0.008] };

function necklineOf({ open, collar, neck = 'crew' }: Upper): Neckline {
    if (!open) { return NECKLINES[neck]; }
    return collar === 'lapel' ? LAPEL_NECKLINE : OPEN_NECKLINE;
}

/** The heights of the rows from the hem up to the armholes. */
function rowHeights(hem: number): number[] {
    const armpit = 1.225;
    const heights = [hem, hem + 0.03];
    const count = max(2, Math.round((armpit - hem - 0.03) / 0.078));
    for (let i = 1; i <= count; i++) {
        heights.push(lerp(hem + 0.03, armpit, i / count));
    }
    return heights;
}

export interface UpperOptions {
    /** Where on the texture it's painted. */
    areas: { body: AreaName; arm: AreaName };
    level: number;
    /** Extra room, for something worn over something else. */
    layer?: number;
    /** Room needed at the hips for what is worn below. */
    under?: number;
}

export function addUpper(mesh: PersonMesh, body: Body, garment: Upper, { areas, level, layer = 0, under = 0 }: UpperOptions): void {
    const cage = new Cage();
    const { ease, hem, gather } = garment;
    const room = (y: number): number => {
        if (garment.tuck) {
            return lerp(0.004, ease, smoothstep(1.0, 1.1, y)) + layer;
        }
        const gathered = gather ? lerp(0.35, 1, smoothstep(hem, hem + 0.05, y)) + 0.3 * bump(y, hem + 0.085, 0.035) : 1;
        const overHips = max(0, under + 0.008 - ease * (gather ? 0.35 : 1)) * smoothstep(1.1, 1.03, y);
        return ease * lerp(1, 0.55, smoothstep(1.25, 1.44, y)) * gathered + overHips + layer;
    };
    const armholes = addTorso(cage, body, {
        heights: rowHeights(hem),
        ease: room,
        silhouette: drape(body, garment.fall, gather, hem),
        open: garment.open,
        neckline: necklineOf(garment),
        shoulderEase: (ease * 0.5 + layer) * (garment.sleeve ? 1 : 0.8),
        collarEase: ease * 0.35 + layer + (garment.collar ? 0.004 : 0),
    });
    if (garment.sleeve) {
        const sleeve = sleeveOf(body, garment, layer);
        for (const [name, side] of SIDES) {
            addArm(cage, body, side, { ...sleeve, from: armholes[name] });
        }
    }
    mesh.addCage(cage, level, {
        displace: folds(garment),
        rim: garment.thick || 0.0045,
        place: body.place,
        uv: upperUV(areas.body, areas.arm),
    });
    addCollar(mesh, body, garment, areas.body === 'top' ? 'topTrim' : 'outTrim', layer, level > 1);
}

/** Sleeves shorter than this stop above the elbow and hang straight. */
const SHORT_SLEEVE = 0.25;

function sleeveOf(body: Body, { sleeve: end, wide = 0, cuff = 0 }: Upper, layer: number): Omit<ArmOptions, 'from'> {
    const short = end < SHORT_SLEEVE;
    const tighten = (along: number) => lerp(1, 1 - cuff, smoothstep(end - 0.045, end - 0.028, along)) + 0.35 * cuff * bump(along, end - 0.075, 0.035);
    return {
        stations: short
            ? [0.085, lerp(0.085, end, 0.6), end - 0.012, end]
            : [0.085, 0.15, 0.21, 0.25, 0.285, 0.32, 0.37, 0.43, end - 0.03, end - 0.008, end],
        radius: (along) => (short && along >= 0.06 ? body.armRadius(min(along, 0.12)) : null),
        ease: (along) => (wide + layer) * lerp(0.6, 1, smoothstep(0, 0.12, along)) * (cuff ? tighten(along) : 1),
    };
}

/** Folds in the cloth. Looser garments fold more. */
function folds({ ease, sleeve, hem, fall, gather, puff }: Upper): (uv: UV, region: string) => number {
    const loose = clamp((ease - 0.004) / 0.02, 0.25, 1.15);

    const onSleeve = (angle: number, along: number): number => {
        if (sleeve < SHORT_SLEEVE) { return 0; }
        const atElbow = 0.0042 * sin(along * 165 + 1.8 * cos(angle)) * bump(along, 0.285, 0.05) * (0.65 - 0.35 * cos(angle - 0.6));
        const atWrist = 0.0034 * sin(along * 190 + 1.2 * sin(angle)) * bump(along, sleeve - 0.07, 0.035);
        return loose * (atElbow + atWrist);
    };
    const onBody = (angle: number, height: number): number => {
        if (puff) {
            return puff * (clump(height * 46) - 0.55) * smoothstep(1.46, 1.42, height);
        }
        const atWaist = 0.0036 * sin(height * 74 + 1.7 * sin(angle * 1.5 + 1)) * bump(height, max(1.06, hem + 0.1), 0.075) * (0.5 + 0.5 * abs(sin(angle)));
        const atArmpits = 0.0026 * sin((height - 1.3) * 60 + abs(angle) * 5) * bump(height, 1.29, 0.05) * bump(abs(angle), 1.0, 0.4);
        const all = loose * (atWaist + atArmpits);
        if (fall < 0.5 && !gather) {
            return all + loose * 0.003 * sin(angle * 7 + 1) * smoothstep(1.02, hem, height); // ripples along a loose hem
        }
        return all;
    };
    return ([across, along], region) => (region === 'arm' ? onSleeve(across * TAU, along) : onBody((across - 0.5) * TAU, along));
}

/** One line round a collar: a point from its angle round the neck and how near the front it is, 0 to 1. */
type CollarLine = (angle: number, front: number) => Vec3;

function addCollar(mesh: PersonMesh, body: Body, garment: Upper, trim: Swatch, layer: number, detailed: boolean): void {
    const columns = detailed ? 40 : 18;
    const weights = weigh({ chest: 1, neck: 0.25 });
    const ease = garment.ease * 0.35 + layer + 0.004;

    /** Joins lines into a strip round the neck. `gap` is half the angle it leaves open at the front. */
    const addStrip = (gap: number, lines: CollarLine[]) => {
        mesh.addGrid(lines.map((line) => Array.from({ length: columns + 1 }, (_, j): GridPoint => {
            const s = j / columns * 2 - 1;
            const point = line(PI + s * (PI - gap), smoothstep(0.45, 1, abs(s)));
            return { position: body.place(point), uv: swatch(trim), weights };
        })));
    };
    /** A point above the base of the neck and out from it. */
    const at = (angle: number, up: number, out: number): Vec3 => {
        const [x, y, z] = body.neckBase(angle, ease + out);
        return [x, y + up, z - up * 0.18];
    };

    if (garment.collar === 'shirt' || garment.collar === 'soft') {
        const height = garment.collar === 'soft' ? 0.024 : 0.03;
        addStrip(garment.open ? 0.5 : 0.1, [
            (a) => at(a, -0.004, -0.001),
            (a, front) => at(a, height - front * 0.006, 0.001),
            (a, front) => at(a, height + 0.003 - front * 0.006, 0.006),
            (a, front) => at(a, height * 0.45 - front * 0.012, 0.0145 + front * 0.003),
            (a, front) => at(a, -0.007 - front * 0.024, 0.02 + front * 0.004),
            (a, front) => at(a, -0.0075 - front * 0.024, 0.0165 + front * 0.003),
        ]);
    }
    if (garment.collar === 'stand') {
        addStrip(0.3, [
            (a) => at(a, -0.006, 0.002),
            (a) => at(a, 0.02, 0.006),
            (a) => at(a, 0.038, 0.007),
            (a) => at(a, 0.041, 0.003),
            (a) => at(a, 0.036, 0),
            (a) => at(a, 0, -0.003),
        ]);
    }
    if (garment.collar === 'lapel') {
        addStrip(0.72, [
            (a) => at(a, -0.008, 0.001),
            (a, front) => at(a, 0.02 - front * 0.012, 0.005),
            (a, front) => at(a, 0.021 - front * 0.013, 0.01),
            (a, front) => at(a, -0.004 - front * 0.012, 0.021),
            (a, front) => at(a, -0.0055 - front * 0.012, 0.017),
        ]);
    }
    if (garment.neck === 'crew' && !garment.collar && !garment.hood) {
        addStrip(0, [
            (a) => at(a, -0.007 - 0.003 * cos(a), 0.0035),
            (a) => at(a, 0.004 - 0.003 * cos(a), 0.0035),
            (a) => at(a, 0.0055 - 0.003 * cos(a), 0.0005),
            (a) => at(a, -0.004, -0.002),
        ]);
    }
    if (garment.hood) {
        // lying down the back
        const back = (a: number) => 0.5 - 0.5 * cos(a);
        addStrip(0.16, [
            (a) => at(a, -0.012, 0.004),
            (a) => at(a, 0.016 + 0.012 * back(a), 0.012 + 0.006 * back(a)),
            (a) => at(a, 0.03 + 0.022 * back(a), 0.021 + 0.026 * back(a)),
            (a) => at(a, 0.02 + 0.02 * back(a), 0.034 + 0.05 * back(a)),
            (a) => at(a, -0.004 - 0.035 * back(a) ** 2, 0.037 + 0.062 * back(a) ** 2),
            (a) => at(a, -0.022 - 0.085 * back(a) ** 3, 0.03 + 0.05 * back(a) ** 3),
            (a) => at(a, -0.034 - 0.12 * back(a) ** 4, 0.016 + 0.018 * back(a) ** 3),
        ]);
        addDrawstrings(mesh, body, garment.ease, detailed);
    }
}

function addDrawstrings(mesh: PersonMesh, body: Body, ease: number, detailed: boolean): void {
    const [, , z] = body.torso(0.2, 1.4, ease + 0.02);
    for (const side of [1, -1]) {
        addTube(mesh, [
            [side * 0.032, 1.452, z - 0.035],
            [side * 0.036, 1.42, z - 0.002],
            [side * 0.038, 1.37, z + 0.008],
            [side * 0.037, 1.325, z + 0.012],
        ], { radius: 0.0032, color: 'white', weights: weigh({ chest: 1 }), sides: detailed ? 7 : 4, place: body.place });
    }
}
