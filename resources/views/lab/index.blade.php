{{-- The list of labs. --}}
<x-layouts::game :title="__('Labs')" css="resources/css/labs.css" font="figtree" class="lab-index">
<main>
<h1>{{ __('Labs') }}</h1>
<p>{{ __('A closer look at what the game builds. Nothing you do here changes the game.') }}</p>
<ul>
<li><a href="{{ route('lab.people') }}"><b>{{ __('People') }}</b> {{ __('Every body type side by side, and a wardrobe for dressing one person.') }}</a></li>
<li><a href="{{ route('lab.places') }}"><b>{{ __('Places') }}</b> {{ __('Every bench, cart, shop, ride and tree, with someone beside it for scale.') }}</a></li>
<li><a href="{{ route('lab.crowd') }}"><b>{{ __('Crowd') }}</b> {{ __('A whole crowd from any side, and how much work it is to draw.') }}</a></li>
</ul>
<nav aria-label="{{ __('Elsewhere') }}"><a href="{{ route('play') }}">{{ __('Play the game') }}</a> <a href="{{ route('dashboard') }}">{{ __('Dashboard') }}</a></nav>
</main>
</x-layouts::game>
