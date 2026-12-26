{{-- The game, on the shell in layouts/game.blade.php. resources/js/game/main.ts finds everything here by id. --}}
<x-layouts::game entry="resources/js/game/main.ts" css="resources/css/game.css" font="figtree">
<div id="stage"></div>
<div id="hud" hidden></div><div id="hint" hidden><span class="k">Arrow keys or WASD to walk, Shift to hurry, drag to look</span><span class="t">Drag anywhere to walk, push further to hurry</span></div><div id="stick" hidden><i></i></div>
<div id="busy" role="status">Building the first person</div>
</x-layouts::game>
