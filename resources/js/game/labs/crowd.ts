// The Crowd lab, /lab/crowd: a run's crowd on its own, seen from the path or from above and turned by hand, with what it costs to
// draw. The same seed and number of people are the same crowd as at /play.
import { makeStreams, randomSeed } from '../core/rng.ts';
import { prepareRun } from '../dress-crowd.ts';
import { Promenade } from '../promenade.ts';
import { linkToRun, type Run } from '../run.ts';
import { element, findElement } from '../shared/element.ts';
import { type ActorBody, disposeBody } from '../stage/actor.ts';
import { Address } from './address.ts';
import { chipName, measure, reportOf, type Result, ROUNDS, tableOf, verdict } from './benchmark.ts';
import type { LabCamera, Room } from './camera.ts';
import { CROWD_ADDRESS, type CrowdShown, type SeenFrom } from './crowd-address.ts';
import { addSwitch, describeFigures, Lab, markChosen, SLOW } from './lab.ts';

/** How wide the camera sees, in degrees, and the farthest it can be moved by hand. */
const FOV = 28;
const FARTHEST = 40;
/** Where the camera is and what it looks at, before it's turned by hand. */
const PLACES: Record<SeenFrom, { position: [number, number, number]; target: [number, number, number] }> = {
    path: { position: [0.6, 2, 12], target: [0, 1, 0] },
    above: { position: [0, 24, 9], target: [0, 0, -5] },
};
/** One frame of a 60 Hz screen, for the benchmark. */
const FRAME = 1 / 60;
/** How long a button says what it has done, in milliseconds. */
const SAY_FOR = 1600;

/** The people the crowd is made up of, and the seed they were rolled from. */
let bodies: ActorBody[] = [];
let dressedFor: number | null = null;
/** Whether they're all there, once that's known. */
let dressed: Promise<boolean> = Promise.resolve(false);
/** The run on the path now. */
let filled: Run | null = null;
let measuring = false;
/** Where the camera was last put, or null to put it back. */
let seenFrom: SeenFrom | null = null;

const lab = new Lab({ move, aim, rated });
const { cast, screen, stage } = lab.engine;
const promenade = new Promenade(lab.engine);
const address = new Address<CrowdShown>(CROWD_ADDRESS, () => void show());

function move(_dt: number, real: number): void {
    // the crowd sees to long frames itself
    promenade.move(real);
}

function aim(camera: LabCamera, room: Room): void {
    const { position, target } = PLACES[address.shown.from];
    camera.fit(room, FOV);
    camera.lookFrom(position, target, FARTHEST);
}

function rated(framesPerSecond: number): void {
    if (cast.detail.savings) {
        screen.adapt(framesPerSecond, true);
    } else {
        screen.restoreSharpness();
    }
    findElement('figures').textContent = describeFigures(lab.engine, framesPerSecond);
}

/** Shows what the address says. */
async function show(): Promise<void> {
    const { run, from } = address.shown;
    showChoices();
    if (seenFrom !== from) {
        seenFrom = from;
        lab.fit(true);
    }
    // the benchmark shows it when it's done
    if (measuring) { return; }
    const wanted = lab.begin();
    if (dressedFor !== run.seed) {
        promenade.empty(bodies);
        bodies.forEach(disposeBody);
        bodies = [];
        dressedFor = run.seed;
        filled = null;
        dressed = prepareRun(lab.engine, makeStreams(run.seed), bodies, {
            tell: (share) => lab.tell('Getting the park ready', share),
            wanted: () => dressedFor === run.seed,
        });
    }
    if (filled?.people !== run.people) {
        filled = null;
        // another number of the same people goes on with those already begun
        if (!await dressed || !wanted()) { return; }
        fill(run);
        filled = run;
    }
    lab.tell('');
}

/** Puts a run's crowd on the path, from its start. */
function fill({ seed, people }: Pick<Run, 'seed' | 'people'>): void {
    promenade.fill(bodies, people, makeStreams(seed));
}

function showChoices(): void {
    const { run, from } = address.shown;
    markChosen(document.querySelectorAll<HTMLElement>('[data-people]'), ({ dataset }) => Number(dataset.people) === run.people);
    markChosen(document.querySelectorAll<HTMLElement>('[data-from]'), ({ dataset }) => dataset.from === from);
    findElement<HTMLInputElement>('seed').value = run.name;
    const play = findElement<HTMLAnchorElement>('play');
    play.href = linkToRun(run, play.href);
}

