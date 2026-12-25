// Soft round shadows for people whose real one isn't worth drawing. They're drawn together in one go.
import { CanvasTexture, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, type Scene, Vector3 } from 'three';
import { BODY_TYPES } from '../people/body-types.ts';
import type { Actor } from './actor.ts';

const { atan2, cos, PI, sin } = Math;

/** Makes a canvas of a size in pixels. It's square without a height. */
export type NewCanvas = (width: number, height?: number) => HTMLCanvasElement;

/** The most people there can be. */
export const MOST_PEOPLE = 400;

/** Which way shadows fall. The sun stands at 4, 6 from what it lights; see stage.ts. */
const SHADOW_HEADING = atan2(-4, -6);
/** How long a shadow is for each meter someone is tall, how far along it its middle is, and how wide it is. */
const SHAPE = { length: 1.62, middle: 0.47, longer: 1.1, width: 0.5 };
/** Just above the ground. */
const HEIGHT = 0.008;

export class BlobShadows {
    private readonly mesh: InstancedMesh;
    private count = 0;
    private readonly matrix = new Matrix4();
    private readonly turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), SHADOW_HEADING);
    private readonly position = new Vector3();
    private readonly scale = new Vector3();

    constructor(scene: Scene, newCanvas: NewCanvas) {
        const material = new MeshBasicMaterial({ map: paintBlob(newCanvas), color: '#56506e', transparent: true, opacity: 0.42, depthWrite: false });
        this.mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-PI / 2), material, MOST_PEOPLE);
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.mesh.renderOrder = 1;
        scene.add(this.mesh);
    }

    show(on: boolean): void {
        this.mesh.visible = on;
    }

    /** Starts again with none. */
    begin(): void {
        this.count = 0;
    }

    add({ x, z, size, body }: Actor): void {
        const scale = size * BODY_TYPES[body.o.type].tall;
        const length = SHAPE.length * scale;
        this.position.set(x + sin(SHADOW_HEADING) * length * SHAPE.middle, HEIGHT, z + cos(SHADOW_HEADING) * length * SHAPE.middle);
        this.matrix.compose(this.position, this.turn, this.scale.set(SHAPE.width * scale, 1, length * SHAPE.longer));
        this.mesh.setMatrixAt(this.count, this.matrix);
        this.count++;
    }

    finish(): void {
        this.mesh.count = this.count;
        this.mesh.instanceMatrix.needsUpdate = true;
    }
}

function paintBlob(newCanvas: NewCanvas): CanvasTexture {
    const canvas = newCanvas(64);
    const context = canvas.getContext('2d')!;
    const fade = context.createRadialGradient(32, 32, 8, 32, 32, 31);
    fade.addColorStop(0, '#fff');
    fade.addColorStop(0.7, '#fff');
    fade.addColorStop(1, '#fff0');
    context.fillStyle = fade;
    context.fillRect(0, 0, 64, 64);
    return new CanvasTexture(canvas);
}
