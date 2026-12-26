// The game: a crowd on the park's path, and the player among them. crowd/ and player/ decide what happens, in fixed steps.
// stage/ draws it, as often as the screen can show it, and nothing that's drawn ever changes what happens. So the same streams of
// random numbers and the same input at every step always give the same run.
import type { Streams } from './core/rng.ts';
import { SIM_DT, StepClock } from './core/time.ts';
import { Crowd } from './crowd/crowd.ts';
import type { Mover } from './crowd/person.ts';
import { SURROUNDINGS } from './crowd/tuning.ts';
import type { Park } from './places/park/park.ts';
import type { PlayerAnnouncements } from './player/announcements.ts';
import { Input } from './player/input.ts';
import { stepPlayer, type PlayerTools } from './player/player-step.ts';
import { makePlayer, type Player } from './player/player.ts';
import { PlayerView } from './player/view.ts';
import { Announcer } from './shared/announcer.ts';
import type { SeeThrough } from './shared/see-through.ts';
import { pick, type Random, rollsOf } from './shared/seeded-random.ts';
import { type Actor, type ActorBody, inFullThroughout } from './stage/actor.ts';
import type { Cast } from './stage/cast.ts';
import type { OnPath } from './stage/detail.ts';
import { Figure, PlayerFigure } from './stage/figure.ts';
import { PlayerCamera } from './stage/player-camera.ts';
import { ShoutRing } from './stage/shout-ring.ts';
import type { Stage } from './stage/stage.ts';

/** People this far from the middle of the crowd have faded from view. Nobody nearer is ever moved to the other end. */
export const FADED_BY = SURROUNDINGS.length / 2 - 2;

/** The parts of engine.ts it needs. */
export interface PromenadeParts {
    stage: Stage;
    cast: Cast;
    park: Park;
    seeThrough: SeeThrough;
}

export class Promenade {
    readonly crowd: Crowd;
    readonly view = new PlayerView();
    readonly input = new Input();
    /** Says when the player bumps into someone, only just misses them or shouts. Nothing that listens can change the run. */
    readonly announcer = new Announcer<PlayerAnnouncements>();
    /** Steps since the crowd came to the path. */
    steps = 0;
    /** Called before each step, for input from a script. */
    beforeStep: (() => void) | null = null;
    /** Whether a bump shakes the camera. */
    shakes = true;
    private readonly clock = new StepClock();
    private streams: Streams | null = null;
    private readonly stage: Stage;
    private readonly cast: Cast;
    private readonly park: Park;
    private readonly camera: PlayerCamera;
    private readonly seeThrough: SeeThrough;
    private readonly ring: ShoutRing;
    private readonly tools: PlayerTools;
    /** What choosing how to draw everyone goes by. One object throughout, since it's needed on every frame. */
    private readonly onPath: OnPath = { player: null, paused: false };
    private figures: Figure[] = [];
    private playing: PlayerFigure | null = null;
    /** Who is on stage for whom. */
    private readonly actors = new Map<Mover, Actor>();
    /** Which of several lines someone says. */
    private words: Random = () => 0;

    constructor({ stage, cast, park, seeThrough }: PromenadeParts) {
        this.stage = stage;
        this.cast = cast;
        this.park = park;
        this.seeThrough = seeThrough;
        this.camera = new PlayerCamera(stage, seeThrough);
        this.ring = new ShoutRing(stage.scene);
        this.crowd = new Crowd(park.walkable);
        this.tools = {
            crowd: this.crowd,
            view: this.view,
            input: this.input,
            ground: park.walkable,
            announcer: this.announcer,
            say: (who, lines, delay) => cast.bubbles.say(this.actors.get(who)!, pick(this.words, lines), delay),
        };
    }

    /** Nobody, until someone joins. */
    get player(): Player | null {
        return this.playing && this.playing.person;
    }

    /** The options menu is open: nothing moves. */
    get paused(): boolean {
        return this.onPath.paused;
    }

