// Hats: a dome that follows the wearer's own head, then a turned-up cuff or a brim.
import { bump, lerp, smoothstep, TAU } from '../shared/math.ts';
import { add, norm, type Vec3 } from '../shared/vectors.ts';
import { inArea, swatch } from './atlas.ts';
import { clump } from './hair.ts';
import { CROWN, HEAD_WEIGHTS, type Head } from './head.ts';
import type { GridPoint, PersonMesh } from './person-mesh.ts';
import type { HatName } from './wardrobe.ts';

const { sin, abs, max, sqrt, PI } = Math;

export function addHat(mesh: PersonMesh, head: Head, kind: HatName, detailed: boolean): void {
    const columns = detailed ? 64 : 28;
    addDome(mesh, head, kind, columns, detailed ? 16 : 7);
    if (kind === 'beanie') {
        addCuff(mesh, head, columns);
    } else {
        addBrim(mesh, head, kind, columns, detailed ? 9 : 4);
    }
}

/** The height of the hat's edge, which is lower at the back. */
function edgeHeight(kind: HatName, angle: number): number {
    return kind === 'beanie'
        ? 0.146 - 0.018 * smoothstep(1, 2.6, abs(angle))
        : 0.163 - 0.022 * smoothstep(0.8, 2.8, abs(angle));
}

const outward = ([x, y, z]: Vec3): Vec3 => norm([x, (y - 0.13) * 1.15, z]);

/** How far the dome stands off the head, from its edge (0) to the crown (1). */
function domeOffset(kind: HatName, angle: number, up: number): number {
    switch (kind) {
        case 'beanie':
            return 0.0165 + (0.02 * smoothstep(0.45, 1, up) + 0.002 * clump(angle * 22) * (1 - up));
        case 'cap':
            return 0.0165 + 0.008 * bump(up, 0.45, 0.4);
        case 'sunhat':
            return 0.0165 + (0.008 * bump(up, 0.45, 0.4) + 0.012) - 0.006 * smoothstep(0.75, 1, up);
    }
}

function addDome(mesh: PersonMesh, head: Head, kind: HatName, columns: number, rows: number): void {
    mesh.addGrid(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: columns }, (_column, j): GridPoint => {
        const angle = j / columns * TAU - PI;
        const up = i / rows;
        const point = head.base(angle, lerp(head.ringAt(angle, edgeHeight(kind, angle)), CROWN, up));
        return {
            position: head.place(add(point, outward(point), domeOffset(kind, angle, up))),
            uv: inArea('hat', angle / TAU + 0.5, 1 - up),
            weights: HEAD_WEIGHTS,
        };
    })), { wrap: true });
}

/** The beanie's cuff, from its lower edge up and back in: how far above the hat's edge, and how far out from the head. */
const CUFF = [
    { up: -0.003, out: 0.012 }, { up: -0.004, out: 0.02 }, { up: 0.008, out: 0.0245 },
    { up: 0.026, out: 0.0245 }, { up: 0.034, out: 0.021 }, { up: 0.032, out: 0.014 },
];

function addCuff(mesh: PersonMesh, head: Head, columns: number): void {
    mesh.addGrid(CUFF.map(({ up, out }) => Array.from({ length: columns }, (_, j): GridPoint => {
        const angle = j / columns * TAU - PI;
        const height = edgeHeight('beanie', angle) + up;
        const [x, , z] = head.base(angle, head.ringAt(angle, height));
        return {
            position: head.place(add([x, height, z], norm([x, 0, z]), out + 0.0018 * clump(angle * 26))),
            uv: swatch('hatTrim'),
            weights: HEAD_WEIGHTS,
        };
    })), { wrap: true });
}

/** A brim all round for a sun hat, or a peak at the front for a cap. It has a top and an underside. */
function addBrim(mesh: PersonMesh, head: Head, kind: 'cap' | 'sunhat', columns: number, rows: number): void {
    const allRound = kind === 'sunhat';
    const shapeAt = (j: number, out: number): { angle: number; length: number; drop: number } => {
        if (allRound) {
            const angle = j / columns * TAU - PI;
            return { angle, length: 0.085, drop: 0.02 * out * out + 0.006 * sin(angle * 3) * out };
        }
        const angle = (j / columns * 2 - 1) * 1.08;
        return {
            angle,
            length: 0.09 * sqrt(max(0, 1 - (angle / 1.1) ** 2 * 0.97)),
            drop: 0.02 * out + 0.006 * (angle / 1.08) ** 2 * out,
        };
    };
    const pointAt = (j: number, out: number, underside: number): GridPoint => {
        const { angle, length, drop } = shapeAt(j, out);
        const point = head.base(angle, head.ringAt(angle, edgeHeight(kind, angle) + 0.001));
        const normal = outward(point);
        const direction = norm(allRound ? [normal[0], 0, normal[2]] : [normal[0] * 0.35, 0, 1]);
        const [x, y, z] = add(add(point, normal, allRound ? 0.022 : 0.0165), direction, length * out);
        return {
            position: head.place([x, y - drop - underside * 0.0035 * (1 - out ** 6), z]),
            uv: swatch('hatTrim'),
            weights: HEAD_WEIGHTS,
        };
    };
    for (const underside of [0, 1]) {
        mesh.addGrid(
            Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: columns + (allRound ? 0 : 1) }, (_column, j) => pointAt(j, i / rows, underside))),
            { wrap: allRound, flip: !underside },
        );
    }
}
