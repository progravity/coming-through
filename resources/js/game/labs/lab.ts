// What every lab has in common: the stage, the room its controls leave free, messages while something is built, buttons, and a
// loop that keeps it moving. It shows the game's own people and places, built by the same code.
import { makeStreams } from '../core/rng.ts';
import { GameOptions } from '../options.ts';
import { Busy } from '../shared/busy.ts';
import { element, findElement } from '../shared/element.ts';
import { type Random, rollsOf } from '../shared/seeded-random.ts';
import type { Actor, ActorBody } from '../stage/actor.ts';
import { FrameLoop } from '../stage/frame-loop.ts';
import { type Engine, makeEngine, readDevice } from '../engine.ts';
import { LabCamera, type Room } from './camera.ts';

/** With Slow on, time goes by at this rate. */
export const SLOW = 0.25;
/** The blinks and glances of people shown one at a time are rolled from this seed. */
const COSMETIC_SEED = 1;

export interface LabParts {
    /** Moves what's shown on. `dt` is how long the last frame took, up to a limit, and `real` without one. */
    move(dt: number, real: number): void;
    /** Puts the camera where it belongs. Called when the page opens and whenever the room changes. */
    aim(camera: LabCamera, room: Room): void;
    /** Called after each time it's drawn. */
    drawn?(): void;
    /** Called with the frame rate, every so often. */
    rated?(framesPerSecond: number): void;
}

export interface Choice {
    /** Different from every other in the list. */
    key: string;
    name: string;
    chosen: boolean;
    /** Shows a dot of this color instead of the name. */
    color?: string;
    choose(): void;
}

export class Lab {
    readonly engine: Engine;
    readonly camera: LabCamera;
    /** How fast time goes by: 1 is as it really does. */
    rate = 1;
    /** Something else is drawing. */
    held = false;
    private readonly parts: LabParts;
    private readonly test = new URLSearchParams(location.search).has('test');
    private readonly page = findElement('stage');
    private readonly busy = new Busy();
    private readonly free = findElement('room');
    private room: Room = { x: 0, y: 0, width: 0, height: 0 };
    private job = 0;

    constructor(parts: LabParts) {
        this.parts = parts;
        // the labs have no graphics options: they show everything as well as the game can
        this.engine = makeEngine(this.page, new GameOptions(readDevice(), null));
        this.camera = new LabCamera(this.engine.stage);
        this.camera.listenToKeys(this.page);
    }

    /** Begins to show something else. The result says whether that's still what's wanted, for anything that takes a while. */
    begin(): () => boolean {
        const job = ++this.job;
        return () => job === this.job;
    }

    /** A message while something is built, with how much is done from 0 to 1 if that's known, or an empty one when it's done. */
    readonly tell = (message: string, share?: number): void => {
        if (message) {
            this.busy.show(message, share);
        } else {
            this.busy.hide();
        }
    };

    /** Lets the page show what's new before something slow. */
    pause(): Promise<void> {
        return new Promise((resolve) => { setTimeout(resolve, 0); });
    }

    /** Puts someone on the plain floor, on the spot. `own` rolls what they are like. */
    add(body: ActorBody, own: Random): Actor {
        const { cast } = this.engine;
        return cast.add(body, own, rollsOf(makeStreams(COSMETIC_SEED).cosmetic.fork(`shown:${cast.actors.length}`)));
    }

    /** Fits the view to the page and the room, if they've changed. `anyway` puts the camera back in any case. */
    fit(anyway = false): void {
        const { x, y, width, height } = this.free.getBoundingClientRect();
        const { room, page: { clientWidth, clientHeight }, engine: { screen, stage } } = this;
        const canvas = screen.renderer.domElement;
        const same = x === room.x && y === room.y && width === room.width && height === room.height;
        if (!clientWidth || !clientHeight || !width || !height) { return; }
        const filled = canvas.width === Math.floor(clientWidth * screen.sharpness) && canvas.height === Math.floor(clientHeight * screen.sharpness);
        if (same && filled && !anyway) { return; }
        this.room = { x, y, width, height };
        screen.fit();
        this.parts.aim(this.camera, this.room);
        stage.camera.updateMatrixWorld();
    }

