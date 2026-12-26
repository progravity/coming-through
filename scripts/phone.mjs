// Builds the game and serves the built version to phones on the same network: composer run phone. There's no dev server, so
// nothing reloads by itself, and it's as fast as it will be for players. A dev server can go on running beside it.
// This build, and no other, also measures how it loads and runs, and sends that here: it's printed, and saved in MEASUREMENTS.
import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import { lanAddress } from './lan.ts';
import { receiveMeasurements } from './measurements.ts';

const FIRST_PORT = 8000;
const LAST_PORT = 8020;
const MEASUREMENTS = 'storage/phone-measurements.jsonl';
const cwd = fileURLToPath(new URL('..', import.meta.url));

const answers = (host, port) => new Promise((resolve) => {
    const socket = connect({ host, port });
    const finish = (answer) => {
        socket.destroy();
        resolve(answer);
    };
    socket.setTimeout(500, () => finish(false));
    socket.on('connect', () => finish(true));
    socket.on('error', () => finish(false));
});

/** The first port nothing uses, even if only this computer can reach it. */
async function freePort(address) {
    for (let port = FIRST_PORT; port <= LAST_PORT; port += 1) {
        const used = await Promise.all(['127.0.0.1', '::1', address].map((host) => answers(host, port)));
        if (!used.includes(true)) { return port; }
    }
    throw new Error(`Every port from ${FIRST_PORT} to ${LAST_PORT} is in use.`);
}

const address = lanAddress();
const receiver = await receiveMeasurements(address, { file: `${cwd}${MEASUREMENTS}`, print: (text) => console.log(text) });
// in a folder of its own, so that nothing else ever serves the build that measures itself
const buildDirectory = `phone-build-${receiver.port}`;
process.on('exit', () => rmSync(`${cwd}public/${buildDirectory}`, { recursive: true, force: true }));
const { status } = spawnSync('npm', ['run', 'build'], {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, VITE_BUILD_DIRECTORY: buildDirectory, VITE_MEASURE_TO: `http://${address}:${receiver.port}/` },
});
if (status !== 0) { process.exit(status ?? 1); }

const port = await freePort(address);
const server = spawn('php', ['artisan', 'serve', '--no-reload', '--host=0.0.0.0', `--port=${port}`], {
    cwd,
    stdio: 'inherit',
    env: {
        ...process.env,
        // these count over .env, and only for this server
        VITE_USE_BUILD: 'true',
        VITE_BUILD_DIRECTORY: buildDirectory,
        APP_DEBUG: 'false',
        APP_URL: `http://${address}:${port}`,
        BOOST_BROWSER_LOGS_WATCHER: 'false',
        PHP_CLI_SERVER_WORKERS: '4',
    },
});
console.log(`\nOn a phone on the same network, open  http://${address}:${port}/play\nWhat the phone measures shows up here, and is saved in ${MEASUREMENTS}.\nPress Ctrl+C to stop.\n`);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) { process.on(signal, () => server.kill(signal)); }
server.on('exit', (code) => process.exit(code ?? 0));
