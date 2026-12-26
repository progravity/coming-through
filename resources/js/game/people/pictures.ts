// Pictures that show which of someone's triangles can be seen at all, made by drawing them from every side with each triangle in a color that is
// its own number. The graphics chip draws all the pictures and they're fetched together once it's done, so the page never waits.
import {
    BufferAttribute, BufferGeometry, Color, DoubleSide, GLSL3, Mesh, NearestFilter, OrthographicCamera, RawShaderMaterial, Scene,
    Vector3, type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { Vec3 } from '../shared/vectors.ts';
import type { LooseTriangles, Pictures } from './person-parts.ts';

/** Pictures are taken from this many directions, spread evenly from above to a little below. */
const VIEWS = 20;
const GOLDEN_ANGLE = 2.39996;
const PICTURE = 384;
/** The middle of a person. */
const MIDDLE = 0.95;
/** Every pixel is a triangle's number in three bytes, and one for whether there's a triangle at all. */
const BYTES = 4;
/** People whose pictures are being taken at once. Each needs some megabytes until they're read. */
const AT_ONCE = 2;
/** How often to ask the graphics chip whether it's done, in milliseconds. */
const ASK_EVERY = 2;

/** The part of a picture that someone is in. */
interface Frame {
    x: number;
    y: number;
    width: number;
    height: number;
}

export class Photographer {
    private readonly renderer: WebGLRenderer;
    private readonly target = new WebGLRenderTarget(PICTURE, PICTURE, { minFilter: NearestFilter, magFilter: NearestFilter });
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
    private busy = 0;
    private readonly waiting: (() => void)[] = [];

    constructor(renderer: WebGLRenderer) {
        this.renderer = renderer;
    }

    /** Takes someone's pictures from all around, one after another in one list of pixels. `markSeen` in person-parts.ts reads them. */
    async take(triangles: LooseTriangles): Promise<Pictures> {
        if (this.busy === AT_ONCE) {
            await new Promise<void>((resolve) => { this.waiting.push(resolve); });
        }
        this.busy++;
        try {
            return await this.takePictures(triangles);
        } finally {
            this.busy--;
            this.waiting.shift()?.();
        }
    }

    private async takePictures({ positions, low, high }: LooseTriangles): Promise<Pictures> {
        const gl = this.renderer.getContext() as WebGL2RenderingContext;
        const frames = Array.from({ length: VIEWS }, (_, view) => this.frameFrom(view, low, high));
        const pixelCount = frames.reduce((sum, { width, height }) => sum + width * height, 0);
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(positions, 3));
        const mesh = new Mesh(geometry, this.numbered);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, pixelCount * BYTES, gl.STREAM_READ);
        this.borrowRenderer(() => {
            let at = 0;
            frames.forEach(({ x, y, width, height }, view) => {
                this.pointCamera(view);
                this.renderer.clear();
                this.renderer.render(this.scene, this.camera);
                gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, at);
                at += width * height * BYTES;
            });
        });
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        this.scene.remove(mesh);
        geometry.dispose();

        await finished(gl);
        const pixels = new Uint32Array(pixelCount);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.deleteBuffer(buffer);
        return pixels;
    }

    /** Lets go of what the pictures took. */
    dispose(): void {
        this.target.dispose();
        this.numbered.dispose();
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

    private pointCamera(view: number): void {
        const { camera } = this;
        const height = 1 - (view + 0.5) / VIEWS * 1.75;
        const radius = Math.sqrt(1 - height * height);
        const angle = view * GOLDEN_ANGLE;
        camera.position.set(Math.cos(angle) * radius * 4, MIDDLE + height * 4, Math.sin(angle) * radius * 4);
        camera.lookAt(0, MIDDLE, 0);
    }

    /** Where in a picture everything between two corners is, with a pixel to spare. */
    private frameFrom(view: number, low: Vec3, high: Vec3): Frame {
        this.pointCamera(view);
        this.camera.updateMatrixWorld();
        const corner = new Vector3();
        let [left, bottom, right, top] = [PICTURE, PICTURE, 0, 0];
        for (let i = 0; i < 8; i++) {
            corner.set(i & 1 ? low[0] : high[0], i & 2 ? low[1] : high[1], i & 4 ? low[2] : high[2]).project(this.camera);
            left = Math.min(left, (corner.x + 1) / 2 * PICTURE);
            right = Math.max(right, (corner.x + 1) / 2 * PICTURE);
            bottom = Math.min(bottom, (corner.y + 1) / 2 * PICTURE);
            top = Math.max(top, (corner.y + 1) / 2 * PICTURE);
        }
        const x = Math.max(0, Math.floor(left) - 1);
        const y = Math.max(0, Math.floor(bottom) - 1);
        return { x, y, width: Math.min(PICTURE, Math.ceil(right) + 1) - x, height: Math.min(PICTURE, Math.ceil(top) + 1) - y };
    }
}

/** Waits until the graphics chip has done everything asked of it so far. */
async function finished(gl: WebGL2RenderingContext): Promise<void> {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    // without a fence, as when the chip has been lost, reading the pictures waits for them instead
    if (!fence) { return; }
    gl.flush();
    for (;;) {
        await new Promise<void>((resolve) => { setTimeout(resolve, ASK_EVERY); });
        const state = gl.clientWaitSync(fence, 0, 0);
        if (state !== gl.TIMEOUT_EXPIRED) { break; }
    }
    gl.deleteSync(fence);
}
