<?php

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

test('the game opens in the crowd, and only the demo address opens the whole demo', function (string $query, string $view, bool $isGame) {
    $this->withoutVite();

    $content = $this->get(route('play').$query)->assertOk()->getContent();
    preg_match('/<body[^>]*>/', $content, $body);

    expect($body[0])->toContain('data-view="'.$view.'"')
        ->and(str_contains($body[0], 'data-game'))->toBe($isGame);
})->with([
    'the game' => ['', 'crowd', true],
    'the game under test' => ['?test=1', 'crowd', true],
    'the demo' => ['?demo', 'types', false],
    'the demo under test' => ['?demo&test=1', 'types', false],
]);

test('the game page loads the demo script and stylesheet, and nothing of the old game or the app shell', function () {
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
        ->assertSee('http://localhost:5173/resources/js/crowd-cast/main.js', false)
        ->assertSee('http://localhost:5173/resources/css/crowd-cast.css', false)
        ->assertDontSee('resources/js/game/', false)
        ->assertDontSee('resources/css/game.css', false)
        ->assertDontSee('resources/css/app.css', false)
        ->assertDontSee('flux', false);
});
