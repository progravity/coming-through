{{-- A lab: the view fills the page, with a header, the lab's controls in the slot and a panel beside them if it has one. #room is what they leave free, and resources/js/game/labs/lab.ts fits what's shown into it. --}}
@props(['title', 'entry', 'panel' => null, 'dialog' => null])

<x-layouts::game :title="$title" :entry="$entry" css="resources/css/labs.css" font="figtree" {{ $attributes->class('lab') }}>
<div id="layout">
<header>
<h1>{{ $title }}</h1>
<nav aria-label="{{ __('Labs') }}">
<a href="{{ route('lab.index') }}">{{ __('All labs') }}</a>
<a href="{{ route('lab.people') }}" @if (request()->routeIs('lab.people')) aria-current="page" @endif>{{ __('People') }}</a>
<a href="{{ route('lab.places') }}" @if (request()->routeIs('lab.places')) aria-current="page" @endif>{{ __('Places') }}</a>
<a href="{{ route('lab.crowd') }}" @if (request()->routeIs('lab.crowd')) aria-current="page" @endif>{{ __('Crowd') }}</a>
<a href="{{ route('play') }}">{{ __('Play') }}</a>
</nav>
</header>
<div id="room"><div id="busy"><span id="busy-message" role="status">{{ __('Loading') }}</span><span id="busy-bar" role="progressbar" aria-label="{{ __('Loading') }}" aria-valuemin="0" aria-valuemax="100" hidden><i id="busy-fill"></i></span></div></div>
<footer>{{ $slot }}</footer>
{{ $panel }}
</div>
<div id="stage" tabindex="0" role="application" aria-label="{{ __('The view. Arrow keys turn it, plus and minus move closer and farther.') }}"></div>
<div id="tags" aria-hidden="true"></div>
{{ $dialog }}
</x-layouts::game>
