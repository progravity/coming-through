# Coming Through!

A small three.js crowd game: walk through a busy theme park without bumping into anyone. It is a
Laravel 13 app. Laravel serves the page and will later own accounts; the game is JavaScript and
three.js, built by Laravel's Vite integration and mounted on a Blade page at `/play`.

## Where things stand

**The game is the Crowd Cast demo**. It replaced an earlier game, which is kept in history at the tag
`before-crowd-cast`. The demo is being turned into the game in planned steps. The code that builds and
moves people is now tidy TypeScript in `resources/js/game/people/`, and the park is in
`resources/js/game/places/`; the rest is still one untidied file, `resources/js/game/main.js`.

- **The game must keep looking and playing exactly like the demo until that plan is finished.** Don't
  tidy, convert or improve `main.js` unless the step you were given says to.
- **The demo wins** wherever it and a spec disagree, until the game matches it. After that the specs do.
- `docs/reference/crowd-cast/` is the reference: `index.html` is the finished demo in one file, `src/`
  its source, and `README.md` says what each source file does. Nothing there ships. Don't edit it.
- `docs/specs/` holds the specs: `art-style.md`, `people.md`, `places.md`, `crowd.md` and
  `graphics-options.md`. `setting.md` is on hold.

## The game's addresses

- `/play` is the game: it opens straight into walking through the crowd and shows only what the player
  needs. Esc, or the button in the top left corner, opens and closes the Graphics Options menu, which
  pauses the game.
- `/play?demo` is the whole demo, with its Body types, Wardrobe, Places and Crowd views, its controls
  and its benchmark. Use it to compare the game with the demo and to look at one person or object. It
  has no options menu, and Esc stops playing there.
- `?test=1` (`/play?test=1`, `/play?demo&test=1`) stops the animation loop and exposes `window.D`, for
  scripted checks: wait for `window.done`, then call `D.step(1 / 60)` and `D.draw()`. `D.step` doesn't
  move the camera behind the player; `D.follow(1 / 60)` does. The reference `index.html` takes it too.
- **`?demo` and `?test=1` ignore saved graphics options** and never save any, so comparisons always start
  on Automatic. With `?test=1` a script can set them, for example `D.options.usePreset('low')` or
  `D.options.set('shadows', 'off')`.

To compare the two exactly, open both with `?test=1`, replace `Math.random` with the same seeded
function before their scripts load, and give both the same steps and input. The script keeps its own
reference to `Math.random` from when it loads, so reseed that function rather than replacing it again.

## Running it

- **Play:** Herd serves `https://coming-through.test/play`. `composer run dev` runs
  `php artisan dev`: the Vite+ dev server, `artisan serve`, the queue and Pail. Herd may already be
  running it for this site. Without a dev server the page uses the last `npm run build`.
- **On a phone:** stop any other dev server for the site first, including one Herd started, because
  two of them fight over `public/hot`. Run `composer run dev:lan`, then open
  `http://<this Mac's LAN IP>:8000/play` on a phone on the same network. Vite prints the address on
  its `Network:` line; set `VITE_LAN_HOST` when the Mac has more than one. macOS may ask to allow
  incoming connections for `php` and `node` the first time.
- **Database:** MySQL from Herd, database `coming_through_local`, as root with no password.
  `php artisan migrate:refresh --seed` rebuilds it with the auth package's dev cast.
- **Sign in** locally as any of the dev cast (`owner@dev.test` and the rest, password `password`).
  `/` is the starter kit's welcome page, with login and registration.

## Checks

- **`npm test`** type-checks the TypeScript in `resources/js/game/` and its tests, runs the Math.random
  check, and runs `tests/js/` with `node --test`. `npm run lint` is the first two on their own. `main.js`
  is plain JavaScript, so it is not type-checked, and no automated test covers how it or the options menu
  looks or plays: check changes to them in a browser.
- **People must keep coming out exactly the same.** Fingerprints of 80 people, who between them have every
  body type, hairstyle, garment, accessory and pattern, were recorded from the demo's own code: who they
  are, their shape, skeleton, detail levels and painting. If one changes, find out why; don't record new
  ones to make a check pass.
  - `npm test` checks what works without a browser, against `tests/js/people/fingerprints.arm64.json` or
    `fingerprints.x64.json`, because Node's `sin` and others differ in the last bit between processors.
  - `node scripts/people-fingerprints.mjs` checks the real textures and detail levels in headless Chrome,
    in about 20 seconds, with the site running. Run it after any change to `people/` or `shared/`. It
    compares with `scripts/people-fingerprints.json`, recorded on James's Mac. Another machine or Chrome
    version may differ for the same code: there, record from the older code first with `--record`.
