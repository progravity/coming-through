<?php

use App\Providers\AppServiceProvider;
use Illuminate\Support\Facades\Vite;

test('the game page is public and carries what the player sees', function () {
    $this->withoutVite();

    $this->get(route('play'))
        ->assertOk()
        ->assertSee('<title>'.config('app.name'), false)
        ->assertSee('id="stage"', false)
        ->assertSee('id="busy"', false)
        ->assertSee('id="hud"', false)
        ->assertSee('id="hint"', false)
        ->assertSee('id="stick"', false);
});

test('the game page loads the game script and stylesheet, and nothing of the labs or the app shell', function () {
    // A hot file of its own, so the test reads the tags @vite writes without needing a build.
    $hot = storage_path('framework/testing/play-page.hot');
    file_put_contents($hot, 'http://localhost:5173');
    Vite::useHotFile($hot);

    try {
        $response = $this->get(route('play'));
    } finally {
        unlink($hot);
    }

    $response->assertOk()
        ->assertSee('http://localhost:5173/resources/js/game/main.ts', false)
        ->assertSee('http://localhost:5173/resources/css/game.css', false)
        ->assertDontSee('labs', false)
        ->assertDontSee('resources/css/app.css', false)
        ->assertDontSee('flux', false);
});

test('the built game is served in place of the dev server when only the build should be used', function () {
    config(['app.use_build' => true]);

    (new AppServiceProvider(app()))->boot();

    expect(Vite::hotFile())->not->toBe(public_path('hot'))
        ->and(Vite::isRunningHot())->toBeFalse();
});
