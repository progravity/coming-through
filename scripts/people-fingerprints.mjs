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
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CAST, castName, castRecipe } from '../tests/js/people/cast.ts';
import { digest, geometryPrint, recipePrint, skeletonPrint } from '../tests/js/people/fingerprint.ts';

const FILE = new URL('./people-fingerprints.json', import.meta.url);
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const record = process.argv.includes('--record');
const site = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'https://coming-through.test/play?demo&test=1';
/** Tabs working at once. Each builds its share of the people. */
const TABS = 4;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs in the page. Builds one person the way the Wardrobe does, close up, and the way the crowd does. */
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

async function openChrome(profile) {
    const flags = ['--headless=new', '--ignore-certificate-errors', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`];
    const chrome = spawn(CHROME, [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const address = await new Promise((resolve, reject) => {
        let text = '';
        chrome.on('error', reject);
        chrome.on('exit', () => reject(new Error(`Chrome stopped before it was ready:\n${text}`)));
        chrome.stderr.on('data', (data) => {
            text += data;
            const found = /ws:\/\/\S+/.exec(text);
            if (found) { resolve(found[0]); }
        });
    });
    const socket = new WebSocket(address);
    await new Promise((resolve) => { socket.onopen = resolve; });
    const waiting = new Map();
    const errors = [];
    let calls = 0;
    socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.method === 'Runtime.exceptionThrown') {
            const { text, exception } = message.params.exceptionDetails;
            errors.push(exception?.description ?? text);
        }
        waiting.get(message.id)?.(message);
        waiting.delete(message.id);
    };
    const send = (method, params, sessionId) => new Promise((resolve) => {
        calls += 1;
        waiting.set(calls, resolve);
        socket.send(JSON.stringify({ id: calls, method, params, sessionId }));
    });
    /** Opens a tab and returns a function that runs code in it. */
    const openTab = async (url) => {
        const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
        const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
        await send('Runtime.enable', {}, sessionId);
        await send('Page.enable', {}, sessionId);
        await send('Page.navigate', { url }, sessionId);
        return async (expression) => {
            const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
            if (result.exceptionDetails) {
                throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
            }
            return result.result.value;
        };
    };
    const close = async () => {
        const stopped = new Promise((resolve) => { chrome.on('exit', resolve); });
        chrome.kill();
        await stopped;
    };
    return { openTab, close, errors };
}

/** Opens the demo in a new tab, ready to fingerprint people. */
async function openDemo(chrome) {
    const run = await chrome.openTab(site);
    for (let tries = 0; !(await run('window.done === 1')); tries += 1) {
        if (chrome.errors.length || tries > 150) { throw new Error(`${site} didn't finish loading. ${chrome.errors.join('\n')}`); }
        await sleep(200);
    }
    const helpers = [castRecipe, digest, recipePrint, geometryPrint, skeletonPrint, fingerprintPerson];
    await run(helpers.map((helper) => `window.${helper.name} = ${helper};`).join('\n'));
    return run;
}

/** What differs between two fingerprints, by name. */
const differences = (was, now) => Object.keys({ ...was, ...now }).filter((key) => JSON.stringify(was?.[key]) !== JSON.stringify(now?.[key]));

const profile = mkdtempSync(join(tmpdir(), 'people-fingerprints-'));
const chrome = await openChrome(profile);
try {
    const tabs = await Promise.all(Array.from({ length: TABS }, () => openDemo(chrome)));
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
    const madeWith = `${await tabs[0]('navigator.userAgent.match(/Chrome\\/\\d+/)[0]')} on ${process.platform} ${process.arch}`;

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
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
