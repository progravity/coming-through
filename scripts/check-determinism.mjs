// Fails if the game could come out differently on another visit or another device. See CLAUDE.md, "Determinism rules".
//
// 1. Math.random may appear nowhere under resources/js/game/ but in core/rng.ts.
// 2. crowd/ and player/ may use only the parts of Math that give the same bits everywhere. The rest are in core/dmath.ts.
import { readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../resources/js/game/', import.meta.url);
const MAY_USE_RANDOM = 'core/rng.ts';
const RULES = /^(?:crowd|player)\//;
/** Exact by definition. */
const EXACT = new Set(['abs', 'ceil', 'floor', 'fround', 'imul', 'max', 'min', 'round', 'sign', 'sqrt', 'trunc', 'E', 'PI', 'SQRT1_2', 'SQRT2']);
/** These use the built-in math. */
const INEXACT_SHARED = new Set(['wrapAngle', 'bump', 'signedPower']);

/** What's wrong with one file. Exported so that a test can check the check. */
export function problems(name, code) {
    const found = [];
    code.split('\n').forEach((line, i) => {
        const say = (what) => found.push(`${name}:${i + 1}: ${what}: ${line.trim()}`);
        if (name !== MAY_USE_RANDOM && line.includes('Math.random')) { say('Math.random'); }
        if (!RULES.test(name) || /^\s*(?:\/\/|\/?\*)/.test(line)) { return; }
        const text = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
        const used = [...text.matchAll(/\bMath\s*\.\s*(\w+)/g)].map(([, part]) => part);
        const taken = /\{([^}]*)\}\s*=\s*Math\b/.exec(text);
        if (taken) { used.push(...taken[1].split(',').map((part) => part.split(':')[0].trim()).filter(Boolean)); }
        if (/\bMath\b(?!\s*\.\s*\w)/.test(text) && !taken) { say('Math as a whole'); }
        for (const part of used) { if (!EXACT.has(part)) { say(`Math.${part}`); } }
        if (text.includes('**')) { say('**'); }
        const shared = /import (?:type )?\{([^}]*)\} from '[^']*shared\/math\.ts'/.exec(text);
        for (const part of shared?.[1].split(',') ?? []) { if (INEXACT_SHARED.has(part.trim())) { say(`${part.trim()} from shared/math.ts`); } }
    });
    return found;
}

if (import.meta.main) {
    const found = readdirSync(ROOT, { recursive: true })
        .filter((name) => /\.(?:ts|js|mjs|tsx)$/.test(name))
        .flatMap((name) => problems(name, readFileSync(new URL(name, ROOT), 'utf8')));
    if (found.length) {
        console.error('Runs must be repeatable. Take random numbers from a stream of core/rng.ts, and math in crowd/ and player/ from core/dmath.ts:');
        for (const line of found) { console.error(`  resources/js/game/${line}`); }
        process.exit(1);
    }
    console.log('ok: no Math.random outside core/rng.ts, and only exact math in crowd/ and player/');
}
