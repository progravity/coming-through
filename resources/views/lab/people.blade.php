{{-- The People lab. resources/js/game/labs/people.ts finds everything here by id. --}}
<x-layouts::lab :title="__('People lab')" entry="resources/js/game/labs/people.ts">
<div class="bar views" role="group" aria-label="{{ __('View') }}"><button type="button" data-show="types">{{ __('Body types') }}</button><button type="button" data-show="wardrobe">{{ __('Wardrobe') }}</button></div>
<div class="bar"><button type="button" id="walk">{{ __('Walk') }}</button><button type="button" id="slow">{{ __('Slow') }}</button><button type="button" id="turn">{{ __('Turn') }}</button><button type="button" id="outlines">{{ __('Outlines') }}</button></div>
<button type="button" id="new-cast" class="go">{{ __('New cast') }}</button>
<div class="line"><p id="figures"></p></div>
<x-slot:panel>
<aside id="wardrobe" class="panel" aria-label="{{ __('Wardrobe') }}" hidden><div class="acts"><button type="button" id="new-person" class="go">{{ __('New person') }}</button><button type="button" id="new-outfit" class="go second">{{ __('New outfit') }}</button></div><div id="rows" class="rows"></div></aside>
</x-slot:panel>
</x-layouts::lab>
