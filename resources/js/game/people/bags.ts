// Bags. Their straps are laid on whatever the person is already wearing, so bags go on after the clothes.
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type Intersection } from 'three';
import { lerp, TAU } from '../shared/math.ts';
import { add, cross, dot, negate, norm, scale, type Vec3 } from '../shared/vectors.ts';
import { inArea, swatch } from './atlas.ts';
import { torsoWeights, type Body } from './body.ts';
import { addSoftBox } from './parts.ts';
import type { GridPoint, PersonMesh } from './person-mesh.ts';
import { weigh } from './skeleton.ts';
import type { BagName } from './wardrobe.ts';

const { sin, cos, min } = Math;

interface Strap {
    /** The middle of the loop, and the two directions it goes round in: from the first toward the second. */
    center: Vec3;
    from: Vec3;
    toward: Vec3;
    /** The part of the loop to cover, in radians. */
    start: number;
    end: number;
    steps: number;
    halfWidth: number;
    /** How far it lies above the cloth. */
    gap: number;
    /** How far out from the middle the body can be. Past that is an arm. */
    reach?: number;
}

/** Across a strap: a flat top with its edges turned down. */
const STRAP_EDGES = [[-1, -0.004], [-0.92, 0.001], [0.92, 0.001], [1, -0.004]];

/** Rays start this far out from the middle of a loop, and must hit something before they get this near it. */
const RAY_START = 0.75;
const RAY_LENGTH = 0.74;

class BagFitter {
    private readonly mesh: PersonMesh;
    private readonly body: Body;
    private readonly detailed: boolean;
    private readonly clothes: Mesh;
    private readonly ray = new Raycaster();

    constructor(mesh: PersonMesh, body: Body, detailed: boolean) {
        this.mesh = mesh;
        this.body = body;
        this.detailed = detailed;
        this.clothes = new Mesh(mesh.toGeometry(), new MeshBasicMaterial({ side: DoubleSide }));
    }

    dispose(): void {
        this.clothes.geometry.dispose();
    }

    /** The person's own height for a height on the common figure. */
    private heightOf(y: number): number {
        return this.body.place([0, y, 0])[1];
    }

    private hits(from: Vec3, direction: Vec3): Intersection[] {
        this.ray.set(new Vector3(...from), new Vector3(...direction));
        return this.ray.intersectObject(this.clothes);
    }

    /** How far back the person's back is. */
    private backAt(y: number, x = 0): number {
        const hit = this.hits([x, y, -1], [0, 0, 1])[0];
        return hit ? -1 + hit.distance : -0.12;
    }

    private addStrap({ center, from, toward, start, end, steps, halfWidth, gap, reach = 0.4 }: Strap): void {
        const stops = Array.from({ length: steps + 1 }, (_, i) => {
            const angle = lerp(start, end, i / steps);
            const out = add(scale(from, cos(angle)), toward, sin(angle));
            const hit = this.hits(add(center, out, RAY_START), negate(out))
                .find(({ distance }) => distance < RAY_LENGTH && distance > RAY_START - reach);
            return { out, point: hit ? add(center, out, RAY_START - hit.distance + gap) : null };
        });
        // where there was nothing to lie on, it carries on from the last place there was
        let last = stops.find(({ point }) => point)?.point;
        if (!last) { return; }
        const points = stops.map(({ point }) => {
            last = point ?? last!;
            return last;
        });
        // pulled tight, it bridges hollows
        const outFrom = (i: number, out: Vec3) => dot(add(points[i], center, -1), out);
        for (let pass = 0; pass < 2; pass++) {
            for (let i = 1; i < steps; i++) {
                const { out } = stops[i];
                const here = outFrom(i, out);
                const between = (outFrom(i - 1, out) + outFrom(i + 1, out)) / 2;
                if (between > here) {
                    points[i] = add(points[i], out, between - here);
                }
            }
        }
        const side = norm(cross(from, toward));
        this.mesh.addGrid(points.map((point, i) => {
            const weights = torsoWeights(this.commonHeight(point[1]), point[0]);
            return STRAP_EDGES.map(([across, up]): GridPoint => ({
                position: add(add(point, side, across * halfWidth), stops[i].out, up),
                uv: swatch('bagTrim'),
                weights,
            }));
        }));
    }

