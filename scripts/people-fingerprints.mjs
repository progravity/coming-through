// Checks in a real browser that every person still comes out exactly the same: who they are, their shape at every detail
// level, their skeleton and their painted texture. tests/js/people.test.ts checks what it can without a browser.
//
//   node scripts/people-fingerprints.mjs             compare with scripts/people-fingerprints.json
//   node scripts/people-fingerprints.mjs --record    write that file from the code as it is now
//
// Add an address to check a site other than this one, and set CHROME_PATH if Chrome isn't in the usual Mac place.
//
// The painting and the detail levels are made by Chrome and the graphics chip, so another machine or Chrome version may
// give other fingerprints for the same code. To compare two versions of the code there, record from the older one first.
import { readFileSync, writeFileSync } from 'node:fs';
import { CAST, castName, castRecipe } from '../tests/js/people/cast.ts';
import { digest, geometryPrint, recipePrint, skeletonPrint } from '../tests/js/people/fingerprint.ts';
import { differences, openChrome, SITE } from './chrome.mjs';

const FILE = new URL('./people-fingerprints.json', import.meta.url);
const record = process.argv.includes('--record');
const site = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? SITE;
/** Tabs working at once. Each builds its share of the people. */
const TABS = 4;

/** Runs in the page. Builds one person the way the People lab does, close up, and the way the crowd does. */
async function fingerprintPerson(member) {
    const { D } = window;
    const recipe = castRecipe(member, D);
    const print = { recipe: await recipePrint(recipe) };
    const paint = ({ tex }) => {
        const { width, height } = tex.image;
        return digest([`${width}x${height}`, tex.image.getContext('2d').getImageData(0, 0, width, height).data]);
    };

    const close = D.buildPerson(recipe, true);
    const actor = D.makeActor(close, D.rng(member.seed));
    print.skeleton = await skeletonPrint(actor, close.armNeed);
    print.start = await digest([JSON.stringify([actor.style, actor.phase, actor.next, actor.lookIn, actor.blink])]);
    print.closeUp = await geometryPrint(close.geo);
    print.closeUpPaint = await paint(close);

    const far = D.addLevels(D.buildPerson(recipe, false));
    print.levels = await Promise.all(far.lods.map(geometryPrint));
    print.shadows = await Promise.all(far.shades.map(geometryPrint));
    print.crowdPaint = await paint(far);

    for (const body of [close, far]) {
        [body.geo, ...(body.lods ?? []), ...(body.shades ?? [])].forEach((geometry) => geometry.dispose());
        body.tex.dispose();
        body.mat.dispose();
    }
    return print;
}

const helpers = [castRecipe, digest, recipePrint, geometryPrint, skeletonPrint, fingerprintPerson];
const chrome = await openChrome();
try {
    const tabs = await Promise.all(Array.from({ length: TABS }, () => chrome.openGame(site, helpers)));
    const prints = new Array(CAST.length);
    let next = 0;
    await Promise.all(tabs.map(async (run) => {
        while (next < CAST.length) {
            const i = next;
            next += 1;
            prints[i] = await run(`fingerprintPerson(${JSON.stringify(CAST[i])})`);
        }
    }));
    const people = Object.fromEntries(CAST.map((member, i) => [castName(member, i), prints[i]]));
    const madeWith = await chrome.describe(tabs[0]);

    if (record) {
        writeFileSync(FILE, `${JSON.stringify({ madeWith, people }, null, 1)}\n`);
        console.log(`Recorded ${CAST.length} people with ${madeWith}.`);
    } else {
        const was = JSON.parse(readFileSync(FILE, 'utf8'));
        const names = [...new Set([...Object.keys(was.people), ...Object.keys(people)])];
        const changed = names.map((name) => [name, differences(was.people[name], people[name])]).filter(([, keys]) => keys.length);
        for (const [name, keys] of changed) { console.error(`${name}: ${keys.join(', ')}`); }
        if (changed.length) {
            console.error(`${changed.length} of ${names.length} people changed.`);
            if (was.madeWith !== madeWith) { console.error(`They were recorded with ${was.madeWith} and this is ${madeWith}, which may be why.`); }
            process.exitCode = 1;
        } else {
            console.log(`ok: all ${names.length} people are exactly the same`);
        }
    }
} finally {
    await chrome.close();
}
