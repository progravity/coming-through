// The shapes everything in the park is made of. Each has a simpler version, with fewer triangles, which the kit makes instead
// when it's building something for far away.
import { CatmullRomCurve3, ExtrudeGeometry, Shape, Vector2, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../shared/math.ts';
import { cross, norm, type Vec3 } from '../shared/vectors.ts';
import { type Look, MeshBuilder, type Triangles } from './mesh-builder.ts';
import { tileMeters } from './tiles/tiles.ts';

const { abs, cos, hypot, max, min, PI, round, sin } = Math;

export type Point2 = [number, number];

type Face = 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-';

export interface BoxLook extends Look {
    /** How round its edges are, in meters. */
    round?: number;
    /** More steps in each round edge, for big ones seen close up. */
    fine?: boolean;
    /** How wide the top is against the bottom. */
    taper?: number;
    /** Sides nobody can see. */
    skip?: Face[];
    /** Stands its tile on end. */
    onEnd?: boolean;
}

export interface SpinLook extends Look {
    /** How many flat sides make up the circle. */
    sides?: number;
    /** Pushes the outline in and out: 1 leaves it alone. */
    wave?: (angle: number, height: number) => number;
    /** Corners in the profile sharper than this stay sharp: the cosine of the angle. -1 smooths them all. */
    crease?: number;
    /** The angle it starts at, which matters when there are few sides. */
    from?: number;
}

export interface BallLook extends SpinLook {
    rings?: number;
    /** How tall it is against its width. */
    squash?: number;
}

export interface CylinderLook extends SpinLook {
    bevel?: number;
    topRadius?: number;
}

export interface TubeLook extends Look {
    /** How many pieces along it, and how many sides round it. */
    steps?: number;
    sides?: number;
    /** The end joins the start. */
    closed?: boolean;
    /** How tightly it bends at each point. 0 is straight between them. */
    tension?: number;
    /** Too thin to see from far away, but kept there anyway. */
    keep?: boolean;
}

export interface SheetLook extends Look {
    onTile?: (u: number, v: number) => Point2;
}

export interface CutLook extends Look {
    /** How far its edges are cut back, in how many steps, and how many pieces each curve has. */
    bevel?: number;
    bevelSteps?: number;
    curveSteps?: number;
}

export interface PuffLook extends Look {
    /** How many pieces round it, and from bottom to top. */
    around?: number;
    up?: number;
    /** How lumpy it is, and which lumps. */
    lump?: number;
    seed?: number;
}

/** A radius, or one that changes along the tube from 0 to 1. */
type Radius = number | ((t: number) => number);

/** Tubes thinner than this can't be seen from far away. */
const HAIRLINE = 0.021;

/** Darkens a surface toward the ground: `darkest` there, and as painted from `height` up. */
export const groundShade = (height = 0.5, darkest = 0.82) => (point: Vec3): number => lerp(darkest, 1, smoothstep(0, height, point[1]));

const noTriangles = (): Triangles => ({ points: [], normals: [], onTile: [], corners: [] });

/** Joins a grid of points into triangles, `across` pieces wide and `up` pieces high. */
function joinGrid(corners: number[], across: number, up: number): void {
    for (let j = 0; j < up; j++) {
        for (let i = 0; i < across; i++) {
            const a = j * (across + 1) + i;
            corners.push(a, a + 1, a + across + 2, a, a + across + 2, a + across + 1);
        }
    }
}

export class ShapeKit extends MeshBuilder {
    /** A box with soft edges, standing on y = 0. */
    box(width: number, height: number, depth: number, look: BoxLook = {}): void {
        const { fine, onEnd, skip, taper = 1, tile = 'plain' } = look;
        // only big curves are worth keeping from far away
        const sharp = this.simple && !(look.round! > 0.25);
        const round = sharp ? 0 : min(look.round ?? 0.03, width * 0.49, height * 0.49, depth * 0.49);
        const meters = tileMeters(tile);
        const sizes = [width, height, depth];
        const mesh = noTriangles();

        /** Where to put points along an edge: closer together where it curves. */
        const along = (size: number): number[] => {
            const half = size / 2;
            if (!round) { return [-half, half]; }
            if (fine && !this.simple) { return [-half, -half + round * 0.32, -half + round, half - round, half - round * 0.32, half]; }
            return [-half, -half + round, half - round, half];
        };
        const addPoint = (axis: number, side: number, p: Vec3): void => {
            const inside = p.map((x, i) => clamp(x, -sizes[i] / 2 + round, sizes[i] / 2 - round));
            const normal: Vec3 = round
                ? norm([p[0] - inside[0], p[1] - inside[1], p[2] - inside[2]])
                : [axis === 0 ? side : 0, axis === 1 ? side : 0, axis === 2 ? side : 0];
            const point: Vec3 = [inside[0] + normal[0] * round, inside[1] + normal[1] * round + height / 2, inside[2] + normal[2] * round];
            if (taper !== 1) {
                const narrower = lerp(1, taper, point[1] / height);
                point[0] *= narrower;
                point[2] *= narrower;
            }
            let u = axis === 1 ? p[0] : axis === 0 ? -side * p[2] : side * p[0];
            let v = axis === 1 ? -p[2] : p[1] + height / 2;
            if (meters) {
                u /= meters;
                v /= meters;
            } else {
                // a picture fills the whole face
                u = u / (axis === 0 ? depth : width) + 0.5;
                v = axis === 1 ? v / depth + 0.5 : v / height;
            }
            mesh.points.push(point);
            mesh.normals.push(normal);
            mesh.onTile.push(onEnd ? [v, u] : [u, v]);
        };

        for (const axis of [0, 1, 2]) {
            for (const side of [1, -1]) {
                if (skip?.includes(`${'xyz'[axis]}${side > 0 ? '+' : '-'}` as Face)) { continue; }
                const across = (axis + 1) % 3;
                const up = (axis + 2) % 3;
                const columns = along(sizes[across]);
                const rows = along(sizes[up]);
                const first = mesh.points.length;
                for (const y of rows) {
                    for (const x of columns) {
                        const p: Vec3 = [0, 0, 0];
                        p[axis] = side * sizes[axis] / 2;
                        p[across] = x;
                        p[up] = y;
                        addPoint(axis, side, p);
                    }
                }
                const wide = columns.length;
                for (let j = 0; j < rows.length - 1; j++) {
                    for (let i = 0; i < wide - 1; i++) {
                        const a = first + j * wide + i;
                        if (side > 0) {
                            mesh.corners.push(a, a + 1, a + wide + 1, a, a + wide + 1, a + wide);
                        } else {
                            mesh.corners.push(a, a + wide + 1, a + 1, a, a + wide, a + wide + 1);
                        }
                    }
                }
            }
        }
        this.put(mesh, look);
    }

    /** A profile of [radius, height] points spun round the y axis. */
    spin(profile: Point2[], look: SpinLook = {}): void {
        const { crease = 0.6, from = 0, tile = 'plain', wave } = look;
        const wanted = look.sides || 14;
        const sides = this.simple ? max(4, round(wanted * (wave ? 0.75 : 0.55))) : wanted;
        const meters = tileMeters(tile) || 1;
        const widest = max(...profile.map(([radius]) => radius));
        const repeats = max(1, round(TAU * widest / meters));
        const mesh = noTriangles();
        let last = -1;
        for (const ring of profileRings(profile, crease)) {
            if (!ring) {
                last = -1;
                continue;
            }
            const { point: [radius, height], normal: [outward, upward], length } = ring;
            const first = mesh.points.length;
            for (let i = 0; i <= sides; i++) {
                const angle = from + TAU * i / sides;
                const push = wave ? wave(angle, height) : 1;
                mesh.points.push([sin(angle) * radius * push, height, cos(angle) * radius * push]);
                mesh.normals.push([sin(angle) * outward, upward, cos(angle) * outward]);
                mesh.onTile.push([i / sides * repeats, length / meters]);
            }
            if (last >= 0) {
                for (let i = 0; i < sides; i++) {
                    const below = last + i;
                    const above = first + i;
                    mesh.corners.push(below, below + 1, above + 1, below, above + 1, above);
                }
            }
            last = first;
        }
        this.put(mesh, { rim: true, ...look });
    }

    cylinder(radius: number, height: number, look: CylinderLook = {}): void {
        const bevel = min(look.bevel ?? 0.015, radius * 0.5, height * 0.4);
        const top = look.topRadius ?? radius;
        this.spin([[0, 0], [radius - bevel, 0], [radius, bevel], [top, height - bevel], [top - bevel, height], [0, height]], look);
    }

    ball(radius: number, look: BallLook = {}): void {
        const rings = look.rings || 8;
        const profile = Array.from({ length: rings + 1 }, (_, i): Point2 => {
            const angle = -PI / 2 + PI * i / rings;
            return [cos(angle) * radius, sin(angle) * radius * (look.squash || 1)];
        });
        profile[0][0] = 0;
        profile[rings][0] = 0;
        this.spin(profile, { crease: -1, ...look });
    }

    /** A rope, rail or stem along points. */
    tube(through: Vec3[], radius: Radius, look: TubeLook = {}): void {
        const thickness = typeof radius === 'number' ? radius : Infinity;
        if (this.simple && !look.keep && thickness < HAIRLINE) { return; }
        const curve = new CatmullRomCurve3(through.map((p) => new Vector3(...p)), !!look.closed, 'catmullrom', look.tension ?? 0.5);
        const wanted = look.steps || max(4, (through.length - 1) * 4);
        const steps = this.simple && wanted > 2 ? max(2, round(wanted * 0.5)) : wanted;
        const farSides = thickness < 0.1 ? 3 : 5;
        const sides = this.simple ? farSides : look.sides || 7;
        const meters = tileMeters(look.tile ?? 'plain') || 1;
        const middles = curve.getPoints(steps);
        const directions = middles.map((_, i) => middles[min(steps, i + 1)].clone().sub(middles[max(0, i - 1)]).normalize());
        const mesh = noTriangles();
        // carried along from ring to ring, so the tube doesn't twist
        let up = new Vector3(0, 1, 0);
        if (abs(directions[0].y) > 0.9) {
            up.set(1, 0, 0);
        }
        let length = 0;
        middles.forEach((middle, i) => {
            if (i) {
                length += middle.distanceTo(middles[i - 1]);
            }
            const side = up.clone().cross(directions[i]).normalize();
            up = directions[i].clone().cross(side).normalize();
            const thick = typeof radius === 'function' ? radius(i / steps) : radius;
            for (let j = 0; j <= sides; j++) {
                const angle = j / sides * TAU;
                const out = side.clone().multiplyScalar(cos(angle)).addScaledVector(up, sin(angle));
                mesh.points.push([middle.x + out.x * thick, middle.y + out.y * thick, middle.z + out.z * thick]);
                mesh.normals.push([out.x, out.y, out.z]);
                mesh.onTile.push([length / meters, j / sides]);
            }
        });
        joinGrid(mesh.corners, sides, steps);
        this.put(mesh, { rim: true, ...look });
    }

    /** Cloth, or any curved surface: `surface` turns u and v, from 0 to 1, into a point. */
    sheet(surface: (u: number, v: number) => Vec3, across: number, up: number, look: SheetLook = {}): void {
        const columns = this.simple ? max(1, round(across * 0.5)) : across;
        const rows = this.simple ? max(1, round(up * 0.5)) : up;
        const nearby = 1e-3;
        const mesh = noTriangles();
        for (let j = 0; j <= rows; j++) {
            for (let i = 0; i <= columns; i++) {
                const u = i / columns;
                const v = j / rows;
                mesh.points.push(surface(u, v));
                mesh.normals.push(facing(
                    surface(min(1, u + nearby), v),
                    surface(max(0, u - nearby), v),
                    surface(u, min(1, v + nearby)),
                    surface(u, max(0, v - nearby)),
                ));
                mesh.onTile.push(look.onTile ? look.onTile(u, v) : [u, v]);
            }
        }
        joinGrid(mesh.corners, columns, rows);
        this.put(mesh, look);
    }

    /** A flat outline given thickness, facing +z, with its middle on z = 0. */
    cut(outline: Shape | Point2[], depth: number, look: CutLook = {}): void {
        const shape = outline instanceof Shape ? outline : new Shape(outline.map((p) => new Vector2(...p)));
        const bevel = this.simple ? 0 : look.bevel ?? 0.03;
        const solid = new ExtrudeGeometry(shape, {
            depth: max(0.001, depth - 2 * bevel),
            bevelEnabled: bevel > 0,
            bevelThickness: bevel,
            bevelSize: bevel,
            bevelOffset: -bevel,
            bevelSegments: look.bevelSteps || 2,
            curveSegments: this.simple ? 3 : look.curveSteps || 10,
        });
        const { position, normal } = solid.attributes;
        const meters = tileMeters(look.tile ?? 'plain') || 1;
        const mesh = noTriangles();
        for (let i = 0; i < position.count; i++) {
            mesh.points.push([position.getX(i), position.getY(i), position.getZ(i) - depth / 2 + bevel]);
            mesh.normals.push([normal.getX(i), normal.getY(i), normal.getZ(i)]);
            mesh.onTile.push([position.getX(i) / meters, position.getY(i) / meters]);
            mesh.corners.push(i);
        }
        solid.dispose();
        this.put(mesh, look);
    }

    /** Leaves, clouds and hills: a lumpy ball, with a radius along each of x, y and z. */
    puff([radiusX, radiusY, radiusZ]: Vec3, look: PuffLook = {}): void {
        const { lump = 0.13, seed = 0 } = look;
        const fewer = radiusX > 0.8 ? 0.62 : 0.5;
        const around = this.simple ? max(5, round((look.around || 16) * fewer)) : look.around || 16;
        const up = this.simple ? max(3, round((look.up || 10) * fewer)) : look.up || 10;
        const meters = tileMeters(look.tile ?? 'plain') || 1;
        // Every point is worked out along with four around it, for the way it faces. The park has a great many of them, so what a
        // whole column or row shares is only worked out once.
        const nearby = 0.012;
        const column = (u: number) => ({ sideways: sin(u * TAU), forward: cos(u * TAU) });
        const row = (v: number) => {
            const height = -PI / 2 + v * PI;
            const y = sin(height);
            return { width: cos(height), y, lumps: sin(y * 4.3 + seed * 2) };
        };
        const surface = ({ sideways, forward }: ReturnType<typeof column>, { width, y, lumps: across }: ReturnType<typeof row>): Vec3 => {
            const x = width * sideways;
            const z = width * forward;
            const lumps = sin(x * 5 + seed) * across + sin(z * 5.2 + seed * 3) * 0.8 + 0.6 * sin(x * 9 + y * 8 + seed);
            const size = 1 + lump * lumps;
            return [x * radiusX * size, y * radiusY * size, z * radiusZ * size];
        };
        const columns = Array.from({ length: around + 1 }, (_, i) => {
            const u = i / around;
            return { u, here: column(u), right: column(u + nearby), left: column(u - nearby) };
        });
        const mesh = noTriangles();
        for (let j = 0; j <= up; j++) {
            const v = j / up;
            const here = row(v);
            const above = row(min(1, v + nearby));
            const below = row(max(0, v - nearby));
            for (const { u, here: middle, right, left } of columns) {
                mesh.points.push(surface(middle, here));
                // every point meets at the poles
                mesh.normals.push(j === 0 ? [0, -1, 0] : j === up ? [0, 1, 0]
                    : facing(surface(right, here), surface(left, here), surface(middle, above), surface(middle, below)));
                mesh.onTile.push([u * max(1, round(TAU * radiusX / meters)), v * PI * radiusY / meters]);
            }
        }
        joinGrid(mesh.corners, around, up);
        this.put(mesh, { rim: true, ...look });
    }
}

/** The way a surface faces, from points a little to each side of a spot and above and below it. */
const facing = (right: Vec3, left: Vec3, above: Vec3, below: Vec3): Vec3 => norm(cross(
    [right[0] - left[0], right[1] - left[1], right[2] - left[2]],
    [above[0] - below[0], above[1] - below[1], above[2] - below[2]],
));

interface Ring {
    point: Point2;
    normal: Point2;
    /** How far along the profile it is. */
    length: number;
}

/** One ring for each point of a profile. Sharp corners get two, with a null between them where the surface breaks. */
function profileRings(profile: Point2[], crease: number): (Ring | null)[] {
    const slopes = profile.slice(1).map(([radius, height], i) => {
        const dx = radius - profile[i][0];
        const dy = height - profile[i][1];
        const length = hypot(dx, dy) || 1;
        return { normal: [dy / length, -dx / length] as Point2, length };
    });
    const rings: (Ring | null)[] = [];
    let length = 0;
    profile.forEach((point, i) => {
        const before = slopes[i - 1]?.normal;
        const after = slopes[i]?.normal;
        if (i) {
            length += slopes[i - 1].length;
        }
        if (before && after && before[0] * after[0] + before[1] * after[1] < crease) {
            rings.push({ point, normal: before, length }, null, { point, normal: after, length });
            return;
        }
        const normal = before && after ? [before[0] + after[0], before[1] + after[1]] : before || after;
        // At the two ends the piece's length is counted too. That only changes the last bit, once `put` has made the normal one
        // long, but the recordings of the park include it.
        const extra = before && after ? 0 : (slopes[i - 1] ?? slopes[i]).length;
        const size = hypot(normal[0], normal[1], extra) || 1;
        rings.push({ point, normal: [normal[0] / size, normal[1] / size], length });
    });
    return rings;
}
