{{-- The People lab. resources/js/game/labs/people.ts finds everything here by id. --}}
<x-layouts::lab :title="__('People lab')" entry="resources/js/game/labs/people.ts">
<div class="bar views" role="group" aria-label="{{ __('View') }}"><button type="button" data-show="types">{{ __('Body types') }}</button><button type="button" data-show="wardrobe">{{ __('Wardrobe') }}</button><button type="button" data-show="running">{{ __('Running') }}</button></div>
<div class="bar moves"><button type="button" id="walk">{{ __('Walk') }}</button><button type="button" id="slow">{{ __('Slow') }}</button><button type="button" id="turn">{{ __('Turn') }}</button><button type="button" id="outlines">{{ __('Outlines') }}</button></div>
<button type="button" id="new-cast" class="go">{{ __('New cast') }}</button>
<div class="line"><p id="figures"></p></div>
<x-slot:panel>
<aside id="wardrobe" class="panel" aria-label="{{ __('Wardrobe') }}" hidden><div class="acts"><button type="button" id="new-person" class="go">{{ __('New person') }}</button><button type="button" id="new-outfit" class="go second">{{ __('New outfit') }}</button></div><div id="rows" class="rows"></div></aside>
<aside id="running" class="panel" aria-label="{{ __('Running') }}" hidden><div class="acts"><button type="button" id="build-up" class="go">{{ __('Build up speed') }}</button></div><div class="rows"><label class="speed"><b>{{ __('Speed') }}</b><output id="speed-now" for="speed"></output><input type="range" id="speed" min="0" max="5.5" step="0.1"></label><div class="frames"><button type="button" id="pause">{{ __('Pause') }}</button><button type="button" id="next-frame">{{ __('Next frame') }}</button></div><div id="running-rows"></div></div></aside>
</x-slot:panel>
</x-layouts::lab>