/** Measures each size of crowd in turn, then puts back what was there. */
async function runBenchmark(): Promise<Result[] | null> {
    if (measuring || !filled) { return null; }
    const { detail } = cast;
    const { seed } = filled;
    const before = { savings: detail.savings, walking: promenade.crowd.walking, rate: lab.rate };
    const controls = document.querySelectorAll<HTMLElement>('footer');
    const results: Result[] = [];
    measuring = true;
    lab.held = true;
    lab.rate = 1;
    promenade.crowd.walking = true;
    findElement('result').hidden = true;
    for (const part of controls) { part.inert = true; }
    screen.restoreSharpness();
    try {
        for (const round of ROUNDS) {
            detail.savings = round.savings;
            fill({ seed, people: round.people });
            lab.tell(`Testing ${round.people} people${round.savings ? '' : ', without the savings'}`);
            results.push(await measure(round, { renderer: screen.renderer, next: () => lab.step(FRAME), draw: () => lab.draw() }));
        }
    } finally {
        detail.savings = before.savings;
        promenade.crowd.walking = before.walking;
        lab.rate = before.rate;
        lab.held = false;
        measuring = false;
        filled = null;
        for (const part of controls) { part.inert = false; }
        void show();
    }
    showResults(results);
    return results;
}

function showResults(results: Result[]): void {
    const { clientWidth, clientHeight } = stage.viewport;
    findElement('verdict').textContent = verdict(results);
    findElement('results').replaceChildren(...tableOf(results).map((row) => element('tr', {}, ...row.map((text) => element('td', { textContent: text })))));
    findElement('result').hidden = false;
    findElement('close').focus({ preventScroll: true });
    const report = reportOf(results, `${clientWidth}x${clientHeight} at ${screen.full}x`, chipName(screen.renderer));
    const copy = findElement('copy');
    copy.onclick = async () => {
        try {
            await navigator.clipboard.writeText(report);
            copy.textContent = 'Copied';
        } catch {
            copy.textContent = 'Copy failed';
        }
        setTimeout(() => { copy.textContent = 'Copy results'; }, SAY_FOR);
    };
}

function closeResults(): void {
    if (findElement('result').hidden) { return; }
    findElement('result').hidden = true;
    findElement('benchmark').focus({ preventScroll: true });
}

const goTo = (changes: Partial<CrowdShown>): void => address.go({ ...address.shown, ...changes });
const goToRun = (changes: Record<string, string>): void => {
    const { run } = CROWD_ADDRESS.read(new URLSearchParams({ ...CROWD_ADDRESS.write(address.shown), ...changes }));
    goTo({ run });
};

for (const button of document.querySelectorAll<HTMLElement>('[data-people]')) {
    button.addEventListener('click', () => goToRun({ people: button.dataset.people! }));
}
for (const button of document.querySelectorAll<HTMLElement>('[data-from]')) {
    // pressing it again puts the camera back
    button.addEventListener('click', () => {
        seenFrom = null;
        goTo({ from: button.dataset.from as SeenFrom });
    });
}
findElement('new-cast').addEventListener('click', () => goToRun({ seed: String(randomSeed()) }));
findElement('seed-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const seed = findElement<HTMLInputElement>('seed').value.trim();
    goToRun(seed ? { seed } : {});
});
addSwitch('walk', promenade.crowd.walking, (on) => { promenade.crowd.walking = on; });
addSwitch('slow', false, (on) => { lab.rate = on ? SLOW : 1; });
addSwitch('outlines', false, (on) => { cast.detail.outlines = on; });
addSwitch('savings', cast.detail.savings, (on) => { cast.detail.savings = on; });
findElement('benchmark').addEventListener('click', () => void runBenchmark());
findElement('close').addEventListener('click', closeResults);
addEventListener('keydown', ({ key }) => { if (key === 'Escape') { closeResults(); } });

stage.show('park');
stage.lightAround(0, -4, 15);
void lab.open(show, { address, promenade, runBenchmark, bodies: () => bodies });
