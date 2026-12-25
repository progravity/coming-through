// What the park stands in: the ground, a row of hills on each side, and the sky with its clouds. It moves along with the
// camera, in steps that don't show.
import { BackSide, Color, Group, type Material, Mesh, MeshBasicMaterial, ShaderMaterial, SphereGeometry } from 'three';
import { TAU } from '../../shared/math.ts';
import { pick, rng } from '../../shared/seeded-random.ts';
import { WHITE } from '../palette.ts';
import { ShapeKit } from '../shape-kit.ts';
import { type TileName, tileMeters } from '../tiles/tiles.ts';
import { PATH_EDGE } from './layout.ts';

const { cos, max, min, sin } = Math;

/** The ground reaches this far behind and ahead, and out to each side. */
const GROUND = { behind: 100, ahead: -120, side: 230 };

function flatStrip(kit: ShapeKit, left: number, right: number, y: number, color: string, tile: TileName): void {
    const { behind, ahead } = GROUND;
    const meters = tileMeters(tile);
    kit.put({
        points: [[left, y, behind], [right, y, behind], [right, y, ahead], [left, y, ahead]],
        normals: [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]],
        onTile: [[left / meters, -behind / meters], [right / meters, -behind / meters], [right / meters, -ahead / meters], [left / meters, -ahead / meters]],
        corners: [0, 1, 2, 0, 2, 3],
    }, { color, tile });
}

/** The path, the grass on both sides, and a curb between them. */
export function makeGround(material: Material): Mesh {
    const kit = new ShapeKit();
    flatStrip(kit, -PATH_EDGE, PATH_EDGE, 0, '#ecdcc0', 'pave');
    for (const side of [-1, 1]) {
        // from the nearer edge to the farther one, whichever is on the left
        const strip = (from: number, to: number, y: number, color: string, tile: TileName) => {
            flatStrip(kit, min(side * from, side * to), max(side * from, side * to), y, color, tile);
        };
        strip(6.2, GROUND.side, 0.012, '#9ccb74', 'grass');
        strip(5.98, 6.24, 0.02, '#cdb79c', 'plain');
    }
    const ground = new Mesh(kit.toGeometry(), material);
    ground.receiveShadow = true;
    ground.frustumCulled = false;
    return ground;
}

/** A row of hills on each side, one a mirror image of the other. */
export function makeHills(material: Material): Mesh[] {
    const kit = new ShapeKit();
    const random = rng(11);
    for (let i = 0; i < 15; i++) {
        const radius = 26 + random() * 16;
        kit.at([118 + random() * 26, -5, -168 + i * 24], () => {
            kit.puff([radius * 0.8, 13 + random() * 9, radius], {
                color: pick(random, ['#8fc26a', '#7fb868', '#9acb74']),
                tile: 'grass',
                around: 18,
                up: 9,
                lump: 0.05,
                seed: i,
            });
        });
    }
    const geometry = kit.toGeometry();
    return [1, -1].map((side) => {
        const hills = new Mesh(geometry, material);
        hills.scale.x = side;
        hills.frustumCulled = false;
        return hills;
    });
}

const SKY_VERTEX = 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const SKY_FRAGMENT = `varying float h; uniform vec3 a, b; void main() { gl_FragColor = vec4(mix(a, b, smoothstep(.02, .55, h)), 1.);
#include <colorspace_fragment>
}`;

/** A dome that's paler near the horizon, with a ring of clouds. */
export function makeSky(): Group {
    const sky = new Group();
    const dome = new Mesh(new SphereGeometry(180, 24, 16), new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { a: { value: new Color('#a9dcf0') }, b: { value: new Color('#5fb4e4') } },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
    }));
    // behind everything, whatever order it's drawn in
    dome.renderOrder = -2;
    dome.frustumCulled = false;
    sky.add(dome);

    const white = new MeshBasicMaterial({ color: WHITE, fog: false, transparent: true, opacity: 0.92 });
    const kit = new ShapeKit();
    cloud(kit);
    const geometry = kit.toGeometry();
    const random = rng(8);
    const away = 150;
    for (let i = 0; i < 11; i++) {
        const angle = i / 11 * TAU + random() * 0.4;
        const mesh = new Mesh(geometry, white);
        mesh.position.set(sin(angle) * away, 24 + random() * 34, cos(angle) * away);
        mesh.scale.setScalar(3 + random() * 3.2);
        mesh.scale.y *= 0.62;
        mesh.rotation.y = angle;
        mesh.renderOrder = -1;
        sky.add(mesh);
    }
    return sky;
}

function cloud(kit: ShapeKit): void {
    const random = rng(6);
    for (let i = 0; i < 4; i++) {
        kit.at([-3 + i * 2.1, random() * 0.8, random() - 0.5], () => {
            kit.puff([1.6 + random(), 1.0 + random() * 0.5, 1.4], { color: WHITE, around: 14, up: 9, lump: 0.06, seed: i });
        });
    }
}
