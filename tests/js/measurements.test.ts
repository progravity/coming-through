// What phones measure for `composer run phone`: that it arrives, that nothing harmful does, and that players never get any of it.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite-plus';
import { describe, receiveMeasurements } from '../../scripts/measurements.ts';
import type { PlayReport } from '../../resources/js/game/measuring/reports.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'measurements-'));
after(() => rmSync(folder, { recursive: true, force: true }));

const PLAY: PlayReport = {
    kind: 'play',
    stretch: 1,
    seconds: 10,
    framesPerSecond: 58.2,
    slowest: [40, 31],
    parts: { people: 1, bodies: 2, drawing: 3, other: 0.5, waiting: 10 },
    triangles: 412345,
    drawCalls: 210,
    sharpness: 1.75,
    options: 'automatic: shadows full',
};

test('a report is printed and saved, and anything else is refused', async () => {
    const file = join(folder, 'reports.jsonl');
    const printed: string[] = [];
    const { server, port } = await receiveMeasurements('127.0.0.1', { file, print: (text) => printed.push(text) });
    const send = async (body: string) => (await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body })).status;
    try {
        assert.equal(await send(JSON.stringify(PLAY)), 204);
        assert.equal(await send('not a report'), 400);
        assert.equal(await send(JSON.stringify({ kind: 'play', stretch: 'x' })), 400);
        assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 405);
        await assert.rejects(send(JSON.stringify({ ...PLAY, options: 'x'.repeat(100_000) })));
    } finally {
        server.close();
    }

    const lines = readFileSync(file, 'utf8').trim().split('\n');
    assert.equal(lines.length, 1);
    assert.equal(JSON.parse(lines[0]).framesPerSecond, 58.2);
    assert.equal(printed.length, 1);
    assert.match(printed[0], /58\.2 frames a second[\s\S]*412,345 triangles/);
});

test('nothing sent from the network can control the terminal', () => {
    const lines = describe({ ...PLAY, options: '\u001b[2J\nfake line' });
    assert.ok(lines.every((line) => /^[\x20-\x7e]*$/.test(line)));
});

/** Every file of the game as it's built, and which of the game's own files are in it. */
async function buildGame(measureTo: string | undefined): Promise<{ code: string; modules: string[] }> {
    const before = process.env.VITE_MEASURE_TO;
    if (measureTo) { process.env.VITE_MEASURE_TO = measureTo; } else { delete process.env.VITE_MEASURE_TO; }
    try {
        const result = await build({
            root,
            configFile: false,
            logLevel: 'silent',
            publicDir: false,
            build: { write: false, rollupOptions: { input: ['main', 'labs/people', 'labs/places', 'labs/crowd'].map((name) => join(root, `resources/js/game/${name}.ts`)) } },
        });
        const { output } = result as Extract<typeof result, { output: unknown }>;
        return {
            code: output.map((file) => (file.type === 'chunk' ? file.code : String(file.source))).join('\n'),
            modules: output.flatMap((file) => (file.type === 'chunk' ? Object.entries(file.modules).filter(([, { renderedLength }]) => renderedLength).map(([name]) => name) : [])),
        };
    } finally {
        if (before === undefined) { delete process.env.VITE_MEASURE_TO; } else { process.env.VITE_MEASURE_TO = before; }
    }
}

/** Things only the measuring uses, that a build can't rename. */
const TRACES = /sendBeacon|framesPerSecond|in all the workers together/;

test('the game players get has nothing in it that measures', async () => {
    const { code, modules } = await buildGame(undefined);
    assert.ok(modules.some((name) => name.endsWith('/game/main.ts')));
    assert.deepEqual(modules.filter((name) => name.includes('/measuring/')), []);
    assert.ok(!TRACES.test(code));
});

test('the build for phone testing measures', async () => {
    const { code, modules } = await buildGame('http://192.0.2.1:1234/');
    assert.ok(modules.some((name) => name.endsWith('/measuring/measuring.ts')));
    assert.ok(TRACES.test(code));
    assert.ok(code.includes('http://192.0.2.1:1234/'));
});