    step(seconds: number): void {
        this.move(seconds, seconds);
    }

    draw(): void {
        this.engine.screen.draw(this.engine.stage);
        this.parts.drawn?.();
    }

    /** Shows the first thing and starts moving. With ?test=1 nothing moves by itself, and `hooks` are given to scripts. */
    async open(show: () => Promise<void>, hooks: object): Promise<void> {
        this.fit(true);
        const resized = new ResizeObserver(() => this.fit());
        resized.observe(this.page);
        resized.observe(this.free);
        if (!this.test) {
            this.loop();
            await show();
            return;
        }
        const [{ expose }] = await Promise.all([import('../test-hooks.ts'), show()]);
        expose(this.engine, { lab: this, step: (seconds: number) => this.step(seconds), draw: () => this.draw(), ...hooks });
    }

    private move(dt: number, real: number): void {
        this.parts.move(dt * this.rate, real * this.rate);
    }

    private loop(): void {
        new FrameLoop({
            frame: (dt, real) => {
                if (this.held) { return false; }
                this.move(dt, real);
                this.engine.stage.controls.update();
                this.draw();
                return true;
            },
            rate: (rate) => this.parts.rated?.(rate),
        }).run();
    }
}

/** A button that stays on until it's pressed again. */
export function addSwitch(id: string, on: boolean, change: (on: boolean) => void): void {
    const button = findElement(id);
    const show = () => button.setAttribute('aria-pressed', String(on));
    button.addEventListener('click', () => {
        on = !on;
        show();
        change(on);
    });
    show();
}

/** Shows which of a few buttons is chosen. */
export function markChosen(buttons: Iterable<HTMLElement>, isChosen: (button: HTMLElement) => boolean): void {
    for (const button of buttons) { button.setAttribute('aria-pressed', String(isChosen(button))); }
}

/** Fills a panel with rows of choices, keeping its place and the focus. */
export function showRows(panel: HTMLElement, rows: { title: string; choices: Choice[] }[]): void {
    const { scrollTop } = panel;
    const { activeElement } = document;
    const focused = activeElement instanceof HTMLElement && panel.contains(activeElement) ? activeElement.dataset.key : undefined;
    panel.replaceChildren(...rows.filter(({ choices }) => choices.length).map(({ title, choices }) => {
        const group = element('div', { role: 'group', ariaLabel: title }, ...choices.map(choiceButton));
        return element('div', { className: 'row' }, element('h2', { textContent: title }), group);
    }));
    panel.scrollTop = scrollTop;
    if (focused !== undefined) { panel.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true }); }
}

function choiceButton({ key, name, chosen, color, choose }: Choice): HTMLButtonElement {
    const button = element('button', { type: 'button', textContent: color ? '' : name, ariaPressed: String(chosen) });
    button.dataset.key = key;
    if (color) {
        button.className = 'dot';
        button.ariaLabel = name;
        button.style.background = color;
    }
    button.addEventListener('click', choose);
    return button;
}

/** Such as 85k or 1.24 million. */
export const shortNumber = (n: number): string => (n >= 1e6 ? `${(n / 1e6).toFixed(2)} million` : `${Math.round(n / 1000)}k`);

/** What drawing all this takes, in words. */
export function describeFigures({ cast, screen }: Engine, framesPerSecond: number): string {
    const people = cast.actors.length;
    if (!people) { return ''; }
    const lowered = screen.sharpness < screen.full ? `, sharpness ${Math.round(screen.sharpness / screen.full * 100)}%` : '';
    return `${Math.round(framesPerSecond)} frames a second, ${people} ${people === 1 ? 'person' : 'people'}, ${shortNumber(screen.renderer.info.render.triangles)} triangles drawn${lowered}`;
}