- **People must keep moving exactly the same** too. 40 routines, in `tests/js/people/routines.ts`, put
  people through every way of walking, body type and gesture, with turns, stops, shoves and time out of
  view, led like the crowd, the player and the Body types view. What was recorded from the demo's own code
  is where every bone and both feet are, and how many random numbers had been used. The same rule applies:
  find out why, don't record again. They cover moving a person, not the crowd's or player's decisions, so
  compare those in a browser.
  - `npm test` checks them against `tests/js/people/movement.arm64.json` or `movement.x64.json`.
  - `node scripts/movement-fingerprints.mjs` checks them in headless Chrome, in about 10 seconds, against
    `scripts/movement-fingerprints.json`. Run it, with the site running, after any change to
    `people/movement/` or `shared/`. `--record` works as above.
- **The park must keep coming out exactly the same** too. What was recorded from the demo's own code is every
  object's shape, colors and moving parts, every tile, where everything stands, where people can go, and what
  is drawn from places along the whole stretch, with and without reduced scenery and shadows. The same rule
  applies: find out why, don't record again, unless the step you were given is to change the park.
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
  `composer setup` and `composer ci:check` against MySQL 8.4; `game` runs `npm ci` and `npm test`.
  Composer reads its GitHub credentials from the `COMPOSER_AUTH` repository secret.
- **Node is pinned to 26.13.0** in `.nvmrc`, which CI reads too. Herd's shell hook switches to it on
  `cd`. Anything that skips the hook may get an older Node, where `npm test` fails with
  `Cannot find module '.../tests/js'`; run `nvm use` there.

## Layout

The app is the Livewire starter kit, plus:

- `routes/web.php`: `/play` (route `play`), public, served from `resources/views/game.blade.php`.
- `resources/views/game.blade.php`: the demo's markup, which the script finds by id. On `<body>`,
  `data-game` marks the game rather than the full demo, and `data-view` is the current view.
- `resources/views/layouts/game.blade.php`: the standalone page around it.
- `resources/css/game.css`: the demo's styles, the rule that hides its controls in the game, and the
  options menu's styles.
- `resources/js/game/main.js`: the rest of the demo: the stage, the crowd, the player's steering,
  collisions, the controls and the demo's views. It began as the demo's source files joined the way its `build.py`
  joins them. The only other changes are the imports, `game` and the two places that read it, `makeActor`
  (a walker, plus what the crowd keeps about them), `moves` and `D.places` for the recordings, and small hooks
  for the graphics options, which read `look` (what to draw) or `held` (the menu is open).
- `resources/js/game/people/`: building and moving one person. Nothing here touches the page or `Math.random`;
  `main.js` passes in what it needs. Each file starts with a comment saying what it does.
  - `person.ts` is the way in: `buildPerson(recipe, studio, close)`. `shape.ts` builds the shape and
    `paint-person.ts` paints the texture. `rig.ts` hangs them on bones, and `detail-levels.ts` adds the
    simpler versions for the crowd, using `simplify.ts`.
  - Choosing: `recipe.ts` (rolling who someone is and what they wear), `body-types.ts`, `wardrobe.ts`.
  - Shape: `cage.ts` and `person-mesh.ts` (coarse cages, smoothed into one mesh), `skeleton.ts`,
    `body.ts`, `body-cage.ts`, `hand.ts`, `bare-skin.ts`, `head.ts`, `hair.ts`, `beard.ts`, `upper.ts`,
    `lower.ts`, `shoes.ts`, `hats.ts`, `glasses.ts`, `bags.ts`, and `parts.ts` for shapes they share.
  - Painting: `atlas.ts` (where everything is on the texture), `garment-areas.ts`, `paint-cloth.ts`,
    `paint-face.ts`, `paint-hair.ts`, `paint-upper.ts`, `paint-lower.ts`, `material.ts`.
- `resources/js/game/people/movement/`: moving one person. `main.js` passes in the random function, and the
  order numbers are drawn in must stay: the crowd's decisions draw from the same ones. This runs for
  everyone in view on every frame, so change what's there rather than making new objects.
  - `walker.ts` is someone who walks: `makeWalker(body, ink, random)`, and the fields the crowd and player
    tell them what to do through. `motion.ts` is what their body remembers between frames.
  - `pose.ts` is the way in: `posePerson(walker, dt, time, random)` moves someone on by one moment, through
    `travel.ts` (speed, sidesteps, shoves), `turning.ts`, `rhythm.ts` (step length and rate), `stepping.ts`
    (where feet land), `weight.ts` (balance and hips), `leg-pose.ts`, `trunk.ts`, `arms.ts` and
    `head-pose.ts`. `run-up.ts` makes up for time out of view.
  - `gestures.ts` says where hands go for each gesture, `body-guide.ts` finds that on one person's body and
    clothes, and `gesturing.ts` puts it on the arms. `activities.ts` is what people do when they stop, and
    their habits.
  - `walks.ts` is the twelve ways of walking and rolling someone's own. `legs.ts`, `tilt.ts`, `spring.ts`,
    `angles.ts` and `wobble.ts` are small parts the others share.
