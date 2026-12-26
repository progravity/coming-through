// Starts a background worker that builds people; see people/workshop.ts.
import address from './people/person-worker.ts?worker&url';

/** Throws if the browser won't have it. */
export function startPersonWorker(): Worker {
    const { href, origin } = new URL(address, import.meta.url);
    if (origin === location.origin) { return new Worker(href, { type: 'module' }); }
    // A browser only starts a worker from the page's own address, and a dev server or a CDN has another. So one is started from a
    // line of code that loads the real one.
    const line = URL.createObjectURL(new Blob([`import ${JSON.stringify(href)};`], { type: 'text/javascript' }));
    const worker = new Worker(line, { type: 'module' });
    setTimeout(() => URL.revokeObjectURL(line), 60_000);
    return worker;
}
