// Glasses: a frame round each eye, arms that hook over the ears, and a bridge.
import { signedPower, TAU } from '../shared/math.ts';
import type { Vec3 } from '../shared/vectors.ts';
import { swatch } from './atlas.ts';
import { HEAD_WEIGHTS, type Head } from './head.ts';
import { addTube } from './parts.ts';
import type { GridPoint, PersonMesh } from './person-mesh.ts';
import type { GlassesName } from './wardrobe.ts';

const { sin, cos, abs, PI } = Math;

export function addGlasses(mesh: PersonMesh, head: Head, kind: GlassesName, detailed: boolean): void {
    const round = kind === 'round';
    const shades = kind === 'shades';
    const count = detailed ? 26 : 12;
    // half the width and height of a lens, and how square it is
    const width = round ? 0.0205 : 0.0235;
    const height = round ? 0.0205 : 0.0165;
    const power = 2 / (round ? 2 : 3.4);
    const eyeX = head.face.eyeX + 0.001;
    const eyeY = 0.1105;
    const front = head.surface(0, 8)[2] + 0.013; // clear of the nose

    /** A point on a lens, from its middle (0) to its edge (1). The lenses curve back round the face. */
    const onLens = (side: number, angle: number, out = 1): Vec3 => {
        const x = side * eyeX + width * out * signedPower(cos(angle), power);
        const y = eyeY + height * out * signedPower(sin(angle), power);
        return [x, y, front - 2.6 * x * x - (eyeY - y) * 0.12];
    };
    const addFrame = (points: Vec3[], radius: number, sides: number) => {
        addTube(mesh, points, { radius, color: 'dark', weights: HEAD_WEIGHTS, sides, place: head.place });
    };

    for (const side of [1, -1]) {
        addFrame(Array.from({ length: count + 1 }, (_, i) => onLens(side, i / count * TAU)), shades ? 0.0021 : 0.0015, detailed ? 6 : 4);
        if (shades) {
            mesh.addGrid([0, 0.5, 1].map((out) => Array.from({ length: count }, (_, i): GridPoint => ({
                position: head.place(onLens(side, i / count * TAU, out)),
                uv: swatch('lens'),
                weights: HEAD_WEIGHTS,
            }))), { wrap: true });
        }
        const [x, y, z] = onLens(side, side > 0 ? 0.35 : PI - 0.35);
        const [earX, , earZ] = head.base(side * 1.62, 8.3);
        addFrame([
            [x, y, z],
            [side * (abs(x) + 0.006), y + 0.002, z - 0.012],
            [earX * 1.045, 0.124, earZ + 0.03],
            [earX * 1.05, 0.122, earZ - 0.004],
            [earX * 1.03, 0.1, earZ - 0.02],
        ], 0.0016, detailed ? 5 : 4);
    }
    addFrame([onLens(1, PI), [0, eyeY + 0.004, front + 0.002], onLens(-1, 0)], 0.0016, 5);
}
