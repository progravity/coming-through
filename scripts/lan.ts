// What phone testing needs, for vite.config.js and phone.mjs: this computer's address on the network, and a check that Vite+ is
// safe to open to it.
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

/** Before this, anyone on the network could run code through a dev server opened to it: GHSA-p4f5-76q4-ffq7. */
const SAFE = [1, 5, 1];

interface Package {
    name: string;
    version: string;
}

/** Set VITE_LAN_HOST to choose the address when the computer has more than one. */
export function lanAddress(): string {
    const address = process.env.VITE_LAN_HOST
        ?? Object.values(networkInterfaces()).flat().find((found) => found && found.family === 'IPv4' && !found.internal)?.address;

    if (!address) {
        throw new Error('This computer has no address on a network. Join one, or set VITE_LAN_HOST to its IP address.');
    }

    return address;
}

/** Whether a version of Vite+ is safe to open to the network. A preview of the first safe version isn't. */
export function isSafeVitePlus(version: string): boolean {
    const numbers = /^(\d+)\.(\d+)\.(\d+)(-)?/.exec(version);
    if (!numbers) { return false; }
    const parts = numbers.slice(1, 4).map(Number);
    const at = parts.findIndex((part, i) => part !== SAFE[i]);

    return at < 0 ? !numbers[4] : parts[at] > SAFE[at];
}

/** Stops if what's installed isn't safe: Vite+ itself, and its core, which is installed as `vite` and answers the requests. */
export function refuseUnsafeVitePlus(readPackage: (folder: string) => Package = installed): void {
    for (const [folder, name] of [['vite-plus', 'vite-plus'], ['vite', '@voidzero-dev/vite-plus-core']]) {
        const found = readPackage(folder);
        if (found.name !== name || !isSafeVitePlus(found.version)) {
            throw new Error(`Not opening the dev server to the network: ${found.name} ${found.version} is installed, and this needs `
                + `${name} ${SAFE.join('.')} or later (GHSA-p4f5-76q4-ffq7). Run npm install, or use composer run phone, which has no dev server.`);
        }
    }
}

const installed = (folder: string): Package => JSON.parse(readFileSync(new URL(`../node_modules/${folder}/package.json`, import.meta.url), 'utf8')) as Package;
