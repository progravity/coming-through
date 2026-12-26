// Checks in a real browser that the park still comes out exactly the same: every object, the painted tiles at both sizes, and
// the whole park as the crowd walks through it. tests/js/places.test.ts checks what it can without a browser.
//
//   node scripts/places-fingerprints.mjs             compare with scripts/places-fingerprints.json
//   node scripts/places-fingerprints.mjs --record    write that file from the code as it is now
//
// Add an address to check a site other than this one. The tiles are painted by Chrome, and its sin and others can differ in the
// last bit, so another machine or Chrome version may give other fingerprints for the same code. To compare two versions of the
// code there, record from the older one first.
import { readFileSync, writeFileSync } from 'node:fs';
import { digest } from '../tests/js/people/fingerprint.ts';
import { parkCode } from '../tests/js/places/park-code.ts';
import { materialPrint, objectPrints, parkPrints, scenePrint, shapePrint, tilePrints } from '../tests/js/places/record.ts';
import { differences, openChrome, SITE } from './chrome.mjs';

const FILE = new URL('./places-fingerprints.json', import.meta.url);
const record = process.argv.includes('--record');
const site = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? SITE;

/** Run in the page, where test-hooks.ts gives us the park's code as D.places. */
async function objectsInPage() {
    const { places, rng } = window.D;
    const code = parkCode(places);
    const prints = {};
    for (const { key } of code.objects) { prints[key] = await objectPrints(code, key, rng); }
    return prints;
}
async function parkInPage() {
    const code = parkCode(window.D.places);
    const park = await parkPrints(code);
    return { park, 'tiles at 256': await tilePrints(code, 256), 'tiles at 512': await tilePrints(code, 512) };
}
const helpers = [parkCode, digest, shapePrint, materialPrint, scenePrint, objectPrints, parkPrints, tilePrints, objectsInPage, parkInPage];

const chrome = await openChrome();
try {
    const tabs = await Promise.all([chrome.openGame(site, helpers), chrome.openGame(site, helpers)]);
    const [objects, park] = await Promise.all([tabs[0]('objectsInPage()'), tabs[1]('parkInPage()')]);
    const prints = { ...objects, ...park };
    const madeWith = await chrome.describe(tabs[0]);

    if (record) {
        writeFileSync(FILE, `${JSON.stringify({ madeWith, prints }, null, 1)}\n`);
        console.log(`Recorded the park and ${Object.keys(objects).length} objects with ${madeWith}.`);
    } else {
        const was = JSON.parse(readFileSync(FILE, 'utf8'));
        const changed = differences(was.prints, prints);
        for (const name of changed) { console.error(`${name}: ${differences(was.prints[name], prints[name]).slice(0, 8).join(', ')}`); }
        if (changed.length) {
            if (was.madeWith !== madeWith) { console.error(`They were recorded with ${was.madeWith} and this is ${madeWith}, which may be why.`); }
            process.exitCode = 1;
        } else {
            console.log(`ok: the park, its tiles and all ${Object.keys(objects).length} objects are exactly the same`);
        }
    }
} finally {
    await chrome.close();
}