- `resources/js/game/places/`: the park. Nothing here touches the page or `Math.random`; `main.js` passes in
  what it needs.
  - `park/park.ts` is the way in: `new Park(studio, tileSize)`, then `build`, `move` on every frame,
    `walkable` for where people can go, `showcase` for the Places view, and `setScenery`, `setShadows` and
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
    how it's drawn. Keep the order in `materials.ts`: three.js draws in that order.
- `resources/js/game/shared/`: what people, places and `main.js` share: `math.ts`, `vectors.ts`, `colors.ts`,
  `canvas.ts`, `cel-ramp.ts`, `see-through.ts` (thinning out whatever is in front of the player), and
  `seeded-random.ts`, the demo's own seeded random function. Changing that
  to `core/rng.ts` would change everyone.
- `resources/js/game/options.ts`: the graphics options, without the page: choices, presets, checking
  saved values and saving them in the browser. `docs/specs/graphics-options.md` is its spec.
- `resources/js/game/options-menu.ts`: the menu, its button and the frame rate display.
- `resources/js/game/core/`: tested building blocks for later steps, which `main.js` doesn't use yet.
  `rng.ts` is seeded random numbers, `dmath.ts` exact math, `hash.ts` state hashing and `time.ts` the
  fixed time step.
- `scripts/check-math-random.mjs`: the Math.random check. `scripts/record-places.mjs` records the
  park for `npm test`. `scripts/chrome.mjs` runs headless Chrome for the
  three fingerprint scripts.
- `tests/js/` tests `core/`, `options.ts`, building and moving people (`tests/js/people/` has the
  recordings, the cast and the routines), and the park (`tests/js/places/` has its recordings and the overlap
  check); `tests/Feature/PlayPageTest.php` tests the play page.
- `vite.config.js`: the entries, the fonts, and the switch for phone testing. The game's font, Figtree,
  is listed there and loaded by the page with `@fonts`.

## Adding an object to the park

1. Write its file in the right folder of `places/`, like the ones beside it. It faces +z, stands on y = 0 and
   is measured in meters. Draw anything that varies from the `random` it's given.
2. List it in `places/catalog.ts`. The Places view (`/play?demo`) then shows it, and "New colors" rolls it again.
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
- **The game page is standalone:** no Livewire, Flux, Tailwind or UI framework.
- **Everything is generated in code:** no model files and no image files.
- **American spelling** in code, comments, UI text and docs. Leave the demo's own code as it is until
  it is tidied.

## Graphics options never change the run

Every choice must give the same seed the same run. Posing people uses the same random numbers as the
crowd's decisions, so how often someone is posed matters. In `main.js`, `a.lod` and the shaken camera are
the demo's own and decide that; the options only change `a.drawn`, the level someone is drawn at, and
steady the camera inside `draw()`. Nothing in `stepCrowd`, `collide` or
`people/movement/` may read `look`, and nothing in `places/` that the options change may alter `walkable`.

## Determinism rules

The aim, from `docs/specs/crowd.md`, is that the same seed gives the same crowd doing the same things,
whatever the device, frame rate or graphics options. **`main.js` doesn't do this yet:** it uses
`Math.random` and the frame time. Building and moving people, and the park, don't either: the same numbers in give the
same result, but with the demo's own random function and the built-in math, which can differ in the last bit between devices.
Other new code should follow these rules:

- **No `Math.random`** under `resources/js/game/`. Use a named stream from `makeStreams` in
  `core/rng.ts`: `spawn` for where and when people appear, `recipe` for who they are, `behavior` for
  what they do, and `cosmetic` for visual details that nothing else may depend on. `npm run lint`
  enforces this; `core/rng.ts` is exempt, and so is `main.js` until it is tidied.
- **Give each person a fork** of a stream, named after them (`stream.fork('agent:12')`). A fork depends
  only on the seed and its name, so one person's rolls never shift another's.
- **Simulation runs in fixed steps** of `SIM_DT` (`core/time.ts`) and never reads the clock.
- **Simulation math uses `core/dmath.ts`** for `sin`, `cos`, `atan2`, `asin` and `hypot`. The built-in
  versions, and others such as `exp` and `pow`, can differ in the last bit between devices.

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
