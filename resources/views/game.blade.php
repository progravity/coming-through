{{-- The Crowd Cast demo as the game, on the shell in layouts/game.blade.php. The markup is the body of docs/reference/crowd-cast/src/page.html, unchanged, since the script finds all of it by id. `data-game` opens it in the crowd with only the player's own display; /play?demo leaves it out and shows the whole demo. `data-view` is the view it opens in, which the script keeps up to date. --}}
@php($demo = request()->has('demo'))
<x-layouts::game
    :title="$demo ? 'Crowd Cast' : null"
    entry="resources/js/crowd-cast/main.js"
    css="resources/css/crowd-cast.css"
    font="figtree"
    viewport="width=device-width, initial-scale=1"
    :data-game="! $demo"
    :data-view="$demo ? 'types' : 'crowd'"
>
<div id="stage"></div><div id="tags" aria-hidden="true"></div>
<header><h1>Crowd cast</h1>
<nav aria-label="View"><button data-view="types" aria-pressed="true">Body types</button><button data-view="wardrobe" aria-pressed="false">Wardrobe</button><button data-view="places" aria-pressed="false">Places</button><button data-view="crowd" aria-pressed="false">Crowd</button></nav></header>
<section id="result" role="dialog" aria-label="Benchmark results" hidden><h2 id="verdict"></h2><p>Higher frames a second is better. Lower work is better.</p><table><thead><tr><th>People</th><th>Frames a second</th><th>Slowest</th><th>Work per frame</th><th>Triangles</th></tr></thead><tbody id="bt"></tbody></table><p class="note">Your screen caps frames a second, so work per frame shows how much room is left. 16.7 ms is the limit for 60 frames a second.</p><div class="end"><button id="copy">Copy results</button><button id="shut">Close</button></div></section>
<div id="hud" hidden></div><div id="hint" hidden><span class="k">Arrow keys or WASD to walk, Shift to hurry, drag to look</span><span class="t">Drag anywhere to walk, push further to hurry</span></div><div id="stick" hidden><i></i></div>
<div id="busy" role="status">Building the first person</div>
<aside id="wardrobe" aria-label="Wardrobe" hidden><div id="acts"><button id="person" class="go">New person</button><button id="outfit" class="go">New outfit</button></div><div id="rows"></div></aside>
<aside id="places" aria-label="Places" hidden><div class="acts"><button id="tint" class="go">New colors</button></div><div id="plist"></div></aside>
<footer><div class="bar"><button id="walk">Walk</button><button id="slow">Slow</button><button id="turn">Turn</button><button id="ink">Outlines</button></div><div class="bar only" id="crowdbar"><button data-n="50">50</button><button data-n="100">100</button><button data-n="200">200</button><button data-n="300">300</button><button id="opt">Savings</button><button id="bench">Benchmark</button></div><button id="play" class="only">Walk through it</button><button id="again">New cast</button><p id="stats"></p></footer>
</x-layouts::game>
