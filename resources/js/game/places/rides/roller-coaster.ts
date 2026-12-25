import { Matrix4, type Vector3 } from 'three';
import { norm, type Vec3 } from '../../shared/vectors.ts';
import { gableRoof } from '../buildings/parts.ts';
import { CREAM, MILK, PAVING, RED, WHITE } from '../palette.ts';
import type { ShapeKit } from '../shape-kit.ts';
import { sideways, TRACK, trainAt } from './coaster-track.ts';
import type { Ride } from './ride.ts';

const TEAL = '#3f9c95';

/** Ties across the track. Every fifth one stands on a support. */
const TIES = 150;

/** Meters from one car to the next. */
const CAR_SPACING = 1.72;

export const rollerCoaster: Ride = {
    name: 'Roller coaster',
    radius: 20,
    build(kit) {
        const points = TRACK.getSpacedPoints(TIES);
        const sides = points.map((_, i) => sideways(TRACK.getTangentAt((i % TIES) / TIES), TRACK.getTangentAt(((i + 2) % TIES) / TIES)));
        const loop = points.slice(0, TIES);
        for (const side of [-1, 1]) {
            const rail = loop.map(({ x, y, z }, i): Vec3 => [x + sides[i].x * 0.55 * side, y + sides[i].y * 0.55 * side, z + sides[i].z * 0.55 * side]);
            kit.tube(rail, 0.11, { color: RED, closed: true, steps: 300, sides: 6 });
        }
        // the backbone under the rails
        kit.tube(loop.map(({ x, y, z }): Vec3 => [x, y - 0.5, z]), 0.2, { color: '#c43a2a', closed: true, steps: 220, sides: 7 });
        loop.forEach((point, i) => {
            const { x, y, z } = point;
            const side = sides[i];
            kit.tube([
                [x - side.x * 0.6, y - side.y * 0.6, z - side.z * 0.6],
                [x, y - 0.42, z],
                [x + side.x * 0.6, y + side.y * 0.6, z + side.z * 0.6],
            ], 0.055, { color: MILK, steps: 2, sides: 4, tension: 0 });
            if (i % 5 === 0) {
                support(kit, point, side);
            }
        });
        kit.at([-7.5, 0, 10], () => station(kit));
    },
    moving: [
        {
            copies: 6,
            // the front car stands out
            colors: ['#ffd04a', TEAL, TEAL, TEAL, TEAL, TEAL],
            build: car,
            place(i, time, copy) {
                const at = trainAt(time, i * CAR_SPACING);
                const forward = TRACK.getTangentAt(at);
                const side = sideways(forward, TRACK.getTangentAt((at + 0.013) % 1));
                copy.position.copy(TRACK.getPointAt(at));
                copy.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(side, forward.clone().cross(side), forward));
            },
        },
    ],
};

/** A post, and for a tall one two slanting legs with crossbars between them. */
function support(kit: ShapeKit, { x, y, z }: Vector3, side: Vector3): void {
    const height = y - 0.6;
    kit.tube([[x, height, z], [x, 0, z]], 0.15, { color: MILK, steps: 1, sides: 7 });
    if (height <= 4) { return; }
    const [outX, , outZ] = norm([side.x, 0, side.z]);
    for (const leg of [-1, 1]) {
        kit.tube([[x, height - 0.8, z], [x + outX * leg * height * 0.2, 0, z + outZ * leg * height * 0.2]], 0.11, { color: MILK, steps: 1, sides: 6 });
    }
    for (let bar = 3; bar < height - 1; bar += 3) {
        const half = (height - 0.8 - bar) / (height - 0.8) * height * 0.2;
        kit.tube([[x - outX * half, bar, z - outZ * half], [x + outX * half, bar, z + outZ * half]], 0.07, { color: MILK, steps: 1, sides: 5 });
    }
}

function station(kit: ShapeKit): void {
    kit.box(9, 1.3, 3.6, { color: PAVING, tile: 'stone', round: 0.06 });
    for (const x of [-4, 0, 4]) {
        for (const z of [-1.6, 1.6]) {
            kit.tube([[x, 1.3, z], [x, 4.4, z]], 0.1, { color: CREAM, steps: 1, sides: 7 });
        }
    }
    gableRoof(kit, { width: 9, depth: 3.4, y: 4.4, rise: 1.1, over: 0.5, color: '#4d7fc0', wall: CREAM });
}

/** One car with four people in it, arms up. */
function car(kit: ShapeKit): void {
    const seat = '#dddddd';
    const skin = '#ffd2b0';
    kit.at([0, 0.16, 0], () => {
        kit.box(1.0, 0.42, 1.5, { color: WHITE, round: 0.14, fine: true });
        kit.at([0, 0.3, -0.62], () => kit.box(0.9, 0.62, 0.16, { color: seat, round: 0.07 }));
        kit.at([0, 0.3, -0.02], () => kit.box(0.9, 0.5, 0.14, { color: seat, round: 0.06 }));
        for (const side of [-1, 1]) {
            for (const z of [-0.36, 0.3]) {
                kit.at([side * 0.23, 0.52, z], () => {
                    kit.puff([0.14, 0.22, 0.12], { color: '#ff9a7a', around: 8, up: 6, lump: 0 });
                    kit.at([0, 0.34, 0], () => kit.ball(0.12, { color: skin, rings: 5, sides: 8 }));
                    for (const arm of [-1, 1]) {
                        kit.tube([[arm * 0.1, 0.08, 0], [arm * 0.2, 0.42, 0.04], [arm * 0.2, 0.62, 0.02]], 0.035, { color: skin, steps: 5, sides: 5 });
                    }
                });
            }
        }
    });
}
