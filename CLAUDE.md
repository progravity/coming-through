# Coming Through!

A small three.js crowd game: walk through a busy theme park without bumping into anyone. It is a
Laravel 13 app. Laravel serves the page and will later own accounts; the game is JavaScript and
three.js, built by Laravel's Vite integration and mounted on a Blade page at `/play`.

## Where things stand

The game grew out of a demo called Crowd Cast, and turning the demo into the game is finished. The game is TypeScript in folders
under `resources/js/game/`: `people/`, `places/`, `crowd/`, `player/` and `stage/`. `labs/` holds the labs, at `/lab`. `main.ts` only
puts the game together and starts it.

- **`docs/specs/` decides** how the game looks, feels and behaves: `art-style.md`, `people.md`, `places.md`, `crowd.md` and
  `graphics-options.md`. `gameplay.md` decides how it plays, and `world.md` is on hold. Where a spec says the demo wins, that has ended.
- **The demo is only a reference**, in `docs/reference/crowd-cast/`: `index.html` is the finished demo in one file, `src/` its source,
  and `README.md` says what each source file does. The game no longer has to match it. Nothing there ships. Don't edit it.
- An earlier game is kept in history at the tag `before-crowd-cast`.

## The game's addresses

- `/play` is the game: it opens straight into walking through the crowd and shows only what the player
  needs. Esc, or the button in the top left corner, opens and closes the Graphics Options menu, which
  pauses the game.
- `/play?seed=<number or word>` repeats a run, and every other visit gets a new seed. `&people=<1 to 300>` sets how many
  people there are. Without it a run with a seed has 100 on every device; a visit without one has 60 on a small screen.
  The options menu shows the seed, with a button that copies a link to the run. `run.ts` decides all this.
- `/play?tune=1` adds a panel of sliders that adjust numbers while playing: speed, handling, the shout, momentum kept, close calls,
  and the camera. It shows the speed now and the name of its stage. "Copy values" copies them as text. Nothing is saved: reloading
  puts them back. Only that address downloads it.
- `?test=1`, on `/play` and the labs, stops the animation loop and exposes `window.D`, for
  scripted checks: wait for `window.done`, then call `D.step(1 / 60)` and `D.draw()`. `D.step(seconds)` lets that much
  time go by on screen, camera included. `D.promenade.step()` does one step of the run without drawing, and
  `D.promenade.beforeStep` is called before each step, for scripted input. The hooks are in `test-hooks.ts`, which is only
  downloaded with `?test=1`. The reference `index.html` takes `?test=1` too.
- **`?test=1` and the labs ignore saved graphics options** and never save any, so comparisons always start
  on Automatic. With `?test=1` a script can set them, for example `D.options.usePreset('low')` or
  `D.options.set('shadows', 'off')`.

## The labs

Pages for looking closely at what the game builds, through the game's own modules, never copies. They need a login, but
not a verified email address. What's shown is in the address, so it can be reloaded or shared, and back and
forward work. Anything wrong in an address becomes something sensible, and `labs/*-address.ts` says what. Walk, Slow, Turn,
Outlines and Savings, and the running view's pause and slow motion, aren't in the address.

- `/lab` lists them. The app's sidebar links to them all.
- `/lab/people?cast=2` shows one of each body type. `/lab/people?view=wardrobe` is the Wardrobe, starting with the player.
  `&person=<number>` is someone else, `&outfit=f77` another outfit (from the `f` or `m` clothes), and each choice made by hand
  has its own name, such as `&hat=cap`.
- `/lab/people?view=running&speed=4.2&from=back&type=petite` shows someone walking or running on the spot, with marks on the ground
  going by underneath: 0 to 6.5 m/s, from the `side`, `back`, `front` or `game` camera, and the player without a `type`.
  "Build up speed" goes from standing to full speed along the game's own curve, and back. The player runs in the game through the same code, but turns, stops,
  bumps and walls only happen there: look at those in the game, with `?test=1`.
- `/lab/places?object=cart-popcorn&colors=4` shows one object, with a person beside it.
- `/lab/crowd?seed=pier&people=200&from=above` shows the crowd of `/play?seed=pier&people=200`, without the player. It has the benchmark.

## Comparing versions

- **Two versions of the game:** if a change shouldn't alter what anyone does, `npm test` proves it with the recorded runs. To
  look at both, open the same `?seed=` in each: the runs are identical, person for person.
- **A change that does alter what people do:** the runs can't be compared one by one, so compare how the crowd behaves. Run
  `node scripts/measure-crowd.mjs`, about a minute. It measures speeds, party sizes, stops, passing, bumps and handling over 48 runs and
  compares them with `scripts/crowd-measurements.json`, taken from the demo's own rules. `<- differs` can be chance: run
  it again with `--first-seed=1001`, for the older code too, before believing it. Don't `--record` unless asked to retune.
- **The game and the reference demo**, if you ever need to: compare looks, measurements and feel, not people. The demo's crowd uses
  `Math.random`, so no seed gives both the same one.

## Running it

- **Play:** Herd serves `https://coming-through.test/play`. `composer run dev` runs
  `php artisan dev`: the Vite+ dev server, `artisan serve`, the queue and Pail. Herd may already be
  running it for this site. Without a dev server the page uses the last `npm run build`.
