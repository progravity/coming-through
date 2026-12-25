// Drawing the stage onto the page, at a sharpness the graphics chip can keep up with.
import { PCFShadowMap, WebGLRenderer } from 'three';
import type { Stage } from './stage.ts';

/** Nothing is drawn sharper than this many pixels to each of the page's. */
const SHARPEST = 2;
/** Below this many frames a second, for more than this many checks in a row, sharpness goes down by a step, but not under 1. */
const SLOW = { rate: 50, checks: 3, step: 0.25, least: 1 };

export class Screen {
    readonly renderer: WebGLRenderer;
    /** The screen's own sharpness, and the one in use. */
    readonly full = Math.min(SHARPEST, devicePixelRatio);
    sharpness = this.full;
    private readonly element: HTMLElement;
    private slowChecks = 0;

    constructor(element: HTMLElement) {
        this.element = element;
        const renderer = new WebGLRenderer({ antialias: true, stencil: true });
        renderer.setPixelRatio(this.full);
        // each frame is counted as a whole, whatever it's drawn in
        renderer.info.autoReset = false;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = PCFShadowMap;
        element.append(renderer.domElement);
        this.renderer = renderer;
    }

    fit(): void {
        this.renderer.setSize(this.element.clientWidth, this.element.clientHeight, false);
    }

    /** Uses a sharpness from now on, or the screen's own. */
    setSharpness(sharpness: number = this.full): void {
        this.slowChecks = 0;
        this.use(sharpness);
    }

    /** Goes back to the screen's own sharpness, without forgetting how slow it has been. */
    restoreSharpness(): void {
        if (this.sharpness !== this.full) { this.use(this.full); }
    }

    /**
     * If the graphics chip can't keep up, draws slightly fewer pixels rather than drop frames. Called with the frame rate every
     * so often. With `mayLower` off it only keeps count.
     */
    adapt(framesPerSecond: number, mayLower: boolean): void {
        this.slowChecks = framesPerSecond < SLOW.rate ? this.slowChecks + 1 : 0;
        if (mayLower && this.slowChecks > SLOW.checks && this.sharpness > SLOW.least) {
            this.setSharpness(Math.max(SLOW.least, this.sharpness - SLOW.step));
        }
    }

    private use(sharpness: number): void {
        this.sharpness = sharpness;
        this.renderer.setPixelRatio(sharpness);
        this.fit();
    }

    draw({ scene, camera }: Stage): void {
        this.renderer.info.reset();
        this.renderer.render(scene, camera);
    }
}
