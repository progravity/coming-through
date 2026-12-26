// Listens for what phones measure while they play the game from `composer run phone`, prints it and saves it.
import { appendFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FrameParts, Report } from '../resources/js/game/measuring/reports.ts';

/** Reports are about 1 kB. Anything much longer isn't one. */
const LONGEST = 16 * 1024;
/** Enough for hours of play, and little enough that nobody on the network can fill the disk. */
const MOST = 5000;

export interface ReceiverTools {
    /** Where every report is added, as a line of JSON. */
    file: string;
    print(text: string): void;
}

/** Starts listening on any free port. Reports go to `http://<address>:<port>/`. */
export async function receiveMeasurements(address: string, { file, print }: ReceiverTools): Promise<{ server: Server; port: number }> {
    let received = 0;
    const server = createServer((request, response) => {
        const chunks: Buffer[] = [];
        let length = 0;
        const answer = (status: number) => response.writeHead(status, { Connection: 'close' }).end();
        if (request.method !== 'POST' || received >= MOST) {
            answer(request.method === 'POST' ? 429 : 405);
            return;
        }
        request.on('data', (chunk: Buffer) => {
            length += chunk.length;
            if (length > LONGEST) {
                request.destroy();
                return;
            }
            chunks.push(chunk);
        });
        request.on('error', () => {});
        request.on('end', () => {
            try {
                const report = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Report;
                const lines = describe(report);
                const from = (request.socket.remoteAddress ?? '').replace('::ffff:', '');
                appendFileSync(file, `${JSON.stringify({ received_at: new Date().toISOString(), from, ...report })}\n`);
                received++;
                print(`\n[${from}] ${lines.join('\n  ')}`);
                answer(204);
            } catch {
                answer(400);
            }
        });
    });
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, address, resolve);
    });
    return { server, port: (server.address() as AddressInfo).port };
}

const PARTS: Record<keyof FrameParts, string> = {
    people: 'crowd and player', bodies: 'moving bodies', drawing: 'drawing', other: 'everything else', waiting: 'waiting for the screen or graphics chip',
};

/** Anyone on the network can send something, so nothing of it reaches the terminal but plain letters and numbers. */
const plain = (value: unknown): string => String(value).replace(/[^\x20-\x7e]/g, '?').slice(0, 300);

function number(value: unknown): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) { throw new TypeError('Not a number.'); }
    return value;
}

const seconds = (ms: unknown): string => `${(number(ms) / 1000).toFixed(2)} s`;

/** What a report says, a line for each thing. Throws if it isn't one. */
export function describe(report: Report): string[] {
    switch (report.kind) {
        case 'device':
            return [
                `Opened: ${number(report.people)} people, seed ${plain(report.seed)}`,
                `Browser      ${plain(report.browser)}`,
                `Screen       ${number(report.width)} x ${number(report.height)}, sharpness ${number(report.pixelRatio)}`,
                `Processor    ${plain(report.cores ?? 'unknown')} cores, ${number(report.workers)} background workers`
                    + (report.memory === null ? '' : `, ${number(report.memory)} GB of memory or more`),
                `Graphics     ${plain(report.graphics ?? 'unknown')}`,
            ];
        case 'loading':
            return [
                `Could be played after ${seconds(report.ready)}`,
                'What was reached, and when:',
                ...report.reached.map(([what, at]) => `  ${seconds(at).padStart(8)}  ${plain(what)}`),
                'Work, much of it at the same time:',
                ...report.work.map(([what, ms]) => `  ${seconds(ms).padStart(8)}  ${plain(what)}`),
                ...(report.builtOnPage ? [`  ${number(report.builtOnPage)} people had to be built on the page`] : []),
            ];
        case 'play':
            return [
                `Play, stretch ${number(report.stretch)}: ${number(report.framesPerSecond)} frames a second over ${number(report.seconds)} s`,
                `Slowest frames   ${report.slowest.map((ms) => `${number(ms)} ms`).join(', ')}`,
                `Each frame       ${Object.entries(PARTS).map(([part, name]) => `${name} ${number(report.parts[part as keyof FrameParts])} ms`).join(', ')}`,
                `Drawn            ${number(report.triangles).toLocaleString('en-US')} triangles in ${number(report.drawCalls)} draws, sharpness ${number(report.sharpness)}`,
                `Options          ${plain(report.options)}`,
            ];
        default:
            throw new TypeError('Not a report.');
    }
}
