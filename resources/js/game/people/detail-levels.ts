// Detail levels. Each finished person gets three simpler versions, made automatically from the full one: first drop what can
// never be seen (skin under a jacket, scalp under hair), then merge points where it changes the shape least. All versions
// share one set of vertices and one texture, so they cost almost no memory and any new clothing gets them for free.
import {
    BufferAttribute, BufferGeometry, Color, DoubleSide, GLSL3, Mesh, NearestFilter, OrthographicCamera, RawShaderMaterial, Scene,
    WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import type { Person } from './person.ts';
import { simplify } from './simplify.ts';

/** How many triangles each level has, after the full one. */
export const LEVEL_TRIANGLES = [6500, 2300, 850];

/** What detail levels add to a person. */
export interface Levels {
    /** The full version, then the simpler ones. */
    lods: BufferGeometry[];
    /** The simpler ones again, for casting shadows: stage/actor.ts empties their draw range on screen, so they need geometries of their own. */
    shades: BufferGeometry[];
    /** How many triangles each of `lods` has. */
    lodTris: number[];
}

/** The same vertices joined into other triangles. */
function withTriangles(geometry: BufferGeometry, index: BufferAttribute): BufferGeometry {
    const other = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
        other.setAttribute(name, attribute);
    }
    other.setIndex(index);
    return other;
}

/** Pictures are taken from this many directions, spread evenly from above to a little below. */
const VIEWS = 20;
const GOLDEN_ANGLE = 2.39996;
const PICTURE = 384;
/** The middle of a person. */
const MIDDLE = 0.95;

export class DetailLevels {
    private readonly renderer: WebGLRenderer;
    private readonly target = new WebGLRenderTarget(PICTURE, PICTURE, { minFilter: NearestFilter, magFilter: NearestFilter });
    private readonly pixels = new Uint8Array(PICTURE * PICTURE * 4);
    private readonly camera = new OrthographicCamera(-1.02, 1.02, 1.02, -1.02, 0.1, 8);
    private readonly scene = new Scene();
    /** Draws every triangle in a color that is its own number. */
    private readonly numbered = new RawShaderMaterial({
        glslVersion: GLSL3,
        side: DoubleSide,
        vertexShader: `in vec3 position;
uniform mat4 projectionMatrix, modelViewMatrix;
flat out int id;
void main() {
  id = gl_VertexID / 3 + 1;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
        fragmentShader: `precision highp float;
precision highp int;
flat in int id;
out vec4 o;
void main() {
  o = vec4(float(id & 255), float((id >> 8) & 255), float((id >> 16) & 255), 255.) / 255.;
}`,
    });

    constructor(renderer: WebGLRenderer) {
        this.renderer = renderer;
    }

    addTo<P extends Pick<Person, 'geo'>>(person: P): P & Levels {
        const { geo } = person;
        const simpler = simplify(geo, this.seenTriangles(geo), LEVEL_TRIANGLES)
            .map((indices) => withTriangles(geo, new BufferAttribute(indices, 1)));
        const lods = [geo, ...simpler];
        return Object.assign(person, {
            lods,
            shades: simpler.map((level) => withTriangles(level, level.index!)),
            lodTris: lods.map((level) => level.index!.count / 3),
        });
    }

    /** Marks the triangles that show up from anywhere around, by drawing them all from every side. */
    private seenTriangles(geometry: BufferGeometry): Uint8Array {
        const mesh = new Mesh(separateTriangles(geometry), this.numbered);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        const seen = new Uint8Array(geometry.index!.count / 3);
        this.borrowRenderer(() => {
            for (let view = 0; view < VIEWS; view++) {
                this.drawFrom(view);
                this.noteSeen(seen);
            }
        });
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        return seen;
    }

    /** Draws into our own picture, then leaves the renderer as it was. */
    private borrowRenderer(draw: () => void): void {
        const { renderer } = this;
        const target = renderer.getRenderTarget();
        const color = renderer.getClearColor(new Color());
        const alpha = renderer.getClearAlpha();
        const shadows = renderer.shadowMap.enabled;
        renderer.shadowMap.enabled = false;
        renderer.setClearColor(0, 0);
        renderer.setRenderTarget(this.target);
        draw();
        renderer.setRenderTarget(target);
        renderer.setClearColor(color, alpha);
        renderer.shadowMap.enabled = shadows;
    }

    private drawFrom(view: number): void {
        const { camera, renderer } = this;
        const height = 1 - (view + 0.5) / VIEWS * 1.75;
        const radius = Math.sqrt(1 - height * height);
        const angle = view * GOLDEN_ANGLE;
        camera.position.set(Math.cos(angle) * radius * 4, MIDDLE + height * 4, Math.sin(angle) * radius * 4);
        camera.lookAt(0, MIDDLE, 0);
        renderer.clear();
        renderer.render(this.scene, camera);
    }

    private noteSeen(seen: Uint8Array): void {
        const { pixels } = this;
        this.renderer.readRenderTargetPixels(this.target, 0, 0, PICTURE, PICTURE, pixels);
        for (let i = 0; i < pixels.length; i += 4) {
            const id = pixels[i] | (pixels[i + 1] << 8) | (pixels[i + 2] << 16);
            if (id) {
                seen[id - 1] = 1;
            }
        }
    }
}

/** Every triangle with three vertices of its own, so that the shader can number them. */
function separateTriangles(geometry: BufferGeometry): BufferGeometry {
    const indices = geometry.index!.array;
    const from = geometry.attributes.position.array;
    const positions = new Float32Array(indices.length * 3);
    for (let i = 0; i < indices.length; i++) {
        for (let k = 0; k < 3; k++) {
            positions[i * 3 + k] = from[indices[i] * 3 + k];
        }
    }
    const separate = new BufferGeometry();
    separate.setAttribute('position', new BufferAttribute(positions, 3));
    return separate;
}