- **On a phone:** run `composer run phone` and open the address it prints on a phone on the same network. It builds the game and serves
  the built files, without Vite, so it's also the fair way to judge speed. It can run beside a dev server, ignores `public/hot`, and
  leaves nothing behind when stopped with Ctrl+C but the measurements. Run it again to see a change. macOS may ask to allow incoming
  connections for `php` and `node` the first time. Set `VITE_LAN_HOST` when the Mac has more than one address.
- **How it runs on that phone:** the game that `composer run phone` serves measures itself: the device, how long each part of loading
  took, and for every 10 seconds of play the frame rate, the slowest frames, what each frame's time went on, triangles, sharpness and
  options. It's printed in that terminal and added to `storage/phone-measurements.jsonl`, which git ignores. Only that build has the
  code, in `measuring/`: `VITE_MEASURE_TO` puts it in, and `tests/js/measurements.test.ts` checks that no other build has any of it.
  It's built into `public/phone-build-<port>` (`VITE_BUILD_DIRECTORY`), never `public/build`. Never set `VITE_MEASURE_TO` for a deployment.
- **On a phone, with changes showing at once:** `composer run dev:lan`, then `http://<this Mac's LAN IP>:8000/play`. Stop any other dev
  server for the site first, including one Herd started, because two of them fight over `public/hot`. It opens the dev server to
  everyone on the network, so use it only on a network you trust. It refuses to start with a Vite+ older than 1.5.1, which let anyone
  there run code on this Mac (GHSA-p4f5-76q4-ffq7).
- **Database:** MySQL from Herd, database `coming_through_local`, as root with no password.
  `php artisan migrate:refresh --seed` rebuilds it with the auth package's dev cast.
- **Sign in** locally as any of the dev cast (`owner@dev.test` and the rest, password `password`).
  `/` is the starter kit's welcome page, with login and registration.

## Checks

- **`npm test`** type-checks the TypeScript in `resources/js/game/` and its tests, runs the determinism
  check, and runs `tests/js/` with `node --test`. `npm run lint` is the first two on their own. No automated test
  covers `main.ts`, the options menu, the panel at `?tune=1`, `stage/controls.ts`, the labs' pages or how anything looks: check changes to them in a
  browser, the labs at computer and phone sizes. The labs' addresses and the Wardrobe's choices are tested.
- **How the Chrome scripts get in:** the fingerprint scripts open `/play?test=1&seed=1`, which is public, and use the code
  that `test-hooks.ts` gives them. They never sign in, so there's no way around the login to look after. Don't add one. `scripts/chrome.mjs`
  also stops Chrome slowing down pages that aren't in front, which otherwise makes checks in several tabs time out.
- **People must keep coming out exactly the same.** Fingerprints of 80 people, who between them have every
  body type, hairstyle, garment, accessory and pattern, were recorded from the demo's own code: who they
  are, their shape, skeleton, detail levels and painting. If one changes, find out why; don't record new
  ones to make a check pass.
  - `npm test` checks what works without a browser, against `tests/js/people/fingerprints.arm64.json` or
    `fingerprints.x64.json`, because Node's `sin` and others differ in the last bit between processors. `**` differs between
    macOS and Linux too, so shapes at every detail level, and movement, are only checked on a Mac
    (`tests/js/people/recorded-on-a-mac.ts`).
  - `node scripts/people-fingerprints.mjs` checks the real textures and detail levels in headless Chrome,
    in about 10 seconds, with the site running. It builds everyone twice, in background workers and on the page, and both must match. Run it after any change to `people/` or `shared/`. It
    compares with `scripts/people-fingerprints.json`, recorded on James's Mac. Another machine or Chrome
    version may differ for the same code: there, record from the older code first with `--record`.
- **People must keep moving exactly the same** too. 43 routines, in `tests/js/people/routines.ts`, put
  people through every way of walking, body type and gesture, with turns, stops, shoves and time out of
  view, led like the crowd, the player and the People lab. What was recorded from the demo's own code
  is where every bone and both feet are, and how many random numbers had been used. The same rule applies:
  find out why, don't record again. They cover moving a person. What the crowd and the player do is next in this list.
  - The `player` and `runner` routines were recorded from this code, not the demo's, and both run. Theirs change when the player's own
    walk or run is meant to change. Everyone else's don't.
  - `npm test` checks them against `tests/js/people/movement.arm64.json` or `movement.x64.json`.
  - `node scripts/movement-fingerprints.mjs` checks them in headless Chrome, in about 10 seconds, against
    `scripts/movement-fingerprints.json`. Run it, with the site running, after any change to
    `people/movement/` or `shared/`. `--record` works as above.
- **Runs must be repeatable.** The same seed and the same input at every step must give exactly the same run.
  `tests/js/repeatable-*.test.ts` play one run at 30, 60, 120 and 144 frames a second, with uneven and far too long frames, a pause and a
  hidden tab, on every graphics option, at several sizes and without the savings, and compare hashes of everything
  that decides what happens next. `figure.test.ts` checks that what's drawn between steps is smooth.
- **The crowd and the player must keep doing exactly the same** too. Seven runs, in `tests/js/crowd/runs.ts`, have
  60 to 300 people on their own, and a player who walks everywhere, along the edges and into people from every
  side, and who shouts. What was recorded is a hash of everything about everyone every five seconds.
  The same rule applies: find out why, don't record again, unless changing what they do is what was asked for.
  - There is **one recording for everything**, `tests/js/crowd/recordings.json`. Apple, Intel and every browser must match it.
  - `npm test` checks them, a file for each run. `tests/js/crowd/scene.ts` is the whole game in Node, without the page or paint.
  - `node scripts/crowd-fingerprints.mjs` checks them in headless Chrome. Run it, with the site running, after any change to
    `crowd/`, `player/`, `stage/`, `promenade.ts` or `core/`. `--record` writes the recording.
  - `crowd-rules.test.ts` and `player-rules.test.ts` say what the rules are, such as party sizes and bump strengths.
