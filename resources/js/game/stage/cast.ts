// Everyone on stage, whichever view they're in: putting them there, moving their bodies on and drawing what goes with them.
import type { Material } from 'three';
import { posePerson } from '../people/movement/pose.ts';
import { catchUp, runUp } from '../people/movement/run-up.ts';
import type { PosedSkeleton } from '../people/rig.ts';
import type { Random } from '../shared/seeded-random.ts';
import { type Actor, type ActorBody, addShade, disposeBody, makeActor, makeShadeMaterial } from './actor.ts';
import { BlobShadows, type NewCanvas } from './blob-shadows.ts';
import { Bubbles } from './bubbles.ts';
import { Detail, type DetailLook, type OnPath } from './detail.ts';
import { Phones } from './phones.ts';
import type { Stage } from './stage.ts';

const { hypot } = Math;

/** The least time between two moves of someone's body at each detail level, in seconds. */
const MOVE_EVERY = [0, 1 / 70, 1 / 32, 1 / 21];
/** After this many seconds, or this many meters, out of sight, someone gets a run-up. After the shorter time, they catch up. */
const UNSEEN = { seconds: 0.6, meters: 1.1 };
const CATCH_UP_AFTER = 0.07;
/** People start a little out of step with each other, by up to this many seconds. */
const FIRST_WAIT = 0.05;

const NOBODY: Actor[] = [];

export interface CastTools {
    inkMaterial: Material;
    newCanvas: NewCanvas;
    /** The same random numbers that the crowd's decisions use. */
    random: Random;
    look: DetailLook;
}

export class Cast {
    actors: Actor[] = [];
    /** Seconds that have gone by on stage. */
    time = 0;
    readonly detail: Detail;
    readonly bubbles: Bubbles;
    private readonly phones: Phones;
    private readonly stage: Stage;
    private readonly inkMaterial: Material;
    private readonly shadeMaterial = makeShadeMaterial();
    private readonly random: Random;

    // three.js draws materials in the order they were made, so keep the order here.
    constructor(stage: Stage, { inkMaterial, newCanvas, random, look }: CastTools) {
        this.stage = stage;
        this.inkMaterial = inkMaterial;
        this.random = random;
        this.phones = new Phones(stage.scene);
        this.detail = new Detail(stage, new BlobShadows(stage.scene, newCanvas), look);
        this.bubbles = new Bubbles(stage.scene, stage.camera, newCanvas);
    }

    /** `own` rolls what they are like. */
    add(body: ActorBody, own: Random): Actor {
        const actor = makeActor(body, this.inkMaterial, own);
        actor.ink.visible = this.detail.outlines;
        actor.wait = this.random() * FIRST_WAIT;
        if (body.shades) {
            addShade(actor, body.shades, this.shadeMaterial);
        }
        this.stage.scene.add(actor.mesh);
        this.actors.push(actor);
        return actor;
    }

    remove(actor: Actor): void {
        this.actors.splice(this.actors.indexOf(actor), 1);
        this.takeOff(actor);
        disposeBody(actor.body);
    }

    /** Takes everyone off, but keeps some bodies for later. */
    clear(keep: readonly ActorBody[]): void {
        const bodies = new Set(this.actors.map(({ body }) => body));
        for (const actor of this.actors) { this.takeOff(actor); }
        this.actors = [];
        for (const body of bodies) {
            if (!keep.includes(body)) { disposeBody(body); }
        }
    }

    private takeOff({ mesh, body }: Actor): void {
        this.stage.scene.remove(mesh);
        mesh.geometry = body.geo;
        mesh.skeleton.dispose();
    }

    /** Shows everyone where they've moved to. `onPath` is for the crowd, and null for the demo's other views. */
    show(dt: number, onPath: OnPath | null): void {
        this.detail.choose(this.actors, onPath);
        for (const actor of this.actors) { this.moveBody(actor, dt); }
        this.phones.place(this.actors);
        this.bubbles.float(dt, onPath ? this.actors : NOBODY);
    }

    /** Moves someone's body on, if they're seen and it's their turn. */
    private moveBody(actor: Actor, dt: number): void {
        actor.wait += dt;
        if (!actor.seen || (actor.lod && actor.wait < MOVE_EVERY[actor.lod])) { return; }
        const { bones, mesh, motion, tread, wait } = actor;
        const { random, time } = this;
        const moved = motion && !tread ? hypot(mesh.position.x - motion.seenX, mesh.position.z - motion.seenZ) : 0;
        actor.wait = 0;
        if (!motion || wait > UNSEEN.seconds || moved > UNSEEN.meters) {
            runUp(actor, time, random);
        } else if (wait > CATCH_UP_AFTER) {
            catchUp(actor, wait, time, random);
        } else {
            posePerson(actor, wait, time, random);
        }
        bones[0].updateMatrixWorld(true);
        (mesh.skeleton as PosedSkeleton).dirty = true;
    }
}
