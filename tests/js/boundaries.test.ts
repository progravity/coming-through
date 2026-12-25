// What happens is kept apart from how it's shown: the code that decides what the crowd and the player do never uses three.js, the
// page or the graphics options, not even through something it imports.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const GAME = new URL('../../resources/js/game/', import.meta.url);
const PAGE = /\b(?:document|window|addEventListener|requestAnimationFrame|performance|localStorage|devicePixelRatio|innerWidth|innerHeight)\b(?=[.(\s])/;

/** What a file really loads. Types are gone by the time it runs. */
function imports(code: string): string[] {
    return [...code.matchAll(/^import (?!type\b)[^;]*?from '([^']+)';/gm)].map(([, path]) => path);
}

const withoutComments = (code: string): string => code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

for (const folder of ['crowd/', 'player/']) {
    test(`${folder} only decides what happens`, () => {
        const waiting = readdirSync(new URL(folder, GAME)).map((name) => new URL(folder + name, GAME));
        const checked = new Set<string>();
        while (waiting.length) {
            const file = waiting.pop()!;
            if (checked.has(file.href)) { continue; }
            checked.add(file.href);
            const name = file.href.slice(GAME.href.length);
            const code = readFileSync(file, 'utf8');
            assert.doesNotMatch(withoutComments(code), PAGE, `${name} uses the page`);
            for (const path of imports(code)) {
                assert.ok(path.startsWith('.'), `${name} uses ${path}`);
                const next = new URL(path, file);
                assert.ok(!/^(?:stage\/|options)/.test(next.href.slice(GAME.href.length)), `${name} uses ${path}`);
                waiting.push(next);
            }
        }
        assert.ok(checked.size > 5);
    });
}