- **How someone runs is measured** in `running.test.ts`, the way a runner on a treadmill is: steps, time in the air, knees, lean, hips
  and arms, for every body type. It also checks that planted feet stay put, nobody lands on the toes, and nothing jumps at any speed or while
  changing between walking and running. `tests/js/people/mover.ts` moves someone for such tests, and `stride.ts` measures them.
  Numbers can't say whether it looks right: look in the running view too, from the side and a frame at a time.
- **How the player's legs answer the handling is measured** in `player-legs.test.ts` (setting off, breaking into a jog, turning and weaving at
  each stage, a thumb held partway, other top speeds), `player-stops.test.ts` (how soon they stand normally) and
  `player-legs-meeting.test.ts` (bumps, being held up, railings, in the whole game). For several
  moments of a stride they check that nothing jumps, legs don't cross, planted feet don't slide or twist, and hips don't sink.
  `tests/js/people/watch.ts` does the measuring, `played.ts` is the player with their body on open ground, and `plans.ts` has them do
  something planned.
- **The shout and getting past people have their rules** in `shout.test.ts` (who hears it, what they do, recharging), `getting-past.test.ts`
  (bumps, tight groups of every shape, following someone slower), `close-call-look.test.ts` and `effects.test.ts`.
  `sprint-*.test.ts` sprint straight ahead over 20 seeds with 100 and 200 people: people may never hold the player below a walk for more than
  0.3 seconds. `tests/js/crowd/gathering.ts` puts people just where a test wants them, and `sprint.ts` does and measures the sprints.
- **How the player answers is measured** in `handling.test.ts`: how soon they start, stop and turn, and that they slide, stop and
  never pass through anything at top speed. `stages.test.ts` has the curve that speed builds along, wherever the sliders are, and the
  thumb's limits. `momentum.test.ts` has the rules of momentum and close calls, `announcer.test.ts` how
  they're announced, and `quick-turns.test.ts` where the feet go in quick turns at a walk. `tests/js/crowd/walk.ts` is the player on
  ground made up for a test.
- **The park must keep coming out exactly the same** too. What was recorded from the demo's own code is every
  object's shape, colors and moving parts, every tile, where everything stands, where people can go, and what
  is drawn from places along the whole stretch, with and without reduced scenery and shadows. The same rule
  applies: find out why, don't record again, unless changing the park is what was asked for.
  - `npm test` checks it against `tests/js/places/fingerprints.arm64.json` or `fingerprints.x64.json`. It
    checks how tiles are drawn, not their pixels.
  - `node scripts/places-fingerprints.mjs` checks it in headless Chrome, with the tiles as really painted at
    both sizes, in about 6 seconds, against `scripts/places-fingerprints.json`. Run it, with the site running,
    after any change to `places/` or `shared/`. `--record` works as above.
- **Nothing in the park may overlap.** `tests/js/places-overlap.test.ts` checks the triangles things are drawn
  with, including across the point where the park repeats and wherever moving parts go. Only railings that
  share a post, and foliage, may touch. Two background pines do, and are listed there. If it finds something
  else, move the object; don't add to the list without asking.
- **`composer test`** is the Laravel side: Pint, PHPStan and Pest, against SQLite in memory. PHPStan's
  memory limit is in the composer script.
- **`npm run build`** runs `npm run lint`, then builds into `public/build/`.
- **CI** (`.github/workflows/tests.yml`) runs on every push and pull request, as two jobs. `ci` runs
  `composer setup` and `composer ci:check` against MySQL 8.4; `game` runs `npm ci` and `npm test`, on Linux and on a Mac, where
  people's recordings can be checked.
  Composer reads its GitHub credentials from the `COMPOSER_AUTH` repository secret.
- **Node is pinned to 26.13.0** in `.nvmrc`, which CI reads too. Herd's shell hook switches to it on
  `cd`. Anything that skips the hook may get an older Node, where `npm test` fails with
  `Cannot find module '.../tests/js'`; run `nvm use` there.

## Layout

The app is the Livewire starter kit, plus:

- `routes/web.php`: `/play` (route `play`), public, and `/lab`, `/lab/people`, `/lab/places` and `/lab/crowd` (routes
  `lab.index` and so on), behind `auth`.
- `resources/views/game.blade.php`: the game's markup, which the script finds by id. `resources/views/lab/` has
  the labs' pages, and `resources/views/layouts/lab.blade.php` what they share.
- `resources/views/layouts/game.blade.php`: the standalone page around the game and the labs.
- `resources/css/game.css`: the game's styles, with the options menu's. `resources/css/labs.css` is the labs'. Both
  start with `resources/css/game/shared.css`: colors, font, the view and the message while something is built.
- `resources/js/game/main.ts`: the start-up code that puts the game together.
- `resources/js/game/engine.ts`: what the game and the labs both start with: the stage, the cast, the park and what people are built
  with. Keep the order they're made in. `dress-crowd.ts` says who is in a crowd and who the player is, and builds the park and the
  people side by side.
- `resources/js/game/start-worker.ts`: starts a background worker that builds people. A dev server has another address than the page,
  which needs a detour.
