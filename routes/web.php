<?php

use Illuminate\Support\Facades\Route;

Route::view('/', 'welcome')->name('home');
Route::view('play', 'game')->name('play');

// The labs show what the game builds. They need a login, but not a verified email address.
Route::middleware('auth')->prefix('lab')->name('lab.')->group(function () {
    Route::view('/', 'lab.index')->name('index');
    Route::view('people', 'lab.people')->name('people');
    Route::view('places', 'lab.places')->name('places');
    Route::view('crowd', 'lab.crowd')->name('crowd');
});

Route::middleware(['auth', 'verified'])->group(function () {
    Route::view('dashboard', 'dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