    /** Begins a run: puts `count` people on the path in place of whoever was there, each body used about as often as the others. */
    fill(bodies: readonly ActorBody[], count: number, streams: Streams): void {
        const { cast, crowd } = this;
        const { cosmetic, recipe, spawn } = streams;
        this.empty(bodies);
        this.streams = streams;
        this.steps = 0;
        this.clock.reset();
        this.words = rollsOf(cosmetic.fork('words'));
        const order = dealOut(bodies, count, rollsOf(spawn.fork('bodies')));
        const actors = order.slice(0, count).map((body, i) => {
            const agent = `agent:${i}`;
            return cast.add(body, rollsOf(recipe.fork(agent)), rollsOf(cosmetic.fork(agent)));
        });
        crowd.fill(count, (i) => ({ body: actors[i].body, style: actors[i].style }), streams);
        this.figures = crowd.people.map((person, i) => new Figure(actors[i], person));
        this.figures.forEach(({ actor, person }) => this.actors.set(person, actor));
        this.placeEveryone();
    }

    /** Takes everyone off the path, the player too, but keeps some bodies for later. */
    empty(keep: readonly ActorBody[]): void {
        this.crowd.empty();
        this.figures = [];
        this.actors.clear();
        this.setPlaying(null);
        this.cast.clear(keep);
    }

    /** Someone joins the crowd as the player. `own` rolls what they are like. */
    join(body: ActorBody, own: Random): void {
        const { cast, crowd, park, streams, view } = this;
        inFullThroughout(body);
        // never seen through
        body.mat.userData.solid = { value: 1 };
        const { behavior, cosmetic } = streams!;
        const actor = cast.add(body, own, rollsOf(cosmetic.fork('player')));
        const player = makePlayer({ body: actor.body, style: actor.style }, behavior);
        this.setPlaying(new PlayerFigure(actor, player, park.walkable));
        this.actors.set(player, actor);
        view.reset();
        crowd.makeRoom(player.x, player.z);
        crowd.walking = true;
        this.placeEveryone();
        this.stage.controls.enabled = false;
    }

    /** The player leaves, and the crowd goes on. The camera is left where it was. */
    quit(): void {
        const { playing } = this;
        if (!playing) { return; }
        this.setPlaying(null);
        this.actors.delete(playing.person);
        this.camera.stop();
        this.cast.remove(playing.actor);
        this.cast.bubbles.clear();
        this.input.release();
        this.crowd.settle();
        this.placeEveryone();
        this.stage.controls.enabled = true;
    }

    /** Time goes by on screen: does whatever steps are due, and shows everyone where they are by now. */
    move(seconds: number): void {
        const { cast, clock, onPath } = this;
        const steps = clock.advance(seconds);
        for (let i = 0; i < steps; i++) {
            this.beforeStep?.();
            this.step();
        }
        cast.time += clock.passed;
        this.showBetween(clock.share);
        this.ring.show(this.player, this.playing && this.playing.actor, clock.passed);
        this.aim();
        this.movePark();
        cast.show(clock.passed, onPath);
    }

    /** One step of the run. Nothing in it may depend on anything but the run so far, the input and the camera's direction. */
    step(): void {
        const { camera, crowd, figures, input, player, playing, view } = this;
        for (const figure of figures) { figure.remember(); }
        playing?.remember();
        camera.remember(view);

        this.steps++;
        const time = this.steps * SIM_DT;
        crowd.step(time, player);
        if (!player) { return; }
        stepPlayer(player, time, this.tools);
        view.follow(player, SIM_DT, input.drag !== null);
        crowd.surroundings.follow(view.crowdCenter(player), SIM_DT);
        this.announcer.tell();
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
        this.aim();
        this.movePark();
        this.cast.detail.choose(this.cast.actors, this.onPath);
    }

    private setPlaying(figure: PlayerFigure | null): void {
        this.playing = figure;
        this.onPath.player = figure && figure.actor;
    }

    /** Shows everyone where they are, with nothing in between: they've only just been put there. */
    private placeEveryone(): void {
        for (const figure of this.figures) { figure.remember(); }
        this.playing?.remember();
        this.camera.remember(this.view);
        this.showBetween(1);
    }

    private showBetween(share: number): void {
        for (const figure of this.figures) { figure.show(share); }
        this.playing?.show(share);
        this.camera.show(this.view, share);
        this.seeThrough.ends.value.set(this.crowd.surroundings.center, this.playing ? FADED_BY : 0);
    }

    private movePark(): void {
        const { cast, crowd, park, player, stage, view } = this;
        park.move(cast.time, player ? view.crowdCenter(player) : crowd.surroundings.resting, stage.camera);
    }

    private aim(): void {
        if (this.playing) { this.camera.aim(this.playing.actor, this.cast.time, this.shakes); }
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