    /** The other way round from heightOf, for anything above the hips. */
    private commonHeight(y: number): number {
        const hips = this.heightOf(0.9);
        return y < hips ? 0.9 : lerp(0.9, 1.75, (y - hips) / (this.heightOf(1.75) - hips));
    }

    addBackpack(): void {
        const { body, mesh, detailed } = this;
        const { type, wide } = body;
        const back = min(this.backAt(this.heightOf(1.35)), this.backAt(this.heightOf(1.2)), this.backAt(this.heightOf(1.3), 0.06));
        for (const side of [1, -1]) {
            // over the shoulder, then back under the arm
            this.addStrap({
                center: [side * type.shoulder * 0.5 * wide, this.heightOf(1.27), -0.02], from: [0, 1, 0], toward: [0, 0, 1],
                start: -1.25, end: 2.0, steps: detailed ? 30 : 14, halfWidth: 0.019, gap: 0.006,
            });
            this.addStrap({
                center: [0, this.heightOf(1.185), -0.02], from: [0, -0.05, 1], toward: [side, 0, 0],
                start: 0.46, end: 2.75, steps: detailed ? 24 : 12, halfWidth: 0.012, gap: 0.005, reach: type.chest[0] * wide + 0.055,
            });
        }
        const weights = weigh({ chest: 1 });
        addSoftBox(mesh, {
            center: [0, this.heightOf(1.245), back - 0.068], size: [0.142, 0.2, 0.082], square: 3.4, weights, detailed,
            // the painted front goes on the side away from the back
            uv(across, down) {
                const turned = (across + 0.5) % 1;
                return inArea('bag', turned === 0 && across > 0.4 ? 1 : turned, down);
            },
        });
        addSoftBox(mesh, {
            center: [0, this.heightOf(1.17), back - 0.148], size: [0.105, 0.085, 0.03], square: 3.2, weights, detailed,
            uv: () => swatch('bagTrim'),
        });
    }

    addCrossbody(): void {
        const { body, mesh, detailed } = this;
        this.addStrap({
            center: [0, this.heightOf(1.2), -0.01], from: norm([-body.type.shoulder * 0.62, 1.445 - 1.2, 0]), toward: [0, 0, 1],
            start: 0, end: TAU, steps: detailed ? 60 : 28, halfWidth: 0.013, gap: 0.005,
        });
        // on the hip, not on the arm outside it
        const hip = this.hits([0.8, this.heightOf(0.96), 0.06], [-1, 0, 0]).find(({ point }) => point.x < body.type.hip[0] * 1.6);
        addSoftBox(mesh, {
            center: [(hip ? hip.point.x : 0.2) + 0.025, this.heightOf(0.95), 0.045], size: [0.04, 0.075, 0.1], square: 3.4,
            weights: weigh({ hips: 1 }), detailed, uv: (across, down) => inArea('bag', across, down),
        });
    }

    addWaistPack(): void {
        const { body, mesh, detailed } = this;
        this.addStrap({
            center: [0, this.heightOf(1.02), 0], from: [0, 0, 1], toward: [1, 0, 0],
            start: 0, end: TAU, steps: detailed ? 44 : 22, halfWidth: 0.014, gap: 0.005, reach: body.outline(1.02)[0] + body.type.belly + 0.075,
        });
        const front = this.hits([0.04, this.heightOf(1.01), 1], [0, 0, -1])[0];
        addSoftBox(mesh, {
            center: [0.04, this.heightOf(1.005), (front ? front.point.z : 0.12) + 0.024], size: [0.1, 0.055, 0.036], square: 3, turn: 0.15,
            weights: weigh({ hips: 0.7, spine: 0.3 }), detailed, uv: (across, down) => inArea('bag', across, down),
        });
    }
}

export function addBag(mesh: PersonMesh, body: Body, kind: BagName, detailed: boolean): void {
    const fitter = new BagFitter(mesh, body, detailed);
    switch (kind) {
        case 'backpack': fitter.addBackpack(); break;
        case 'crossbody': fitter.addCrossbody(); break;
        case 'waist': fitter.addWaistPack(); break;
    }
    fitter.dispose();
}