- `resources/js/game/test-hooks.ts`: `window.D`, for `?test=1`.
- `resources/js/game/measuring/`: measures loading and play, for `composer run phone` only. Only `main.ts` may import from it.
- `resources/js/game/labs/`: the labs. Nothing outside it may import from it, so players never download it;
  `tests/js/boundaries.test.ts` checks.
  - `people.ts`, `places.ts` and `crowd.ts` are the entries, one for each lab. `benchmark.ts` is the Crowd lab's.
  - `lab.ts` is what they share: the loop, messages, buttons and rows of choices. `camera.ts` fits what's shown into `#room`,
    the part of the page that no control covers, and turns it with the arrow keys.
  - `address.ts` keeps what's shown in the address, and `people-address.ts`, `places-address.ts` and `crowd-address.ts` say how
    each is written. `running-view.ts` is the People lab's running view. `someone.ts` is the person in the Wardrobe: every row, its choices, and what goes with what.
- `resources/js/game/run.ts`: which run to show: the seed, the number of people and the link to it.
- `resources/js/game/promenade.ts`: the game. `move(seconds)` does whatever steps are due and then shows everyone part of the way through
  the latest one. `step` is one step of the run, and nothing in it may depend on drawing.
- `resources/js/game/crowd/`: what the crowd does. Nothing in `crowd/` or `player/` may use three.js, the page or the
  graphics options, not even through an import; `tests/js/boundaries.test.ts` checks.
  - `tuning.ts` has all the numbers: speeds, distances, chances and times.
  - `crowd.ts` is the way in: `fill`, then `step`. `person.ts` says what is kept about someone, and `party.ts` about the
    people they walk with. `stops.ts` decides when a party stops and what it does there, `party-walk.ts` moves the party
    and `person-walk.ts` the people in it. `attention.ts` is where they look and what their hands do, and `reactions.ts`
    what they do about a bump.
  - `tasks.ts` is the one thing each person is doing: walking, pausing or stepping aside. Something new for people to do is another task
    there, and `person-walk.ts` moves them by it. `step-aside.ts` is making way for the shout, and `room.ts` how much room there is beside someone.
    Someone who steps aside or is shoved has a `stopsAt`, so that their feet end up under them.
  - `surroundings.ts` keeps the crowd around the player, `neighbors.ts` finds who is near whom, and `solids.ts` keeps
    people out of solid things.
- `resources/js/game/player/`: what the player does.
  - `tuning.ts` has all the numbers: speeds, handling, momentum, bump strengths and the camera's swing. `/play?tune=1` changes them
    during a run, so read them where they're used, never into a constant.
  - `stages.ts` has the five stages, from a normal walk to a sprint, and the smooth curve through them that speed builds along. Stages
    are only names for points on it: nothing may change in steps from one to the next. `thumbLimit` is how fast a thumb pushed partway
    lets them go.
  - `momentum.ts` builds speed along that curve, from wherever on it they are, and has close calls. `announcements.ts` lists what the player announces: bumps,
    close calls and shouts.
  - `effects.ts` is the one way to affect the player for a while: a named effect on speed and turning that wears off, and never adds up. Stumbling is
    the only one so far.
  - `shout.ts` is "Coming through!": who hears it, and recharging. What people do about it is in `crowd/step-aside.ts`.
  - `squeeze.ts` gets the player past people: whoever is in the way gives way, a little at a time, and moves others along. Nobody may hold the
    player up, be passed through, or be pushed into anything solid. `sides.ts` says which side someone gives way to.
  - `player.ts` says what is kept about them, and `player-step.ts` moves them on. `input.ts` is what's asked for,
    `steering.ts` how the path bends, `obstacles.ts` what's in the way, `bumps.ts` bumping into people, `lines.ts` what
    people say, and `view.ts` which way the camera faces, which decides what "forward" means.
- `resources/js/game/stage/`: how it's shown, and the page.
  - `figure.ts` shows someone from `crowd/` or `player/` on an actor, between their last two steps. Things only go one way: from
    the person to the actor, never back.
  - `stage.ts` is the scene, light and camera, `screen.ts` draws it and lowers sharpness when the game is slow,
    `frame-loop.ts` measures how long frames take, and `player-camera.ts` puts the camera behind the player.
  - `cast.ts` is everyone on stage and how often their bodies move, `actor.ts` one of them, and `detail.ts` who is seen
    and at which detail level. `blob-shadows.ts`, `phones.ts` and `bubbles.ts` draw what goes with them, and `shout-ring.ts` the ring that shows the shout recharging. Keep the order
    they're made in, as with `places/materials.ts`.
  - `controls.ts` is keys, mouse and touch: Space shouts, and so does a second finger the moment it goes down, or a quick tap. Only a
    mouse or trackpad drags the camera. `display.ts` is the distance, bumps and hint, and `graphics.ts` applies the
    graphics options.
