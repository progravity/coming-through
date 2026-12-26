// Checks in a real browser that people still move exactly the same, using the same routines as tests/js/movement.test.ts.
//
//   node scripts/movement-fingerprints.mjs             compare with scripts/movement-fingerprints.json
//   node scripts/movement-fingerprints.mjs --record    write that file from the code as it is now
//
// Add an address to check a site other than this one. Browsers' sin and others can differ in the last bit, so another Chrome
// version or kind of processor may give other fingerprints for the same code. To compare two versions of the code there,
// record from the older one first.
import { readFileSync, writeFileSync } from 'node:fs';
import { CAST, castName, castRecipe } from '../tests/js/people/cast.ts';
import { digest } from '../tests/js/people/fingerprint.ts';
import { chooseActivities, perform, ROUTINES } from '../tests/js/people/routines.ts';
import { differences, openChrome, SITE } from './chrome.mjs';

const FILE = new URL('./movement-fingerprints.json', import.meta.url);
const record = process.argv.includes('--record');
const site = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? SITE;
/** Tabs working at once. Each does its share of the routines. */
const TABS = 4;

/** Run in the page, where test-hooks.ts gives us its movement as D.moves. */
function doRoutine(routine) {
    return perform(routine, window.D.moves, { ...window.D, digest });
}
function doActivities(member) {
    return chooseActivities(castRecipe(member, window.D), member.seed, window.D.moves, { ...window.D, digest });
}
const helpers = [castRecipe, digest, perform, chooseActivities, doRoutine, doActivities];

const jobs = [
    ...ROUTINES.map((routine) => [routine.name, `doRoutine(${JSON.stringify(routine)})`]),
    ...CAST.map((member, i) => [`activities, ${castName(member, i)}`, `doActivities(${JSON.stringify(member)})`]).filter((_, i) => i % 4 === 0),
];

const chrome = await openChrome();
try {
    const tabs = await Promise.all(Array.from({ length: TABS }, () => chrome.openGame(site, helpers)));
    const prints = new Array(jobs.length);
    let next = 0;
    await Promise.all(tabs.map(async (run) => {
        while (next < jobs.length) {
            const i = next;
            next += 1;
            prints[i] = await run(jobs[i][1]);
        }
    }));
    const routines = Object.fromEntries(jobs.map(([name], i) => [name, prints[i]]));
    const madeWith = await chrome.describe(tabs[0]);

    if (record) {
        writeFileSync(FILE, `${JSON.stringify({ madeWith, routines }, null, 1)}\n`);
        console.log(`Recorded ${jobs.length} routines with ${madeWith}.`);
    } else {
        const was = JSON.parse(readFileSync(FILE, 'utf8'));
        const changed = differences(was.routines, routines);
        for (const name of changed) {
            const steps = typeof routines[name] === 'object' ? `: from "${differences(was.routines[name], routines[name])[0]}" on` : '';
            console.error(`${name}${steps}`);
        }
        if (changed.length) {
            console.error(`${changed.length} of ${jobs.length} routines changed.`);
            if (was.madeWith !== madeWith) { console.error(`They were recorded with ${was.madeWith} and this is ${madeWith}, which may be why.`); }
            process.exitCode = 1;
        } else {
            console.log(`ok: all ${jobs.length} routines are exactly the same`);
        }
    }
} finally {
    await chrome.close();
}
