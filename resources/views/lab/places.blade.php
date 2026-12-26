{{-- The Places lab. resources/js/game/labs/places.ts finds everything here by id, and lists the objects. --}}
<x-layouts::lab :title="__('Places lab')" entry="resources/js/game/labs/places.ts">
<div class="bar"><button type="button" id="turn">{{ __('Turn') }}</button></div>
<x-slot:panel>
<aside class="panel" aria-label="{{ __('Places') }}"><div class="acts"><button type="button" id="new-colors" class="go">{{ __('New colors') }}</button></div><div id="objects" class="rows"></div></aside>
</x-slot:panel>
</x-layouts::lab>