- `resources/js/game/people/`: building and moving one person. Nothing here touches the page or `Math.random`;
  `engine.ts` passes in what it needs. Each file starts with a comment saying what it does.
  - `workshop.ts` is the way in: `new Workshop(…).make({ recipe, close, simpler })` builds someone's parts in one of several background
    workers, and `assemble` in `person.ts` puts them together on the page. See "Building people in the background" below.
  - `shape.ts` builds the shape and `paint-person.ts` paints the texture. `pictures.ts` has the graphics chip show which triangles can
    be seen, and `simplify.ts` makes the simpler versions for the crowd from that. `person-geometry.ts` and `detail-levels.ts` turn
    them into what three.js draws, and `rig.ts` hangs that on bones.
  - `person-parts.ts` is what the page and the workers share, and `person-worker.ts` is what a worker runs.
  - Choosing: `recipe.ts` (rolling who someone is and what they wear), `body-types.ts`, `wardrobe.ts`.
  - Shape: `cage.ts` and `person-mesh.ts` (coarse cages, smoothed into one mesh), `skeleton.ts`,
    `body.ts`, `body-cage.ts`, `hand.ts`, `bare-skin.ts`, `head.ts`, `hair.ts`, `beard.ts`, `upper.ts`,
    `lower.ts`, `shoes.ts`, `hats.ts`, `glasses.ts`, `bags.ts` (with `cloth-surface.ts`, for laying straps), and `parts.ts` for shapes they share.
  - Painting: `atlas.ts` (where everything is on the texture), `garment-areas.ts`, `paint-cloth.ts`,
    `paint-face.ts`, `paint-hair.ts`, `paint-upper.ts`, `paint-lower.ts`, `material.ts`.
- `resources/js/game/people/movement/`: moving one person. Each body has random numbers of its own, for blinks,
  glances and stray steps, passed in by whoever moves it. The order they're drawn in is part of the recordings. This runs for
  everyone in view on every frame, so change what's there rather than making new objects.
  - `walker.ts` is someone who walks: `makeWalker(body, ink, random)`, and the fields the crowd and player
    tell them what to do through. `motion.ts` is what their body remembers between frames.
  - `pose.ts` is the way in: `posePerson(walker, dt, time, random)` moves someone on by one moment, through
    `travel.ts` (speed, sidesteps, shoves), `turning.ts`, `rhythm.ts` (step length and rate), `stepping.ts`
    (where feet land), `weight.ts` (balance and hips), `leg-pose.ts`, `trunk.ts`, `arms.ts` and
    `head-pose.ts`. `run-up.ts` makes up for time out of view.
  - `running.ts` is the run, a motion of its own: every number, by speed, and how a leg swings through. Someone with `runs` breaks into it at
    2.2 m/s and walks again below 1.9, or sets off at a run when `vTo`, the speed they mean to get to, is more than that. The player sets
    off at a walk, and jogs about 0.7 seconds later. Whirling round takes a few running steps even at a walk. The files above
    mix it with the walk by `motion.now.running`, from 0 to 1. Without `runs` nothing of it may be used, because the crowd's walk has to
    stay exactly as it is.
  - `running-feet.ts` is where a runner's feet go. In the air they go with the body, so they land where it's going. On the ground they stay
    put, and let go early rather than twist or drag. `swerving.ts` leans a runner into turns, back to brake and forward to drive off.
    Coming to rest (`vTo` is 0), `rhythm.ts` brings the feet together quickly. The body goes where the handling says, and the legs go by the speed really made: neither ever changes the handling.
  - `gestures.ts` says where hands go for each gesture, `body-guide.ts` finds that on one person's body and
    clothes, and `gesturing.ts` puts it on the arms. `activities.ts` is what people do when they stop, and
    their habits.
  - `walks.ts` is the twelve ways of walking and rolling someone's own. `legs.ts`, `tilt.ts`, `spring.ts`,
    `angles.ts` and `wobble.ts` are small parts the others share.
- `resources/js/game/places/`: the park. Nothing here touches the page or `Math.random`; `engine.ts` passes in
  what it needs.
  - `park/park.ts` is the way in: `new Park(studio, tileSize)`, then `build`, `move` on every frame,
    `walkable` for where people can go, `prepare` for its materials, and `setScenery`, `setShadows` and
    `setTiles` for the graphics options.
  - `park/layout.ts` says what stands where, as data. `park/set-out.ts` puts it there, with `edge.ts` (finding
    room along the edge of the path), `site.ts` (gathering objects into sections), `walkable.ts`,
    `stretch.ts` (how the park repeats) and `backdrop.ts` (ground, hills and sky).
  - `catalog.ts` lists every object. They have a file each in `fixtures/`, `carts/`, `buildings/`, `rides/`
    and `plants/`. Buildings share `parts.ts`, and carts share `cart.ts`. `park-object.ts` says what an
    object is.
  - `shape-kit.ts` is what objects are built with: boxes, spun shapes, tubes and so on. `new ShapeKit(true)`
    builds the simpler version seen from far away. `mesh-builder.ts`, `outlines.ts`, `awning.ts`,
    `drink-cup.ts` and `palette.ts` are the parts under and beside it.
  - `tiles/` paints the surfaces: `tiles.ts` lists them, and `tile-texture.ts` paints them all.
  - `materials.ts`, `material.ts`, `ground-shadow.ts`, `levels.ts`, `moving-copies.ts` and `showcase.ts` are
    how it's drawn; the Places lab uses `showcase.ts`, and `spinner.ts` is a cart's spinning part. Keep the order in `materials.ts`: three.js draws in that order.
- `resources/js/game/shared/`: what the other folders share: `math.ts`, `vectors.ts`, `colors.ts`,
  `canvas.ts`, `element.ts` (making and finding elements on the page), `busy.ts` (the message and bar while something is built), `cel-ramp.ts`, `see-through.ts` (thinning out whatever is in front of the player, and
  people at the ends of the crowd), `announcer.ts` (telling whoever listens that something happened), and
  `seeded-random.ts`, the seeded random function that people and the park are rolled with. Changing that
  to `core/rng.ts` would change everyone.
