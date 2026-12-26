import tailwindcss from '@tailwindcss/vite';
import laravel from 'laravel-vite-plugin';
import { bunny } from 'laravel-vite-plugin/fonts';
import { defineConfig, lazyPlugins } from 'vite-plus';
import { lanAddress, refuseUnsafeVitePlus } from './scripts/lan.ts';

/**
 * Phone testing with a dev server (`composer run dev:lan`). Vite listens on every interface and
 * writes this machine's LAN address into public/hot, so a page served by
 * `php artisan serve --host=0.0.0.0` asks for its scripts somewhere a phone can reach.
 *
 * Plain HTTP on purpose: with the site secured in Herd the Laravel plugin would otherwise serve
 * Vite with the coming-through.test certificate, which a phone reaching an IP address rejects.
 */
function lanServer() {
    if (process.env.VITE_LAN !== '1') {
        return {};
    }

    refuseUnsafeVitePlus();

    return { host: '0.0.0.0', https: false, hmr: { host: lanAddress() } };
}

export default defineConfig({
    plugins: lazyPlugins(() => [
        laravel({
            input: [
                'resources/css/app.css',
                'resources/js/app.js',
                'resources/js/passkeys.js',
                // The game at /play.
                'resources/css/game.css',
                'resources/js/game/main.ts',
                // The labs at /lab.
                'resources/css/labs.css',
                'resources/js/game/labs/people.ts',
                'resources/js/game/labs/places.ts',
                'resources/js/game/labs/crowd.ts',
            ],
            // `composer run phone` builds into a folder of its own.
            buildDirectory: process.env.VITE_BUILD_DIRECTORY || 'build',
            refresh: true,
            fonts: [
                bunny('Instrument Sans', {
                    weights: [400, 500, 600],
                }),
                // The game's font. Not preloaded, because the app's own pages include every font listed here.
                bunny('Figtree', {
                    weights: [500, 700, 800],
                    preload: false,
                }),
            ],
        }),
        tailwindcss(),
    ]),
    build: {
        // three.js alone is about 600 kB minified, so the game bundle is expected to be large.
        chunkSizeWarningLimit: 1024,
    },
    server: {
        cors: true,
        ...lanServer(),
        watch: {
            ignored: [
                '**/.agents/**',
                '**/.claude/**',
                '**/.cursor/**',
                '**/.junie/**',
                '**/storage/framework/views/**',
                '**/vendor/**',
            ],
        },
    },
});
