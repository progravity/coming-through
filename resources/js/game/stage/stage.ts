// What's drawn and from where: the scene, its light and the camera. screen.ts draws it.
import {
    AmbientLight, CircleGeometry, Color, DirectionalLight, Fog, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, ShadowMaterial,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/** Where it's shown on the page. */
export type Viewport = Pick<HTMLElement, 'clientWidth' | 'clientHeight'>;

const SKY = '#a9dcf0';
const STUDIO = '#79c7c1';

/** How wide the camera sees outside the game, in degrees. */
const RESTING_FOV = 28;

export class Stage {
    readonly viewport: Viewport;
    readonly scene = new Scene();
    readonly camera = new PerspectiveCamera(RESTING_FOV, 1, 0.1, 420);
    /** Turning the camera by hand, while nobody is playing. */
    readonly controls: OrbitControls;
    readonly sun = new DirectionalLight('#fff0d8', 1.78);
    /** The plain floor for looking at one thing, and the park. Only one of them shows. */
    readonly studio = new Group();
    readonly plaza = new Group();

    /** Without a canvas the camera can't be turned by hand. */
    constructor(viewport: Viewport, canvas: HTMLCanvasElement | null) {
        this.viewport = viewport;
        const { camera, plaza, scene, studio, sun } = this;
        this.controls = new OrbitControls(camera, canvas);
        this.controls.enableDamping = true;
        this.controls.maxPolarAngle = 1.62;
        this.controls.minDistance = 0.8;
        this.controls.maxDistance = 40;
        scene.add(new AmbientLight('#aeb4e6', 2.25), sun, sun.target);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.normalBias = 0.02;
        sun.shadow.bias = -0.0006;
        sun.shadow.radius = 1.2;
        scene.add(studio, plaza);
        studio.add(...makeStudioFloor());
    }

    /** Shows the park or the studio. */
    show(place: 'park' | 'studio'): void {
        const { plaza, scene, studio } = this;
        const park = place === 'park';
        studio.visible = !park;
        plaza.visible = park;
        scene.background = new Color(park ? SKY : STUDIO);
        scene.fog = park ? new Fog(SKY, 28, 68) : null;
    }

    /** Puts the sun where shadows fall within `reach` of a spot. */
    lightAround(x: number, z: number, reach: number): void {
        const { sun } = this;
        sun.position.set(x + 4, 8, z + 6);
        sun.target.position.set(x, 0.8, z);
        const { camera } = sun.shadow;
        camera.left = -reach;
        camera.right = reach;
        camera.top = reach * 0.7;
        camera.bottom = -reach * 0.7;
        camera.near = 1;
        camera.far = 40;
        camera.updateProjectionMatrix();
    }

    /** Puts the camera where it watches the crowd from while nobody is playing. */
    watchCrowd(): void {
        const { camera } = this;
        camera.clearViewOffset();
        camera.fov = RESTING_FOV;
        camera.updateProjectionMatrix();
        this.lookFrom([0.6, 2, 12], [0, 1, 0]);
    }

    lookFrom(position: [number, number, number], target: [number, number, number]): void {
        this.camera.position.set(...position);
        this.controls.target.set(...target);
        this.controls.update();
    }
}

function makeStudioFloor(): Mesh[] {
    const floor = new Mesh(new CircleGeometry(40, 48), new MeshBasicMaterial({ color: STUDIO }));
    floor.rotation.x = -Math.PI / 2;
    const shadow = new Mesh(new CircleGeometry(40, 32), new ShadowMaterial({ color: '#1c4a5c', opacity: 0.3 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    shadow.receiveShadow = true;
    return [floor, shadow];
}
