// The People lab's running view: someone who walks and runs on the spot, at any speed, with the ground going by underneath.
import { Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { BODY_TYPES } from '../people/body-types.ts';
import { rollPlayer } from '../dress-crowd.ts';
import { type Recipe, rollPerson } from '../people/recipe.ts';
import { speedAfter, stageAt } from '../player/stages.ts';
import { FOLLOW, SPEED } from '../player/tuning.ts';
import { findElement } from '../shared/element.ts';
import { clamp } from '../shared/math.ts';
import type { Actor } from '../stage/actor.ts';
import { HEIGHT, TALL, TALL_SCREEN, TARGET, WIDE } from '../stage/player-camera.ts';
import type { Stage } from '../stage/stage.ts';
import type { LabCamera, Room } from './camera.ts';
import { type Lab, markChosen, showRows } from './lab.ts';
import { RUN_SPEEDS, type RunningShown, SIDES_SEEN, type SideSeen, TYPES } from './people-address.ts';

const { atan, max, min, PI, round, tan } = Math;

/** Who someone of each body type is. */
const PERSON = 5;

/** How wide the camera sees from the sides, in degrees, what has to fit, in meters, and the farthest it can be moved by hand. */
const FOV = 24;
const FRAME = { width: 1.9, height: 2.15, middle: 0.9 };
const FARTHEST = 40;
const FROM: Record<SideSeen, { name: string; x: number; z: number }> = {
    side: { name: 'Side', x: 1, z: 0 },
    back: { name: 'Back', x: 0, z: -1 },
    front: { name: 'Front', x: 0, z: 1 },
    game: { name: 'Game camera', x: 0, z: -1 },
};

/** How fast they come to the slider's speed, in meters a second each second. */
const KEEPS_UP = 3;
/** Building up speed: they stand for a moment, go as in the game, hold full speed and slow down again, in seconds. */
const BUILD_UP = { stands: 0.7, holds: 3, falls: 4 };
type BuildUp = 'stops' | 'builds' | 'holds' | 'falls';
/** How long Next frame goes on for, in seconds. */
const ONE_FRAME = 1 / 60;
const RATES = [{ name: 'Full speed', rate: 1 }, { name: 'Half', rate: 0.5 }, { name: 'Quarter', rate: 0.25 }];

/** Marks on the ground: a line across every so many meters, with a brighter one every second of them. */
const MARKS = { every: 0.5, ahead: 16, wide: 1.8, deep: 0.025, height: 0.001, color: '#4a9d98', bright: '#dff3ee' };

export function runnerRecipe({ type }: RunningShown): Recipe {
    return type ? rollPerson(PERSON, { type }) : rollPlayer();
}

export class RunningView {
    private readonly lab: Lab;
    private readonly go: (shown: RunningShown) => void;
    private readonly marks: Group;
    private readonly slider = findElement<HTMLInputElement>('speed');
    private shown: RunningShown;
    private paused = false;
    private frames = 0;
    /** What they're doing as they build up speed, or null, and for how many seconds they've stood or held it. */
    private building: BuildUp | null = null;
    private heldFor = 0;
    /** How fast time went by in the other views, to go back to, or null while they're shown. */
    private rateElsewhere: number | null = null;
    /** How far the game's camera has pulled back. */
    private back = 0;

    constructor(lab: Lab, shown: RunningShown, go: (shown: RunningShown) => void) {
        this.lab = lab;
        this.shown = shown;
        this.go = go;
        this.marks = makeMarks(lab.engine.stage);
        this.slider.max = String(RUN_SPEEDS.most);
        this.slider.addEventListener('input', () => this.setSpeed(Number(this.slider.value)));
        this.slider.addEventListener('change', () => this.go({ ...this.shown, speed: Number(this.slider.value) }));
        findElement('build-up').addEventListener('click', () => {
            this.building = 'stops';
            this.heldFor = 0;
            this.pause(false);
        });
        findElement('pause').addEventListener('click', () => this.pause(!this.paused));
        findElement('next-frame').addEventListener('click', () => {
            this.pause(true);
            this.frames++;
        });
    }

    /** What the address says, or null while something else is shown. */
    show(shown: RunningShown | null): void {
        this.marks.visible = shown !== null;
        findElement('running').hidden = shown === null;
        if (!shown) {
            if (this.rateElsewhere !== null) { this.lab.rate = this.rateElsewhere; }
            this.rateElsewhere = null;
            this.building = null;
            this.pause(false);
            return;
        }
        if (this.rateElsewhere === null) {
            this.rateElsewhere = this.lab.rate;
            this.lab.rate = 1;
        }
        this.shown = shown;
        this.slider.value = String(shown.speed);
        this.showRows();
    }

    /** Someone new comes on, already going at the speed the last one was. */
    begin(actor: Actor, before: Actor | undefined): void {
        actor.brisk = true;
        actor.runs = true;
        actor.v = before?.v ?? this.shown.speed;
    }

    private setSpeed(speed: number): void {
        this.building = null;
        this.shown = { ...this.shown, speed };
    }

    private pause(paused: boolean): void {
        this.paused = paused;
        this.frames = 0;
        markChosen([findElement('pause')], () => paused);
    }

    /** How much time goes by for them. */
    timeFor(dt: number): number {
        if (!this.paused) { return dt; }
        const seconds = this.frames * ONE_FRAME;
        this.frames = 0;
        return seconds;
    }

    move(actor: Actor, dt: number): void {
        if (this.building !== null) {
            this.buildUp(actor, dt);
            this.slider.value = String(actor.v);
        } else {
            actor.v += clamp(this.shown.speed - actor.v, -KEEPS_UP * dt, KEEPS_UP * dt);
        }
    }

    private buildUp(actor: Actor, dt: number): void {
        const { falls, holds, stands } = BUILD_UP;
        const { most } = RUN_SPEEDS;
        if (this.building === 'stops') {
            actor.v = max(0, actor.v - SPEED.slowDown * dt);
            if (actor.v === 0) { this.heldFor += dt; }
            if (this.heldFor > stands) { this.building = 'builds'; }
        } else if (this.building === 'builds') {
            actor.v = actor.v < SPEED.starting ? min(SPEED.starting, actor.v + SPEED.speedUp * dt) : speedAfter(actor.v, dt);
            if (actor.v === most) {
                this.building = 'holds';
                this.heldFor = 0;
            }
        } else if (this.building === 'holds') {
            this.heldFor += dt;
            if (this.heldFor > holds) { this.building = 'falls'; }
        } else {
            actor.v = max(0, actor.v - most / falls * dt);
            if (actor.v === 0) { this.setSpeed(0); }
        }
    }

    /** After they've moved: the ground and the camera go with them. */
    follow(actor: Actor): void {
        const { motion, v } = actor;
        if (motion) { this.marks.position.z = -(motion.z % (MARKS.every * 2)); }
        if (this.shown.from === 'game') {
            const { controls, camera } = this.lab.engine.stage;
            const back = pulledBack(v);
            camera.position.z -= back - this.back;
            this.back = back;
            controls.update();
        }
        findElement('speed-now').textContent = `${v.toFixed(1)} m/s${motion && !motion.standing ? `, ${stageAt(v).toLowerCase()}` : ''}`;
    }

    describe({ motion }: Actor): string {
        if (!motion) { return ''; }
        const { duty, rate, running } = motion.now;
        if (motion.standing) { return 'Standing'; }
        const doing = running === 1 ? 'Running' : running > 0 ? 'Changing over' : 'Walking';
        return `${doing}, ${round(rate * 120)} steps a minute, each foot down ${round(duty * 100)}%`;
    }

    aim(camera: LabCamera, room: Room, actor: Actor | undefined): void {
        const { from } = this.shown;
        if (from === 'game') {
            // the room is taken for the game's whole screen, so that nothing is hidden behind the controls
            const { fov, behind } = room.width / room.height < TALL_SCREEN ? TALL : WIDE;
            const page = this.lab.engine.stage.viewport.clientHeight;
            this.back = pulledBack(actor?.v ?? this.shown.speed);
            camera.fit(room, atan(tan(fov * PI / 360) * page / room.height) * 360 / PI);
            camera.lookFrom([0, HEIGHT.usual, -behind - this.back], [0, TARGET.height, TARGET.ahead], FARTHEST);
            return;
        }
        camera.fit(room, FOV);
        const distance = camera.distanceFor(FRAME.width, FRAME.height);
        const { x, z } = FROM[from];
        camera.lookFrom([x * distance, FRAME.middle + 0.1, z * distance], [0, FRAME.middle, 0], max(FARTHEST, distance));
    }

    private showRows(): void {
        const { shown } = this;
        showRows(findElement('running-rows'), [
            {
                title: 'Time',
                choices: RATES.map(({ name, rate }) => ({
                    key: `rate ${rate}`,
                    name,
                    chosen: this.lab.rate === rate,
                    choose: () => {
                        this.lab.rate = rate;
                        this.showRows();
                    },
                })),
            },
            {
                title: 'Seen from',
                choices: SIDES_SEEN.map((from) => ({ key: from, name: FROM[from].name, chosen: shown.from === from, choose: () => this.go({ ...this.shown, from }) })),
            },
            {
                title: 'Who',
                choices: [null, ...TYPES].map((type) => ({
                    key: type ?? 'player',
                    name: type ? BODY_TYPES[type].name : 'The player',
                    chosen: shown.type === type,
                    choose: () => this.go({ ...this.shown, type }),
                })),
            },
        ]);
    }
}

const pulledBack = (speed: number): number => FOLLOW.pullBack * clamp((speed - SPEED.starting) / (SPEED.top - SPEED.starting));

function makeMarks({ studio }: Stage): Group {
    const group = new Group();
    const shape = new PlaneGeometry(MARKS.wide, MARKS.deep).rotateX(-Math.PI / 2);
    const [plain, bright] = [MARKS.color, MARKS.bright].map((color) => new MeshBasicMaterial({ color: new Color(color) }));
    const count = MARKS.ahead / MARKS.every;
    for (let i = -count; i <= count; i++) {
        const mark = new Mesh(shape, i % 2 ? plain : bright);
        mark.position.set(0, MARKS.height, i * MARKS.every);
        group.add(mark);
    }
    group.visible = false;
    studio.add(group);
    return group;
}
