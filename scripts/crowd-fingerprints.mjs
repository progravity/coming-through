// Checks in a real browser that the crowd and the player still do exactly the same, using the same runs as tests/js/crowd-run-*.test.ts.
//
//   node scripts/crowd-fingerprints.mjs             compare with scripts/crowd-fingerprints.json
//   node scripts/crowd-fingerprints.mjs --record    write that file from the code as it is now
//
// Add an address to check a site other than this one. Browsers' sin and others can differ in the last bit, so another Chrome
// version or kind of processor may give other fingerprints for the same code. To compare two versions of the code there,
// record from the older one first.
import { readFileSync, writeFileSync } from 'node:fs';
import { crowdCode } from '../tests/js/crowd/code.ts';
import { alongTheEdges, bumpEveryWay, longWalk, record as recordRun, RUNS, unevenFrames } from '../tests/js/crowd/runs.ts';
import { digest } from '../tests/js/people/fingerprint.ts';
import { differences, openChrome, SITE } from './chrome.mjs';

const FILE = new URL('./crowd-fingerprints.json', import.meta.url);
const recording = process.argv.includes('--record');
const site = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? SITE;
/** Tabs working at once. Each does its share of the runs. */
const TABS = 4;

/** Run in the page, where main.js gives us the crowd and the player in D. */
async function doRun(run) {
    if (window.D.state.view !== 'crowd') { await window.D.show('crowd'); }
    return record(run, crowdCode(window.D), { rng: window.D.rng, digest });
}
const helpers = [digest, recordRun, longWalk, alongTheEdges, bumpEveryWay, unevenFrames, crowdCode, doRun];

const chrome = await openChrome();
try {
    const tabs = await Promise.all(Array.from({ length: TABS }, () => chrome.openDemo(site, helpers)));
    const recordings = {};
    // the slowest first
    const waiting = RUNS.toSorted((a, b) => b.count - a.count);
    await Promise.all(tabs.map(async (run) => {
        while (waiting.length) {
            const next = waiting.shift();
            recordings[next.name] = await run(`doRun(${JSON.stringify(next)})`);
        }
    }));
    const runs = Object.fromEntries(RUNS.map(({ name }) => [name, recordings[name]]));
    const madeWith = await chrome.describe(tabs[0]);

    if (recording) {
        writeFileSync(FILE, `${JSON.stringify({ madeWith, runs }, null, 1)}\n`);
        console.log(`Recorded ${RUNS.length} runs with ${madeWith}.`);
    } else {
        const was = JSON.parse(readFileSync(FILE, 'utf8'));
        const changed = differences(was.runs, runs);
        for (const name of changed) {
            const [first] = differences(was.runs[name].print, runs[name].print);
            console.error(first ? `${name}: before ${first}` : `${name}: ${differences(was.runs[name], runs[name]).join(', ')}`);
        }
        if (changed.length) {
            console.error(`${changed.length} of ${RUNS.length} runs changed.`);
            if (was.madeWith !== madeWith) { console.error(`They were recorded with ${was.madeWith} and this is ${madeWith}, which may be why.`); }
            process.exitCode = 1;
        } else {
            console.log(`ok: all ${RUNS.length} runs are exactly the same`);
        }
    }
} finally {
    await chrome.close();
}