- `resources/js/game/tune/`: the panel at `/play?tune=1`. `values.ts` lists what it can adjust, without the page, and `panel.ts` is
  the panel, with its styles in `resources/css/game/tune.css`. Only `main.ts` may load it, and only with `import()`.
- `resources/js/game/options.ts`: the graphics options, without the page: choices, presets, checking
  saved values and saving them in the browser. `docs/specs/graphics-options.md` is its spec.
- `resources/js/game/options-menu.ts`: the menu, its button and the frame rate display.
- `resources/js/game/core/`: what makes runs repeatable. `rng.ts` is seeded random numbers, `dmath.ts` math that
  gives the same bits everywhere, `time.ts` the fixed steps and the clock that hands them out, and `hash.ts` hashes for checks.
- `scripts/phone.mjs` is `composer run phone`, `scripts/measurements.ts` receives what phones measure, and `scripts/lan.ts` finds this Mac's address and refuses an unsafe Vite+. `app.use_build`
  (`VITE_USE_BUILD`) makes Laravel ignore a dev server; `AppServiceProvider` does it.
- `scripts/check-determinism.mjs`: the determinism check. `scripts/measure-crowd.mjs` measures how the crowd behaves. `scripts/record-places.mjs` records the
  park for `npm test`. `scripts/chrome.mjs` runs headless Chrome for the
  three fingerprint scripts.
- `tests/js/` tests `core/`, `options.ts`, the labs' addresses and Wardrobe, building and moving people (`tests/js/people/` has the
  recordings, the cast and the routines), and the park (`tests/js/places/` has its recordings and the overlap
  check); `tests/Feature/PlayPageTest.php` tests the play page and `LabPagesTest.php` the labs.
- `vite.config.js`: the entries, the fonts, and the switch for phone testing. The game's font, Figtree,
  is listed there and loaded by the page with `@fonts`.

## Building people in the background

Loading should take at most 10 seconds on a phone and 3 on a computer. Most of it is building people, so that's shared out:

- **Nothing a worker runs may use the page or import three.js's drawing code.** Only `Color` comes from three.js there. `shape.ts`,
  `simplify.ts` and everything under them work on plain arrays, which are moved between threads, never copied.
- **The order people are put together in is fixed**, whoever is finished first: the park's materials, then each person in turn, then
  the player. three.js draws in the order materials were made.
- **Workers only paint if it comes out the same.** Chrome paints clips with hard edges in a worker, which shows around the eyes, so
  there the page paints. Safari paints the same in both. `person-worker.ts` finds out by painting one edge.
- **There's always a way without workers.** If they can't be started, or one breaks or goes silent, the page builds whoever is left.
  `tests/js/workshop.test.ts` checks all of that.
- `workersFor` decides how many there are: one core is left for the page, and at most 4 on a phone, 6 on a computer, or 2 with little memory.
- Keep the built-in `Math.hypot` where it's used: browsers round it differently, so replacing it changes people on some of them.

## Adding an object to the park

1. Write its file in the right folder of `places/`, like the ones beside it. It faces +z, stands on y = 0 and
   is measured in meters. Draw anything that varies from the `random` it's given.
2. List it in `places/catalog.ts`. The Places lab (`/lab/places`) then shows it, and "New colors" rolls it again.
3. To put it in the park, add it to `places/park/layout.ts`. Something along the edge of the path also says how
   much room it needs and what's solid, as an `EdgeFixture`. Adding to `PLANTING`, or before other things
   in a list, can move whatever is placed after it.
4. Run `npm test`. The overlap test must pass. The recordings will differ because the park has changed: check
   that only what you meant to change did, then record again with `node scripts/record-places.mjs`, once
   for Apple and once for Intel, and `node scripts/places-fingerprints.mjs --record`.

## Hard constraints

- **Laravel 13 on PHP 8.5, Node 26.13.0.** Build on the starter kit rather than editing it into
  something else.
- **`jamesgifford/auth` comes from its GitHub repository** as a Composer VCS repository. Its token
  lives in Composer's global `auth.json` locally and `COMPOSER_AUTH` in CI, never in the repo.
  `jamesgifford/hold` is deliberately not installed.
- **Dev users never leave local.** The dev cast and test@example.com share a known password, so
  nothing may seed them outside `APP_ENV=local`, or under CI. The `environments` list in
  `config/jamesgifford/auth-dev.php` is the one place that decides it, and
  `tests/Feature/DevUsersTest.php` checks it.
- **The game's page and the labs are standalone:** no Livewire, Flux, Tailwind or UI framework.
- **Everything is generated in code:** no model files and no image files.
- **American spelling** in code, comments, UI text and docs.

## Graphics options never change the run

Every choice must give the same seed the same run. Nothing in `crowd/`, `player/` or `people/movement/` may know about the
options, and nothing in `places/` that the options change may alter `walkable`. In `stage/detail.ts`, `lod` and `seen` decide how
often a body moves; the options only change `drawn`, the level someone is drawn at.

## Determinism rules

The same seed, number of people and input at each step give the same crowd doing the same things, whatever the device, frame rate,
screen or graphics options (`docs/specs/crowd.md`, "Repeatable runs"). The camera's direction counts as input, because it
decides what "forward" means. Only blinks, glances, stray steps and the exact words in a bubble may vary. To keep it so:

