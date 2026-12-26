// Starts the game at /play: puts everything together, builds the park and the crowd, and sends the player into it. The game itself
// is in promenade.ts and the folders beside it.
import { makeStreams } from './core/rng.ts';
import { prepareRun, rollPlayer } from './dress-crowd.ts';
import { Measuring } from './measuring/measuring.ts';
import { addFrameRate, addOptionsMenu } from './options-menu.ts';
import { browserStorage, GameOptions } from './options.ts';
import { Promenade } from './promenade.ts';
import { chooseRun, describeRun } from './run.ts';
import { Busy } from './shared/busy.ts';
import { findElement } from './shared/element.ts';
import { rng } from './shared/seeded-random.ts';
import type { ActorBody } from './stage/actor.ts';
import { addControls } from './stage/controls.ts';
import { PlayDisplay } from './stage/display.ts';
import { type FrameCalls, FrameLoop } from './stage/frame-loop.ts';
import { Graphics } from './stage/graphics.ts';
import type { TunePanel } from './tune/panel.ts';
import { makeEngine, readDevice } from './engine.ts';

const search = new URLSearchParams(location.search);
/** For scripted checks: nothing moves by itself, and test-hooks.ts gives scripts a way in. */
const test = search.has('test');
const device = readDevice();
const run = chooseRun(search, device.phone);
// ?test=1 neither reads nor saves the player's options, so comparisons always start on Automatic.
const options = new GameOptions(device, test ? null : browserStorage());

const viewport = findElement('stage');
const stick = findElement('stick');
const engine = makeEngine(viewport, options);
const { cast, park, screen, stage } = engine;
const promenade = new Promenade(engine);
const graphics = new Graphics(options, { park, stage, screen, cast, paintsAtOnce: test });
const display = new PlayDisplay(findElement('hud'), findElement('hint'));

/** Only in the build that `composer run phone` makes: it measures itself. Every other build leaves the code for that out. */
const measuring = import.meta.env.VITE_MEASURE_TO ? new Measuring(import.meta.env.VITE_MEASURE_TO, engine, { promenade, options, run }) : null;

/** The people the crowd is made up of. */
const bodies: ActorBody[] = [];
/** The frame rate display, once there is one. */
let meter: ((seconds: number) => void) | null = null;
/** The panel at ?tune=1, which only downloads when it's asked for. */
let tune: TunePanel | null = null;

/** Fits the view to the window. */
function fit(): void {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) { return; }
    screen.fit();
    stage.camera.aspect = width / height;
    stage.camera.updateProjectionMatrix();
    if (!promenade.player) { stage.watchCrowd(); }
}

function join(body: ActorBody): void {
    promenade.join(body, rng(body.o.seed + 1));
    display.show(promenade.player!);
}

/** The options menu opens or closes. */
function hold(on: boolean): void {
    promenade.pause(on);
    if (on) {
        stick.hidden = true;
    } else {
        graphics.paintTiles();
    }
}

/** Moves the game on by some seconds. */
function step(seconds: number): void {
    promenade.move(seconds);
    if (promenade.player) { display.update(promenade.player); }
    tune?.update();
}

const draw = () => screen.draw(stage);

const frames: FrameCalls = {
    frame(_dt, real) {
        meter?.(real);
        promenade.shakes = graphics.look.shake;
        if (promenade.paused) {
            promenade.showAgain();
            draw();
            return false;
        }
        // the crowd and the player see to long frames themselves
        step(real);
        if (!promenade.player) { stage.controls.update(); }
        draw();
        return true;
    },
    rate: (rate) => screen.adapt(rate, graphics.look.sharpness === null),
};
const loop = new FrameLoop(measuring ? measuring.watch(frames) : frames);

async function open(): Promise<void> {
    stage.show('park');
    fit();
    stage.lightAround(0, -4, 15);
    const busy = new Busy();
    const streams = makeStreams(run.seed);
    const recipe = rollPlayer();
    const player = engine.workshop.make({ recipe, close: false, simpler: false });
    await prepareRun(engine, streams, bodies, {
        tell: (share) => busy.show('Getting the park ready', share),
        said: (message) => measuring?.reach(message || 'The park was there'),
    });
    const parts = await player;
    measuring?.reach('Everyone and the park were there');
    engine.workshop.close();
    promenade.fill(bodies, run.people, streams);
    join(engine.assemble(recipe, parts!));
    busy.hide();
    addOptionsMenu(options, hold, run);
    meter = addFrameRate(options);
    if (search.get('tune') === '1') {
        const { addTunePanel } = await import('./tune/panel.ts');
        tune = addTunePanel({ announcer: promenade.announcer, player: () => promenade.player }, describeRun(run));
    }
    measuring?.ready();
}

addControls({
    surface: viewport,
    stick,
    input: promenade.input,
    view: promenade.view,
    playing: () => promenade.player !== null,
    paused: () => promenade.paused,
    started: () => display.hideHint(),
});
addEventListener('resize', fit);
// Nothing on the page uses the bubbles' font weight, so it is asked for here.
document.fonts.load('800 54px Figtree').catch(() => {});

/** Waiting for the hooks at the top level would never end once built: they need this file's own code. */
async function openForChecks(): Promise<void> {
    const [{ exposeGame }] = await Promise.all([import('./test-hooks.ts'), open()]);
    exposeGame(engine, { promenade, options, run, pool: bodies, join: () => join(engine.buildPersonNow(rollPlayer(), false)), hold, fit, step, draw });
}

if (test) {
    void openForChecks();
} else {
    void open();
    loop.run();
}
