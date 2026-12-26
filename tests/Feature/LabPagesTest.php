<?php

use App\Models\User;
use Illuminate\Support\Facades\Vite;

dataset('labs', [
    'the list of labs' => ['lab.index', 'Labs'],
    'the People lab' => ['lab.people', 'People lab'],
    'the Places lab' => ['lab.places', 'Places lab'],
    'the Crowd lab' => ['lab.crowd', 'Crowd lab'],
]);

test('a lab sends signed out visitors to the login', function (string $lab) {
    $this->get(route($lab))->assertRedirect(route('login'));
})->with('labs');

test('test=1 in the address does not get around the login', function (string $lab) {
    $this->get(route($lab, ['test' => 1]))->assertRedirect(route('login'));
})->with('labs');

test('a lab opens for anyone signed in, whether or not their email address is verified', function (string $lab, string $title) {
    $this->withoutVite();
    $user = User::factory()->unverified()->create();

    $response = $this->actingAs($user)->get(route($lab));

    $response->assertOk()->assertSee('<h1>'.$title.'</h1>', false);
})->with('labs');

test('signing in leads on to what a shared link shows', function () {
    $user = User::factory()->create();
    $link = route('lab.places', ['colors' => 4, 'object' => 'bench']);

    $this->get($link)->assertRedirect(route('login'));
    $response = $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password']);

    $response->assertRedirect($link);
});

test('the labs link to each other and to the game, and the app links to the labs', function (string $page) {
    $this->withoutVite();
    $user = User::factory()->create();

    $response = $this->actingAs($user)->get(route($page))->assertOk();

    foreach (['lab.people', 'lab.places', 'lab.crowd'] as $lab) {
        $response->assertSee('href="'.route($lab).'"', false);
    }
    $response->assertSee('href="'.route($page === 'dashboard' ? 'lab.index' : 'play').'"', false);
})->with(['lab.index', 'lab.people', 'lab.places', 'lab.crowd', 'dashboard']);

test('each lab loads its own script and the labs stylesheet, and nothing of the app shell', function (string $lab) {
    // A hot file of its own, so the test reads the tags @vite writes without needing a build.
    $hot = storage_path('framework/testing/lab-pages.hot');
    file_put_contents($hot, 'http://localhost:5173');
    Vite::useHotFile($hot);

    try {
        $response = $this->actingAs(User::factory()->create())->get(route('lab.'.$lab));
    } finally {
        unlink($hot);
    }

    $response->assertOk()
        ->assertSee('http://localhost:5173/resources/js/game/labs/'.$lab.'.ts', false)
        ->assertSee('http://localhost:5173/resources/css/labs.css', false)
        ->assertDontSee('resources/js/game/main.ts', false)
        ->assertDontSee('resources/css/app.css', false)
        ->assertDontSee('flux', false);
})->with(['people', 'places', 'crowd']);
