// Runs the game in headless Chrome, for the scripts that take fingerprints there. Set CHROME_PATH if Chrome isn't in the
// usual Mac place.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The game's own page, which needs no login, unlike the labs. With ?test=1 it loads resources/js/game/test-hooks.ts, which gives
 * the scripts everything they check. The crowd recordings were taken with the people of seed 1.
 */
export const SITE = 'https://coming-through.test/play?test=1&seed=1';
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What differs between two fingerprints, by name. */
export const differences = (was, now) => Object.keys({ ...was, ...now }).filter((key) => JSON.stringify(was?.[key]) !== JSON.stringify(now?.[key]));

export async function openChrome() {
    const profile = mkdtempSync(join(tmpdir(), 'game-fingerprints-'));
    // the tabs that aren't in front would otherwise only get a moment every second, and loading takes many short pauses
    const awake = ['--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'];
    const flags = [...awake, '--headless=new', '--ignore-certificate-errors', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`];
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
        rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    };
    /** Opens the game in a new tab and gives the page some functions to run. They may only use each other and window.D. */
    const openGame = async (site, helpers) => {
        const run = await openTab(site);
        for (let tries = 0; !(await run('window.done === 1')); tries += 1) {
            if (errors.length || tries > 150) { throw new Error(`${site} didn't finish loading. ${errors.join('\n')}`); }
            await sleep(200);
        }
        await run(helpers.map((helper) => `window.${helper.name} = ${helper};`).join('\n'));
        return run;
    };
    /** What the recordings are made with. */
    const describe = async (run) => `${await run('navigator.userAgent.match(/Chrome\\/\\d+/)[0]')} on ${process.platform} ${process.arch}`;
    return { openGame, describe, close };
}