- **No `Math.random`** under `resources/js/game/`. Use a named stream from `makeStreams` in
  `core/rng.ts`: `spawn` for where and when people appear, `recipe` for who they are, `behavior` for
  what they do, and `cosmetic` for visual details that nothing else may depend on. `npm run lint`
  enforces this; only `core/rng.ts` is exempt. People's looks and the park use `shared/seeded-random.ts`, also from a seed.
- **Give each person and party a fork** of a stream, named after them (`stream.fork('agent:12')`, `'party:3'`). A fork depends
  only on the seed and its name, so one person's rolls never shift another's.
- **Simulation runs in fixed steps** of `SIM_DT` (`core/time.ts`) and never reads the clock. A slow device does up to
  five steps a frame and then runs slower; no step is ever skipped or stretched.
- **Listeners can't change the run.** `promenade.announcer` tells them about bumps, close calls and shouts once a step is over, with plain
  values only. `player/` and `crowd/` never know who listens.
- **Rules never read what's drawn**: no actor, bone, camera position, detail level or window size.
- **Simulation math uses `core/dmath.ts`** for `sin`, `cos`, `atan2`, `asin`, `exp` and `hypot`. The built-in
  versions, and others such as `pow` and `**`, can differ in the last bit between devices. `npm run lint` refuses them in
  `crowd/` and `player/`. Anything they take from a person, such as pace or size, must be plain arithmetic too.

## Workflow facts

The facts about this repo that the `issue-*` and `epic-run` skills read. A workflow fact set in Projectile
(`get_project`) wins over the one here, and the checks, skills and protected paths are only there.

- **Prefix**: work is tracked in Projectile, project Coming Through!, prefix CT.
- **Documents**: the specs are in `docs/specs/`; the design language is `docs/specs/art-style.md`; the
  decisions doc is the Projectile document "Coming Through! decisions"; the code conventions are this file.
  Glossary: none. Domain index: none. Rules files: none.
- **Visual checks**: open `https://coming-through.test/play` with `?test=1` and step it with `window.D`, at
  computer and phone sizes. Leave the final pictures in `storage/app/run-frames/`.

===

<laravel-boost-guidelines>
=== foundation rules ===

# Laravel Boost Guidelines

## Foundational Context

This application is a Laravel application running on PHP 8.5. Always use the APIs that match the installed major version of each package — do not assume a version.

Before relying on a package's API, confirm its installed version:
- PHP packages: run `composer show --direct` to list direct dependencies with versions, or `composer show <vendor/package>` for a single package.
- JS packages: check `package.json` for the installed versions.

## Skills Activation

This project has domain-specific skills available in `**/skills/**`. You MUST activate the relevant skill whenever you work in that domain—don't wait until you're stuck.

## Conventions

- You must follow all existing code conventions used in this application. When creating or editing a file, check sibling files for the correct structure, approach, and naming.
- Use descriptive names for variables and methods. For example, `isRegisteredForDiscounts`, not `discount()`.
- Check for existing components to reuse before writing a new one.

## Verification Scripts

- Do not create verification scripts or tinker when tests cover that functionality and prove they work. Unit and feature tests are more important.

## Application Structure & Architecture

- Stick to existing directory structure; don't create new base folders without approval.
- Do not change the application's dependencies without approval.

## Frontend Bundling

- If a frontend change doesn't show in the UI or you get a "Unable to locate file in Vite manifest" error, run `npm run build` or ask the user to run `npm run dev` or `composer run dev`.

## Documentation Files

- You must only create documentation files if explicitly requested by the user.

=== boost rules ===

# Laravel Boost

## Tools

- Laravel Boost is an MCP server with tools designed specifically for this application. Prefer Boost tools over manual alternatives like shell commands or file reads.
- Use `database-query` to run read-only queries against the database instead of writing raw SQL in tinker.
- Use `database-schema` to inspect table structure before writing migrations or models.
- Use `get-absolute-url` to resolve the correct scheme, domain, and port for project URLs. Always use this before sharing a URL with the user.
- Use `browser-logs` to read browser logs, errors, and exceptions. Only recent logs are useful, ignore old entries.

## Searching Documentation (IMPORTANT)

- Use `search-docs` before changes that depend on Laravel ecosystem APIs, behavior, configuration, or version-specific syntax. Skip it for copy-only edits and other changes where package documentation is irrelevant. Reuse sufficient results already in context instead of searching again.
- Pass a `packages` array to scope results when you know which packages are relevant.
- Use multiple broad, topic-based queries: `['rate limiting', 'routing rate limiting', 'routing']`. Expect the most relevant results first.
- Do not add package names to queries because package info is already shared. Use `test resource table`, not `filament 4 test resource table`.

### Search Syntax

1. Use words for auto-stemmed AND logic: `rate limit` matches both "rate" AND "limit".
2. Use `"quoted phrases"` for exact position matching: `"infinite scroll"` requires adjacent words in order.
3. Combine words and phrases for mixed queries: `middleware "rate limit"`.
4. Use multiple queries for OR logic: `queries=["authentication", "middleware"]`.

## Project Rules

- This project contains committed, area-grouped rules in `.ai/rules` when that directory exists, including path-scoped framework guidelines under `.ai/rules/boost`. Before you enter plan mode or create/edit any file, you MUST first: open @.ai/rules/index.md (it maps file globs to rule files), read every rule file whose globs cover the path(s) in scope, and run `grep -rin 'keyword' .ai/rules` to catch what a path match alone misses. Do not write code until you have read and are following every matching rule. If `.ai/rules` does not exist, continue without it.

