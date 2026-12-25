// Beards and moustaches: a shell over the lower face, like the hair's.
import { bump, clamp, curve, lerp, smoothstep, TAU } from '../shared/math.ts';
import { add, norm } from '../shared/vectors.ts';
import { inArea } from './atlas.ts';
import { clump } from './hair.ts';
import { HEAD_WEIGHTS, type Head } from './head.ts';
import type { GridPoint, PersonMesh } from './person-mesh.ts';
import type { BeardName } from './recipe.ts';

const { abs, max, min, sqrt } = Math;

/** The height of the beard's top edge, from the middle of the chin round to the ear. */
const CHIN_ONLY = curve([[0, 0.034], [0.2, 0.036], [0.3, 0.045], [0.38, 0.03], [0.5, -0.02], [1.6, -0.06]]);
const FULL = curve([[0, 0.034], [0.18, 0.036], [0.3, 0.058], [0.42, 0.066], [0.6, 0.06], [0.85, 0.064], [1.05, 0.082], [1.2, 0.112], [1.38, 0.135], [1.5, 0], [1.6, -0.06]]);

/** How far under the skin the shell runs where there's no beard. */
const UNDER_SKIN = -0.004;

export function addBeard(mesh: PersonMesh, head: Head, kind: BeardName, detailed: boolean): void {
    const columns = detailed ? 84 : 36;
    const rows = detailed ? 44 : 18;
    const edge = kind === 'goatee' ? CHIN_ONLY : FULL;
    mesh.addGrid(Array.from({ length: rows + 1 }, (_, i) => {
        const ring = lerp(0.6, 8.7, i / rows);
        return Array.from({ length: columns + 1 }, (_column, j): GridPoint => {
            const angle = (j / columns * 2 - 1) * 1.62;
            const point = head.surface(angle, ring);
            const [x, y, z] = point;
            const side = abs(x);

            // the moustache: a band that slopes down from the nose, with a small gap in the middle
            const inMoustache = min(0.0065 - abs(y - (0.0578 - side * 0.16)), 0.026 - side, side > 0.003 ? 1 : 0.004);
            let out = lerp(UNDER_SKIN, kind === 'tash' ? 0.0075 : 0.0065, sqrt(clamp(inMoustache / 0.006)));
            if (kind !== 'tash') {
                const body = kind === 'big' ? 0.017 + 0.02 * bump(x, 0, 0.05) * smoothstep(0.05, 0, y) : 0.0075;
                const thickness = body + 0.0022 * (clump(angle * 14 + y * 30) - 0.5) * 1.6;
                const belowEdge = edge(abs(angle)) - y;
                out = max(lerp(UNDER_SKIN, thickness, sqrt(clamp(belowEdge / 0.016))), out);
            }
            const normal = norm([x, (y - 0.075) * 0.75, z * 1.05]);
            return {
                position: head.place(add(point, normal, out)),
                uv: inArea('hair', 0.5 + angle / TAU, 0.4 + 0.4 * (1 - i / rows)),
                weights: HEAD_WEIGHTS,
            };
        });
    }));
}
