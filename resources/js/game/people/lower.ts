// Trousers, shorts and skirts, cut from the wearer's own body like the tops.
import { bump, clamp, lerp, smoothstep, TAU } from '../shared/math.ts';
import { inArea, type UV } from './atlas.ts';
import { addLeg, splitHips, type LegOptions, type Ring } from './body-cage.ts';
import { TORSO_POINTS, torsoWeights, type Body, type Outline } from './body.ts';
import { Cage } from './cage.ts';
import { trousersUV } from './garment-areas.ts';
import { clump } from './hair.ts';
import type { PersonMesh } from './person-mesh.ts';
import { SIDES } from './skeleton.ts';
import { drape } from './upper.ts';
import type { Skirt, Trousers } from './wardrobe.ts';

const { sin, cos, max } = Math;

/** Adds a row of points round the body. */
function addRow(cage: Cage, body: Body, height: number, ease: number, shape: Outline | null = null): Ring {
    return Array.from({ length: TORSO_POINTS }, (_, k) => {
        const point = body.torso(k / TORSO_POINTS * TAU, height, ease, shape);
        return cage.addPoint(point, torsoWeights(height, point[0]));
    });
}

interface Row {
    points: Ring;
    /** How far down it is, for the texture. */
    v: number;
}

/** Joins two rows with faces. The texture is centered on the front. */
function joinRows(cage: Cage, lower: Row, upper: Row, region: string): void {
    for (let k = 0; k < TORSO_POINTS; k++) {
        const next = (k + 1) % TORSO_POINTS;
        const offset = k >= 8 ? -0.5 : 0.5;
        const u0 = k / TORSO_POINTS + offset;
        const u1 = (k + 1) / TORSO_POINTS + offset;
        cage.addFace(
            [lower.points[k], lower.points[next], upper.points[next], upper.points[k]],
            [[u0, lower.v], [u1, lower.v], [u1, upper.v], [u0, upper.v]],
            region,
        );
    }
}

export function addSkirt(mesh: PersonMesh, body: Body, garment: Skirt, level: number): void {
    const cage = new Cage();
    const { waist, skirt: hem, flare } = garment;
    const hips = 0.84;
    const heights = [waist, waist - 0.015, 0.98, 0.92, hips];
    const count = Math.round((hips - hem) / 0.085);
    for (let i = 1; i <= count; i++) {
        heights.push(lerp(hips, hem, i / count));
    }
    heights.push(hem - 0.008);

    const hanging = drape(body, 0.02);
    let above: Row | null = null;
    for (const height of heights) {
        // it follows the body to the hips, then hangs from them
        let shape: Outline | null = null;
        if (height <= 0.93) {
            const [halfWidth, front, back] = hanging(height)!;
            shape = [halfWidth, front * 0.97 + 0.01, back, 0, 2.1];
        }
        const spread = smoothstep(0.95, hem, height) * flare;
        const row: Row = { points: addRow(cage, body, height, 0.008 + spread, shape), v: (waist - height) / (waist - hem + 0.01) };
        if (above) {
            joinRows(cage, row, above, 'skirt');
        }
        above = row;
    }
    mesh.addCage(cage, level, { displace: pleats(garment), rim: 0.004, place: body.place, uv: ([u, v]) => inArea('leg', u, v) });
}

function pleats({ pleats: count, soft }: Skirt): (uv: UV) => number {
    return ([across, down]) => {
        const angle = across * TAU;
        const open = smoothstep(0.12, 1, down);
        if (!count) { return 0.009 * open * sin(angle * 5 + 0.6); }
        if (soft) { return 0.013 * open * sin(angle * count + sin(down * 5)); }
        return 0.011 * (0.35 + 0.65 * open) * (clump(angle * count / 2) - 0.5) * smoothstep(0.02, 0.1, down);
    };
}

/** Where rings go down the leg, as far as the garment reaches. */
const LEG_HEIGHTS = [0.785, 0.7, 0.62, 0.55, 0.515, 0.48, 0.445, 0.4, 0.32, 0.24, 0.17, 0.12];

export function addTrousers(mesh: PersonMesh, body: Body, garment: Trousers, level: number): void {
    const cage = new Cage();
    const { hem, ease, waist } = garment;
    const rows = [0.86, 0.93, 1.0, waist].map((height, i): Row => ({ points: addRow(cage, body, height, ease * (i === 3 ? 0.6 : 0.85) + 0.003), v: height }));
    for (let r = 0; r < 3; r++) {
        joinRows(cage, rows[r], rows[r + 1], 'hips');
    }
    const openings = splitHips(cage, rows[0].points, 0.795 - ease);
    const leg = trouserLeg(body, garment);
    for (const [name, side] of SIDES) {
        addLeg(cage, body, side, { ...leg, from: openings[name] });
    }

    const loose = clamp(ease / 0.012, 0, 1.3);
    const wrinkles = ([across, height]: UV, region: string): number => {
        if (region !== 'leg') { return 0; }
        const angle = across * TAU;
        const atKnee = 0.0036 * sin(height * 150 + 1.6 * sin(angle)) * bump(height, 0.49, 0.045) * (0.5 - 0.5 * sin(angle));
        const atAnkle = hem < 0.1 ? 0.0052 * sin(height * 175 + 1.4 * cos(angle + 1)) * smoothstep(0.2, 0.1, height) : 0;
        const atThigh = 0.0026 * sin(height * 62 + angle) * bump(height, 0.74, 0.07);
        return loose * (atKnee + atAnkle + atThigh);
    };
    mesh.addCage(cage, level, { displace: wrinkles, rim: 0.0045, place: body.place, uv: trousersUV });
}

function trouserLeg(body: Body, { hem, ease, hold, cuff = 0 }: Trousers): Omit<LegOptions, 'from'> {
    const straight = hold === 1;
    /** The size the leg is held to on the way down. */
    const thigh = body.legRadius(straight ? 0.7 : 0.56);
    return {
        heights: [...LEG_HEIGHTS.filter((height) => height > hem + 0.035), hem + 0.028, hem + 0.007, hem],
        radius(height) {
            const taper = straight ? 1 : lerp(1, 0.9, smoothstep(0.5, 0.1, height));
            const inCuff = cuff && height < hem + 0.04;
            const held = (own: number, i: number) => max(own, lerp(own, thigh[i] * taper, hold))
                * (inCuff ? lerp(1, own / max(own, thigh[i]), cuff) : 1);
            const [side, front, back] = body.legRadius(height);
            return [held(side, 0), held(front, 1), held(back, 2)];
        },
        ease(height) {
            if (!cuff) { return ease; }
            return ease * (lerp(1, 0.2, cuff * smoothstep(hem + 0.045, hem + 0.02, height)) + 0.4 * bump(height, hem + 0.07, 0.03));
        },
    };
}
