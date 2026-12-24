{{-- The shell the game is mounted on: one standalone page, with its markup in the slot. Like Dimidium's game pages: no Livewire, Flux or Tailwind. `css` is the page's stylesheet and `entry` its script. `font` is the alias of a font from vite.config.js, and other attributes go on <body>. --}}
@props(['entry', 'css', 'title' => null, 'font' => null])

<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{ $title ? $title.' - ' : '' }}{{ config('app.name', 'Coming Through!') }}</title>
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
@if ($font)
@fonts($font)
@endif
{{-- Module scripts are deferred, so the entry runs after the slot is parsed. --}}
@vite([$css, $entry])
</head>
<body {{ $attributes }}>
{{ $slot }}
</body>
</html>
