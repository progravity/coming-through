// Spending effort where it shows. Detail depends on how tall someone is on screen. People out of view are skipped, and only
// nearby people cast real shadows.
//
// This is where what people do meets how they're drawn. `lod` and `seen` decide how often someone's body moves, which uses
// random numbers that the crowd's decisions use too. So both must come only from the camera and the size of the screen, never
// from the graphics options. The options change `drawn`, and nothing else.
import { type BufferGeometry, Frustum, Matrix4, Sphere, Vector3 } from 'three';
import type { Look } from '../options.ts';
import type { Actor } from './actor.ts';
import type { BlobShadows } from './blob-shadows.ts';
import type { Stage } from './stage.ts';

const { abs, hypot, max, min, PI, round, tan } = Math;

/** The height on screen, in pixels, above which someone is drawn at each level but the simplest. */
const HEIGHTS = [520, 210, 95];
/** They keep the level they had until they're this much past the height where it changes, so that nobody flickers between two. */
const KEEP_LEVEL = 0.07;
/** With less detail, people are drawn as if they were this much of their height. */
const DETAIL = { low: 0.4, medium: 0.65, high: 1 };
/** How tall someone is taken to be, and where their middle is. */
const TALL = 1.75;
const MIDDLE = 0.9;
/** The room someone takes up, and their shadow, which falls to one side of them. */
const PERSON_RADIUS = 1.15;
const SHADOW = { x: -0.6, y: 0.5, z: -0.9, radius: 1.9 };
/** Real shadows are made around a spot this far ahead of the camera, for everyone within this distance of it. */
const SHADOWS = { ahead: 11, within: 9.5, reach: 10.5 };
/** The spot moves in steps of a quarter of a meter, so that the edges of shadows don't shimmer. */
const SHADOW_STEPS = 4;
/** Anyone this close to the camera while someone plays isn't drawn: they'd fill the screen. */
const IN_THE_WAY = 0.8;
/** People further than this have no outline. */
const OUTLINED_LEVELS = 2;

/** What choosing needs to know when everyone is on the path. */
export interface OnPath {
    player: Actor | null;
    /** While the options menu is open, nobody's own level may change. */
    paused: boolean;
}

export type DetailLook = Pick<Look, 'shadows' | 'people'>;

function levelAt(height: number, before: number | undefined): number {
    let level = 0;
    while (level < HEIGHTS.length && height <= HEIGHTS[level]) { level++; }
    if (level === before || before === undefined) { return level; }
    return abs(height / HEIGHTS[min(level, before)] - 1) < KEEP_LEVEL ? before : level;
}

export class Detail {
    /** How many people in view are drawn at each level. */
    readonly shown = [0, 0, 0, 0];
    look: DetailLook;
    /** Off, everyone is drawn in full, wherever they are. */
    savings = true;
    outlines = false;
    private readonly stage: Stage;
    private readonly blobs: BlobShadows;
    private readonly frustum = new Frustum();
    private readonly matrix = new Matrix4();
    private readonly ball = new Sphere();
    private readonly ahead = new Vector3();

    constructor(stage: Stage, blobs: BlobShadows, look: DetailLook) {
        this.stage = stage;
        this.blobs = blobs;
        this.look = look;
    }

    /** Decides who is seen, and how well everyone is drawn. */
    choose(actors: readonly Actor[], onPath: OnPath | null): void {
        this.shown.fill(0);
        const saving = onPath !== null && this.savings;
        this.blobs.show(saving && this.look.shadows !== 'off');
        if (saving) {
            this.chooseByDistance(actors, onPath);
            return;
        }
        for (const actor of actors) { this.drawInFull(actor); }
        if (onPath) {
            this.stage.lightAround(0, onPath.player ? onPath.player.z - 8 : -4, 15);
        }
    }

    private drawInFull(actor: Actor): void {
        const { body, ink, mesh, shade } = actor;
        actor.seen = true;
        if (mesh.geometry !== body.geo) {
            actor.lod = 0;
            actor.drawn = 0;
            useGeometry(actor, body.geo);
        }
        mesh.visible = true;
        mesh.castShadow = true;
        if (shade) { shade.visible = false; }
        ink.visible = this.outlines;
    }

    private chooseByDistance(actors: readonly Actor[], { player, paused }: OnPath): void {
        const { ahead, ball, blobs, frustum, look, matrix, outlines, shown, stage } = this;
        const { camera, viewport } = stage;
        camera.updateMatrixWorld();
        frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const from = camera.position;
        /** How tall someone is on screen from a meter away. */
        const heightAtOne = TALL * viewport.clientHeight / (2 * tan(camera.fov * PI / 360));
        const realShadows = look.shadows === 'full';
        const detail = DETAIL[look.people];

        camera.getWorldDirection(ahead);
        const length = hypot(ahead.x, ahead.z) || 1;
        const shadowX = from.x + ahead.x / length * SHADOWS.ahead;
        const shadowZ = from.z + ahead.z / length * SHADOWS.ahead;
        stage.lightAround(round(shadowX * SHADOW_STEPS) / SHADOW_STEPS, round(shadowZ * SHADOW_STEPS) / SHADOW_STEPS, SHADOWS.reach);

        blobs.begin();
        for (const actor of actors) {
            const { body, ink, mesh, x, z } = actor;
            const isPlayer = actor === player;
            const distance = hypot(x - from.x, MIDDLE - from.y, z - from.z);
            const height = heightAtOne / max(0.5, distance);
            const level = isPlayer ? 0 : levelAt(height, actor.lod);

            ball.center.set(x, MIDDLE, z);
            ball.radius = PERSON_RADIUS;
            const inView = frustum.intersectsSphere(ball);
            const nearby = hypot(x - shadowX, z - shadowZ) < SHADOWS.within;
            ball.center.set(x + SHADOW.x, SHADOW.y, z + SHADOW.z);
            ball.radius = SHADOW.radius;
            const casts = nearby && (inView || frustum.intersectsSphere(ball));

            if (!paused) { actor.lod = level; }
            const drawn = detail < 1 && !isPlayer ? max(level, levelAt(height * detail, actor.drawn)) : level;
            actor.drawn = drawn;
            if (mesh.geometry !== body.lods![drawn]) { useGeometry(actor, body.lods![drawn]); }
            actor.seen = inView || casts;
            mesh.visible = (inView || (casts && realShadows)) && !(player && !isPlayer && distance < IN_THE_WAY);
            mesh.castShadow = false;
            const shade = actor.shade!;
            shade.visible = casts && realShadows;
            if (casts) { shade.geometry = body.shades![min(drawn, 2)]; }
            ink.visible = outlines && drawn < OUTLINED_LEVELS;
            if (inView) { shown[drawn]++; }
            if (nearby ? casts && !realShadows : inView) { blobs.add(actor); }
        }
        blobs.finish();
    }
}

function useGeometry({ mesh, ink }: Actor, geometry: BufferGeometry): void {
    mesh.geometry = geometry;
    ink.geometry = geometry;
}
