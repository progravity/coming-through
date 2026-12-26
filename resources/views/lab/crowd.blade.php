{{-- The Crowd lab. resources/js/game/labs/crowd.ts finds everything here by id. --}}
<x-layouts::lab :title="__('Crowd lab')" entry="resources/js/game/labs/crowd.ts" class="over-park">
<div class="bar views" role="group" aria-label="{{ __('Seen from') }}"><button type="button" data-from="path">{{ __('From the path') }}</button><button type="button" data-from="above">{{ __('From above') }}</button></div>
<div class="bar" role="group" aria-label="{{ __('People') }}">@foreach ([50, 100, 200, 300] as $people)<button type="button" data-people="{{ $people }}">{{ $people }}</button>@endforeach</div>
<div class="bar"><button type="button" id="walk">{{ __('Walk') }}</button><button type="button" id="slow">{{ __('Slow') }}</button><button type="button" id="outlines">{{ __('Outlines') }}</button><button type="button" id="savings">{{ __('Savings') }}</button></div>
<form id="seed-form" class="bar"><label for="seed">{{ __('Seed') }}</label><input id="seed" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button>{{ __('Show') }}</button></form>
<button type="button" id="new-cast" class="go">{{ __('New cast') }}</button>
<a id="play" class="go second" href="{{ route('play') }}">{{ __('Play this crowd') }}</a>
<div class="bar"><button type="button" id="benchmark">{{ __('Benchmark') }}</button></div>
<div class="line"><p id="figures"></p></div>
<x-slot:dialog>
<section id="result" role="dialog" aria-label="{{ __('Benchmark results') }}" hidden><h2 id="verdict"></h2><p>{{ __('Higher frames a second is better. Lower work is better.') }}</p><table><thead><tr><th>{{ __('People') }}</th><th>{{ __('Frames a second') }}</th><th>{{ __('Slowest') }}</th><th>{{ __('Work per frame') }}</th><th>{{ __('Triangles') }}</th></tr></thead><tbody id="results"></tbody></table><p class="note">{{ __('Your screen caps frames a second, so work per frame shows how much room is left. 16.7 ms is the limit for 60 frames a second.') }}</p><div class="end"><button type="button" id="copy">{{ __('Copy results') }}</button><button type="button" id="close">{{ __('Close') }}</button></div></section>
</x-slot:dialog>
</x-layouts::lab>