## Artisan

- Run Artisan commands directly via the command line (e.g., `php artisan route:list`). Use `php artisan list` to discover available commands and `php artisan [command] --help` to check parameters.
- Inspect routes with `php artisan route:list`. Filter with: `--method=GET`, `--name=users`, `--path=api`, `--except-vendor`, `--only-vendor`.
- Read configuration values using dot notation: `php artisan config:show app.name`, `php artisan config:show database.default`. Or read config files directly from the `config/` directory.

## Tinker

- Execute PHP in app context for debugging and testing code. Do not create models without user approval, prefer tests with factories instead. Prefer existing Artisan commands over custom tinker code.
- Always use single quotes to prevent shell expansion: `php artisan tinker --execute 'Your::code();'`
  - Double quotes for PHP strings inside: `php artisan tinker --execute 'User::where("active", true)->count();'`

=== php rules ===

# PHP

- Always use curly braces for control structures, even for single-line bodies.
- Use PHP 8 constructor property promotion: `public function __construct(public GitHub $github) { }`. Do not leave empty zero-parameter `__construct()` methods unless the constructor is private.
- Use explicit return type declarations and type hints for all method parameters: `function isAccessible(User $user, ?string $path = null): bool`
- Use TitleCase for Enum keys: `FavoritePerson`, `BestLake`, `Monthly`.
- Prefer PHPDoc blocks over inline comments. Only add inline comments for exceptionally complex logic.
- Use array shape type definitions in PHPDoc blocks.

=== deployments rules ===

# Deployment

- Laravel can be deployed using [Laravel Cloud](https://cloud.laravel.com/), which is the fastest way to deploy and scale production Laravel applications.
- Activate the `deploying-to-cloud` skill whenever deploying to Laravel Cloud, configuring Cloud environments or resources, using the Cloud CLI, or troubleshooting Cloud deployments.

=== herd rules ===

# Laravel Herd

- The application is served by Laravel Herd at `https?://[kebab-case-project-dir].test`. Use the `get-absolute-url` tool to generate valid URLs. Never run commands to serve the site. It is always available.
- Use the `herd` CLI to manage services, PHP versions, and sites (e.g. `herd sites`, `herd services:start <service>`, `herd php:list`). Run `herd list` to discover all available commands.

=== tests rules ===

# Test Enforcement

- Add or update tests for behavior and logic changes when a test provides meaningful regression coverage.
- Pure copy, styling, and layout-only changes do not require new or updated tests.
- When test coverage applies, run the affected tests and ensure they pass.
- Test the changed behavior and its important failure modes, but do not add tests beyond them.
- Read the `testing-best-practices` skill before writing tests.

=== laravel/core rules ===

# Do Things the Laravel Way

- Use `php artisan make:` commands to create new files (i.e. migrations, controllers, models, etc.). You can list available Artisan commands using `php artisan list` and check their parameters with `php artisan [command] --help`.
- If you're creating a generic PHP class, use `php artisan make:class`.
- Pass `--no-interaction` to all Artisan commands to ensure they work without user input. You should also pass the correct `--options` to ensure correct behavior.

### Model Creation

- When creating new models, create useful factories and seeders for them too. Ask the user if they need any other things, using `php artisan make:model --help` to check the available options.

## APIs & Eloquent Resources

- For APIs, default to using Eloquent API Resources and API versioning unless existing API routes do not, then you should follow existing application convention.

## URL Generation

- When generating links to other pages, prefer named routes and the `route()` function.

## Testing

- When creating models for tests, use the factories for the models. Check if the factory has custom states that can be used before manually setting up the model.
- Faker: Use methods such as `$this->faker->word()` or `fake()->randomDigit()`. Follow existing conventions whether to use `$this->faker` or `fake()`.
- When creating tests, make use of `php artisan make:test [options] {name}` to create a feature test, and pass `--unit` to create a unit test. Most tests should be feature tests.

=== livewire/core rules ===

# Livewire

- Livewire allows you to build dynamic, reactive interfaces in PHP without writing JavaScript.
- You can use Alpine.js for client-side interactions instead of JavaScript frameworks.
- Keep state server-side so the UI reflects it. Validate and authorize in actions as you would in HTTP requests.

=== pint/core rules ===

# Laravel Pint Code Formatter

- If you have modified any PHP files, you must run `vendor/bin/pint --dirty --format agent` before finalizing changes to ensure your code matches the project's expected style.
- Do not run `vendor/bin/pint --test --format agent`, simply run `vendor/bin/pint --format agent` to fix any formatting issues.

=== pest/core rules ===

# Pest

- This project uses Pest. Create tests with `php artisan make:test --pest {name}`.
- Do not include the test suite directory in `{name}`. Use `SomeFeatureTest`, not `Feature/SomeFeatureTest`.
- Read the `testing-best-practices` skill for guidance on coverage, naming, structure, dependency isolation, and review.
- Do not delete tests or test files without approval. They are part of the application.

## Running Tests

- Run the narrowest set of tests that covers the change. Pass a file path or `--filter=testName` to `php artisan test --compact`.
- Rerun a test after each change to it.
- Run `vendor/bin/pest` to call the test runner directly. It accepts the same file path and `--filter=testName` arguments.

</laravel-boost-guidelines>
