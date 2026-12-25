// The game: a crowd on the park's path, and the player among them. crowd/ and player/ decide what happens, stage/ draws it, and
// this has them take turns. Their order matters: they share one line of random numbers.
import { Crowd } from './crowd/crowd.ts';
import type { Park } from './places/park/park.ts';
import { Input } from './player/input.ts';
import { stepPlayer, type PlayerTools } from './player/player-step.ts';
import { makePlayer } from './player/player.ts';
import { PlayerView } from './player/view.ts';
import type { SeeThrough } from './shared/see-through.ts';
import { rng, type Random } from './shared/seeded-random.ts';
import { type ActorBody, type CrowdActor, inFullThroughout, type PlayerActor } from './stage/actor.ts';
import type { Cast } from './stage/cast.ts';
import type { OnPath } from './stage/detail.ts';
import { PlayerCamera } from './stage/player-camera.ts';
import type { Stage } from './stage/stage.ts';

export interface PromenadeParts {
    stage: Stage;
    cast: Cast;
    park: Park;
    seeThrough: SeeThrough;
    /** The same random numbers that `cast` uses. */
    random: Random;
}

export class Promenade {
    readonly crowd: Crowd;
    readonly view = new PlayerView();
    readonly input = new Input();
    private playing: PlayerActor | null = null;
    private readonly stage: Stage;
    private readonly cast: Cast;
    private readonly park: Park;
    private readonly camera: PlayerCamera;
    private readonly tools: PlayerTools;
    /** What choosing how to draw everyone goes by. One object throughout, since it's needed on every frame. */
    private readonly onPath: OnPath = { player: null, paused: false };
    /** The crowd again, with their bodies. */
    private walkers: CrowdActor[] = [];

    constructor({ stage, cast, park, seeThrough, random }: PromenadeParts) {
        this.stage = stage;
        this.cast = cast;
        this.park = park;
        this.camera = new PlayerCamera(stage, seeThrough);
        this.crowd = new Crowd(park.walkable, random);
        this.tools = {
            crowd: this.crowd,
            view: this.view,
            input: this.input,
            ground: park.walkable,
            random,
            // whoever bumps or is bumped is on stage
            say: (who, line, delay) => cast.bubbles.say(who as CrowdActor | PlayerActor, line, delay),
        };
    }

    /** Nobody, until someone joins. */
    get player(): PlayerActor | null {
        return this.playing;
    }

    /** The options menu is open: nothing moves. */
    get paused(): boolean {
        return this.onPath.paused;
    }

    /** Puts `count` people on the path in place of whoever was there, each body used about as often as the others. */
    fill(bodies: readonly ActorBody[], count: number, seed: number): void {
        const { cast, crowd } = this;
        this.empty(bodies);
        const random = rng(seed);
        const order = dealOut(bodies, count, random);
        this.walkers = crowd.fill(count, (i) => cast.add(order[i], random), random);
        for (const { mesh, size } of this.walkers) { mesh.scale.setScalar(size); }
        this.placeCrowd();
    }

    /** Takes everyone off the path, the player too, but keeps some bodies for later. */
    empty(keep: readonly ActorBody[]): void {
        this.crowd.empty();
        this.walkers = [];
        this.setPlayer(null);
        this.cast.clear(keep);
    }

    /** Someone joins the crowd as the player. */
    join(body: ActorBody, seed: number): void {
        inFullThroughout(body);
        // never seen through
        body.mat.userData.solid = { value: 1 };
        const player: PlayerActor = makePlayer(this.cast.add(body, rng(seed)), this.park.walkable);
        player.mesh.scale.setScalar(player.size);
        placeMesh(player);
        this.setPlayer(player);
        this.view.reset();
        this.crowd.makeRoom(player.x, player.z);
        this.crowd.walking = true;
        this.stage.controls.enabled = false;
    }

    /** The player leaves, and the crowd goes on. The camera is left where it was. */
    quit(): void {
        const { player } = this;
        if (!player) { return; }
        this.setPlayer(null);
        this.camera.stop();
        this.cast.remove(player);
        this.cast.bubbles.clear();
        this.input.release();
        this.crowd.settle();
        this.stage.controls.enabled = true;
    }

    /** Moves everything on by one moment, except the camera. */
    step(dt: number): void {
        const { cast, crowd, player } = this;
        cast.time += dt;
        crowd.step(dt, cast.time, player);
        // before the player, who may push people out of place: that shows from the next moment on
        this.placeCrowd();
        if (player) {
            stepPlayer(player, dt, cast.time, this.tools);
            placeMesh(player);
        }
        this.movePark();
        cast.show(dt, this.onPath);
        this.takeBackFacing();
    }

    /** Moves the camera along behind the player, and the crowd's surroundings with it. */
    follow(dt: number): void {
        const { crowd, input, player, view } = this;
        if (!player) { return; }
        view.follow(player, dt, input.drag !== null);
        this.aim(view.shake);
        crowd.surroundings.follow(view.crowdCenter(player), dt);
    }

    /** Stops everything while the options menu is open, and lets go of everything that's pressed. */
    pause(on: boolean): void {
        this.onPath.paused = on;
        if (on) {
            this.input.release();
            this.input.drag = null;
        }
    }

    /** While paused, shows the same moment again, as the options may have changed how it's drawn. */
    showAgain(): void {
        this.movePark();
        this.aim(this.view.shake);
        this.cast.detail.choose(this.cast.actors, this.onPath);
    }

    /**
     * Draws with `render`. With `shakes` off the camera is steady while it does. Only then: who is seen always goes by the shaken
     * camera, so the option can't change what anyone does.
     */
    draw(render: () => void, shakes: boolean): void {
        const steady = this.player !== null && !shakes;
        if (steady) { this.aim(0); }
        render();
        if (steady) { this.aim(this.view.shake); }
    }

    private setPlayer(player: PlayerActor | null): void {
        this.playing = player;
        this.onPath.player = player;
    }

    private placeCrowd(): void {
        for (const walker of this.walkers) { placeMesh(walker); }
    }

    /**
     * Behavior depends on drawing here: which way someone's body points decides where their eyes turn, and to which side a bump
     * spins the player. It's worked out only when they're posed, which is only while they can be seen, and less often further off.
     */
    private takeBackFacing(): void {
        for (const walker of this.walkers) { walker.facing = walker.mesh.rotation.y; }
        if (this.player) { this.player.facing = this.player.mesh.rotation.y; }
    }

    private movePark(): void {
        const { cast, crowd, park, player, stage, view } = this;
        park.move(cast.time, player ? view.crowdCenter(player) : crowd.surroundings.resting, stage.camera);
    }

    private aim(shake: number): void {
        if (this.player) { this.camera.aim(this.view, this.player, this.cast.time, shake); }
    }
}

function placeMesh(actor: CrowdActor | PlayerActor): void {
    const { mesh, motion, x, z, head } = actor;
    mesh.position.set(x, 0, z);
    if (!motion) {
        // never seen yet, so their body has had no turns to make
        actor.facing = head;
        mesh.rotation.y = head;
    }
}

/** Deals every body once, in a random order, before any comes up again. */
function dealOut(bodies: readonly ActorBody[], count: number, random: Random): ActorBody[] {
    const order: ActorBody[] = [];
    while (order.length < count) {
        const deck = [...bodies];
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        order.push(...deck);
    }
    return order;
}
