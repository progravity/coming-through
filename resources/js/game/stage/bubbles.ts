// Speech bubbles over people's heads.
import { CanvasTexture, type PerspectiveCamera, type Scene, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';
import { clamp } from '../shared/math.ts';
import type { Actor } from './actor.ts';
import type { NewCanvas } from './blob-shadows.ts';

const { abs, max, min } = Math;

/** Seconds a bubble shows for, and how many there can be at once. */
const LIFE = 1.7;
const MOST = 10;
/** Older than any bubble gets. */
const GONE = 99;
/** The size of the picture a line is painted on. */
const PICTURE = { width: 512, height: 160 };
/** The room around the letters. */
const AROUND = 56;
/** A bubble pops in, a little too large at first, and shrinks away. Each is how much a second. */
const POP = { in: 9, extra: 0.18, settle: 6, out: 7 };
/** Bubbles are this large up to this distance away. They grow with it after that, but not for ever, so they can still be read. */
const SIZE = { scale: 1.04, distance: 5, smallest: 0.75, largest: 2 };
/** How far above the head they are, and how fast they rise. */
const ABOVE = 0.34;
const RISE = 0.04;
/** The share of the picture that most bubbles cover, for keeping two apart. A long line covers more. */
const COVERS = { width: 0.3525, height: 0.3 };

interface Bubble {
    sprite: Sprite;
    speaker: Actor;
    text: string;
    /** The share of the picture to each side of its middle that it covers. */
    covers: number;
    /** Seconds since it appeared, below 0 until it does. */
    age: number;
    distance: number;
    scale: number;
    /** Where it is as the camera sees it, how much it covers there, and how far off it is. */
    x: number;
    y: number;
    width: number;
    height: number;
    depth: number;
}

interface Painted {
    picture: CanvasTexture;
    covers: number;
}

export class Bubbles {
    readonly list: Bubble[] = [];
    private readonly scene: Scene;
    private readonly camera: PerspectiveCamera;
    private readonly newCanvas: NewCanvas;
    /** Each line is painted the first time it's said. */
    private readonly painted = new Map<string, Painted>();
    private readonly seen = new Vector3();

    constructor(scene: Scene, camera: PerspectiveCamera, newCanvas: NewCanvas) {
        this.scene = scene;
        this.camera = camera;
        this.newCanvas = newCanvas;
    }

    /** Someone says something after `delay` seconds, in place of anything they were saying. With too many already, nobody hears it. */
    say(speaker: Actor, text: string, delay: number): void {
        const { picture, covers } = this.paint(text);
        const bubble = this.list.find(({ age }) => age > LIFE) ?? this.add(speaker);
        if (!bubble) { return; }
        for (const other of this.list) {
            if (other !== bubble && other.speaker === speaker) { other.age = GONE; }
        }
        bubble.speaker = speaker;
        bubble.text = text;
        bubble.covers = covers;
        bubble.age = -delay;
        bubble.sprite.material.map = picture;
        bubble.sprite.material.needsUpdate = true;
    }

    /** Ends them all. */
    clear(): void {
        for (const bubble of this.list) { bubble.age = GONE; }
    }

    /** Moves them on. Only people who are still `present` have one. */
    float(dt: number, present: readonly Actor[]): void {
        for (const bubble of this.list) {
            bubble.age += dt;
            const { age, speaker, sprite } = bubble;
            sprite.visible = age > 0 && age < LIFE && present.includes(speaker);
            if (sprite.visible) { this.place(bubble); }
        }
        this.keepApart();
    }

    private place(bubble: Bubble): void {
        const { age, speaker, sprite } = bubble;
        const pop = min(1, age * POP.in) * (1 + POP.extra * max(0, 1 - age * POP.settle)) * min(1, (LIFE - age) * POP.out);
        bubble.distance = this.camera.position.distanceTo(speaker.mesh.position);
        bubble.scale = clamp(bubble.distance / SIZE.distance, SIZE.smallest, SIZE.largest) * SIZE.scale;
        sprite.scale.set(bubble.scale * pop, bubble.scale * pop * PICTURE.height / PICTURE.width, 1);
        sprite.position.set(speaker.x, speaker.body.B.headAt[1] * speaker.size + ABOVE + age * RISE, speaker.z);
    }

    /** Two bubbles never cover each other: the one farther away moves up. */
    private keepApart(): void {
        const showing = this.list.filter(({ sprite }) => sprite.visible).sort((a, b) => a.distance - b.distance);
        for (const bubble of showing) {
            const { x, y, z } = this.seen.copy(bubble.sprite.position).applyMatrix4(this.camera.matrixWorldInverse);
            bubble.x = x / -z;
            bubble.y = y / -z;
            bubble.width = bubble.scale * bubble.covers / -z;
            bubble.height = bubble.scale * COVERS.height / -z;
            bubble.depth = -z;
        }
        for (let i = 1; i < showing.length; i++) {
            const bubble = showing[i];
            for (let j = 0; j < i; j++) {
                const nearer = showing[j];
                const apart = max(bubble.height, nearer.height);
                if (abs(bubble.x - nearer.x) >= bubble.width + nearer.width || abs(bubble.y - nearer.y) >= apart) { continue; }
                const up = nearer.y + apart - bubble.y;
                bubble.y += up;
                bubble.sprite.position.y += up * bubble.depth;
            }
        }
    }

    private add(speaker: Actor): Bubble | null {
        if (this.list.length >= MOST) { return null; }
        const sprite = new Sprite(new SpriteMaterial({ transparent: true, depthTest: false, fog: false }));
        sprite.renderOrder = 5;
        sprite.center.set(0.5, 0);
        this.scene.add(sprite);
        const bubble: Bubble = { sprite, speaker, text: '', covers: 0, age: 0, distance: 0, scale: 0, x: 0, y: 0, width: 0, height: 0, depth: 0 };
        this.list.push(bubble);
        return bubble;
    }

    private paint(text: string): Painted {
        let painted = this.painted.get(text);
        if (!painted) {
            const canvas = this.newCanvas(PICTURE.width, PICTURE.height);
            const width = paintLine(canvas, text);
            const picture = new CanvasTexture(canvas);
            picture.colorSpace = SRGBColorSpace;
            painted = { picture, covers: max(COVERS.width, width / 2 / PICTURE.width) };
            this.painted.set(text, painted);
        }
        return painted;
    }
}

/** Paints a line in its bubble, and returns how wide that is. */
function paintLine(canvas: HTMLCanvasElement, text: string): number {
    const context = canvas.getContext('2d')!;
    const middle = PICTURE.width / 2;
    context.font = '800 54px Figtree, system-ui, sans-serif';
    const width = min(PICTURE.width - 8, context.measureText(text).width + AROUND);
    context.fillStyle = '#fffdf7';
    context.beginPath();
    context.roundRect(middle - width / 2, 14, width, 98, 34);
    context.fill();
    // the tail
    context.beginPath();
    context.moveTo(middle - 20, 106);
    context.lineTo(middle, 148);
    context.lineTo(middle + 24, 106);
    context.fill();
    context.fillStyle = '#1d2f3d';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, middle, 66, width - 24);
    return width;
}
