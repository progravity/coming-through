# Coming Through! - Gameplay Spec

Last updated: 2026-12-28

You power through a crowd to get things done before time runs out. This spec covers what the player does, how a run is won and scored, and what has to be in place so later ideas fit without rebuilding the game.

The tone is Crazy Taxi: fast and hectic. **Natural first, funny second:** the comedy comes from the situation, someone rushing through a packed park, and from what people say and how they look at it. Nobody moves in an exaggerated way. It isn't a crowd simulator, and it isn't an endless runner: the player goes where they like, and can stop or turn back. Anything added has to make the game more fun or more challenging.

Values marked *starting target* are guesses that only playing can settle. Everything else is decided.

## Terms

| Term | Meaning |
| --- | --- |
| **World** | The kind of place a run happens in, such as a theme park or an airport |
| **Map** | One particular place in a world: its path and where everything is |
| **Run** | One play, from the opening map to the result |
| **Checklist** | The stops a run asks for, in any order |
| **Stop** | A place that's ticked off by reaching it |
| **Finish** | The final place, which opens when the checklist is done |
| **Mode** | A set of rules for a run. The one described here is the main mode |

## The core

These are the same in every world. If something can't be described without naming the world, it isn't core.

- The player steers and shouts, and does nothing else.
- Moving cleanly builds momentum, and bumps cost it.
- A checklist of quick stops can be done in any order.
- A clock runs down, and each stop adds time.
- When the checklist is done, the finish opens. The last stretch to it is the thickest crowd of the run.

## Controls

| Action | Phone | Computer |
| --- | --- | --- |
| Steer | One thumb, anywhere on the screen | Arrow keys or WASD. Dragging with a mouse or trackpad turns the view, which steers too |
| Shout | Touch anywhere with another finger, or a quick tap when not steering | Space |

There is never a third control. New ideas have to work with these two. Hurrying as a separate action goes away, because speed comes from momentum.

## Movement and momentum

- **It answers at once.** Starting, stopping and turning feel immediate, even where that's less realistic.
- **The player goes through five stages,** from a normal walk to a sprint, in one smooth build. Each looks like an ordinary person moving at that speed.
- **The walking stages pass in about a second,** so setting off never feels slow. Pushing the thumb only part of the way keeps to a slower stage.
- **The stages show momentum,** so there's no meter on the screen. Losing momentum drops the player back a stage or more.
- **Momentum builds by itself** while the player keeps moving without bumping anyone.
- **Close calls add more.** Passing someone closely at speed, without touching, gives a small push.
- **Gentle turns are free.** Turning right round, stopping and bumping lose momentum.
- **The camera pulls back a little** as speed builds, by the same amount on every device.

| Stage (*starting targets*) | Speed | Reached after |
| --- | --- | --- |
| Normal walk | 1.4 m/s | At once |
| Brisk walk | 2 m/s | 0.5 s |
| Slow jog | 2.5 m/s | 1 s |
| Run | 4 m/s | 3 s |
| Sprint | 6.5 m/s | 7 s |

Walking becomes running at about 2.2 m/s.

| Value | Starting target |
| --- | --- |
| Close call | Within 0.4 m, at more than half of top speed |
| Close call adds | 0.3 m/s |

## The shout

"Coming through!" clears a way ahead.

- People in front who hear it take a few quick steps to the nearer side, then carry on. The faster the player is going, the quicker they move. Groups part to let the player through.
- People on their phones don't hear it.
- It opens a way, not an empty path: the player still has to steer.
- It then has to recharge, shown on the player rather than in a corner of the screen.

| Value | Starting target |
| --- | --- |
| Reach | 8 m ahead, in a wedge from 1 m to 2.5 m to each side |
| Recharge | 4 s |

## Bumps and reactions

- A bump costs momentum and never ends a run. It has to hurt enough that charging straight through is a bad way to play.
- Brushes slow the player slightly, and don't count as bumps.
- **A bump drops the player a stage or more:** an ordinary one from a sprint to a run, and a hard one to a slow jog. The numbers are in the [Crowd Spec](crowd.md).
- **Nobody holds the player up.** After a bump the two slip past each other, and the player keeps moving. Someone pushing on through a tight group gets through at a walk. Only solid things stop them.
- **Nobody is hurt.** Once children and older people are in the crowd, they always get out of the way in time.
- **Reactions start from what people do today:** they stagger, gesture and complain. Anything more is small, such as a quick step aside or a startled look, and is added one at a time, so each can be judged by itself. Nobody leaps, spins round or falls over.
- **The first one to try:** someone the player only just misses looks round after them, startled, and now and then says something.

## A run

1. **The map.** The whole map fills the screen, with the stops and the finish marked, so the player can plan an order. The clock hasn't started. A tap or key begins.
2. **The checklist.** The clock starts with too little time to finish everything. Each stop adds some.
3. **The finish.** It opens when the last stop is ticked off.
4. **The result.** Reaching the finish in time gives a score. Running out of time ends the run, shows how many stops were done, and gives no score.

Playing the same map again, or starting a new one, takes one tap. An ordinary run lasts about three minutes (*starting target*).

**Stops** are ticked off by arriving, with a quick flourish and no waiting. Underneath, every stop is the same thing: a place to reach. The world supplies the place and the words.

## Finding the way

Phones have little room, so during play the screen shows only four things: the clock, a row of small icons for the checklist, a marker above each stop, and one arrow at the edge of the screen for the nearest stop out of view. There's no minimap.

**Map boards** stand at a few places along the path. Standing still beside one opens the map again, and moving away closes it. It also shows where the crowd is thickest. The clock keeps running and the crowd keeps moving, so reading it is a trade: lose momentum, gain a better route.

## Score

**The most anyone can score is 1,000.** Every run starts from that and loses points:

| For | Points |
| --- | --- |
| Each second slower than the map's target time | −5 (*starting target*) |
| Each bump | −10 (*starting target*) |

- **The target time** is a nearly perfect run of that map at that difficulty, so 1,000 is possible but rare.
- **Reaching the finish always scores something:** never less than 100.
- **Equal scores** are ranked by the faster time.
- **A clean run,** with no bumps at all, earns its own award.
- **The result shows** the score, the time left and the number of bumps.
- **The best score** is kept for each map and difficulty. Online leaderboards may come later.

## Difficulty

Difficulty sets the length of the checklist, the thickness of the crowd and how generous the clock is.

| | Easy | Normal | Hard |
| --- | --- | --- | --- |
| Stops (*starting target*) | 3 | 5 | 7 |
| Crowd | Lighter | Medium | Thickest |
| Clock | Generous | Fair | Tight |

## The same game on every device

Scores from phones and computers go in one list, so a run has to be equally hard on both.

- **The same crowd.** Difficulty sets the number of people. Screen size and graphics options never do.
- **The thickest crowd is set by phones:** it has to run well on the oldest phone the game supports.
- **The same view.** Everyone sees equally far ahead. A wide screen may show more at the sides, but nothing there gives an advantage.
- **No reward for a slow device.** The game slows down when a device can't keep up, which gives more time to react. A run that slowed by more than 5% (*starting target*) can be finished, but isn't kept as a best score, and the result says why.
- **Repeatable.** The map, the crowd, the checklist and the clock all come from the seed. Steering and shouting are the player's input. See "Repeatable runs" in the [Crowd Spec](crowd.md).

## Maps

- **A map is a loop,** so there are no dead ends, and every trip starts with a choice of which way round. A lap at top speed takes about a minute (*starting target*). Shortcuts across it come later.
- **Places stay where they are.** What changes between runs is the checklist and the crowd.
- **Set maps and random maps use the same format:** a list of what goes where. Nothing else in the game knows which kind it's playing.

Random maps come after the first set map, because playing that one shows which distances, widths and crowds are good. Every random map has to pass these checks before a player sees it. One that fails is replaced, and after several failures the game uses a map known to be good.

- Every stop and the finish can be reached from both directions.
- There's always a gap wide enough to get through.
- The clock allows for the real distances and the crowd.
- Stops are spread around the loop.
- Each stretch has a landmark of its own.

## What a world supplies

| World | The finish | The final crowd | Why there's a deadline |
| --- | --- | --- | --- |
| Theme park | Friends holding a spot for the big coaster | The ride's line | They reach the front |
| Airport | The plane | Everyone crowding the gate | The doors close |
| Shopping mall | The last bus home | Shoppers leaving at closing | The bus goes |
| Sidewalk | The office | The rush at the doors | The meeting starts |

A world also supplies its places, the words for its stops, and at most one twist of its own, such as a parade crossing the park or an airport's moving walkways. Only the theme park is being built. The others are here to keep the core honest.

**In the theme park,** the result is the photo taken on the ride: the player is in it with their friends, or there's an empty seat. The first version has a plain arch for a finish, with a thick crowd in front of it.

## Sound

Sound comes last, once the gameplay is settled, because what it needs depends on that. The basic effects are likely to be footsteps that quicken with speed, the shout, bumps, close calls, ticking off a stop, and the clock running low. Sound can be turned off in the options. Voices and music come later.

## Foundations

Four things are built properly from the start, in the simplest form the first version needs, so later ideas are additions rather than rewrites.

1. **A run's rules are separate from the crowd and movement.** The rules hold the goals, the clock, the score and how it ends. A mode is another set of rules. The crowd and the player never know which mode is being played.
2. **The game announces what happens:** a bump, a close call, a shout, a stop reached. Rules, sound, score and reactions listen. Adding a listener never changes what it listens to.
3. **One way to affect the player for a while:** a named effect that changes speed, turning or the shout, and wears off. Momentum lost in a stumble uses it, and power-ups and heavy loads will.
4. **Each person is doing one thing at a time, and it can be switched:** walking, pausing, jumping aside. Standing in line, taking a photo and chasing the player will be added the same way.

All four run in the game's fixed steps, use the run's named random streams, and know nothing of the screen or the graphics options.

**Nothing under "Not yet" is built early.** A foundation only has to leave room for it.

## Order of work

| Step | What | Done when |
| --- | --- | --- |
| 1 | The feel: movement, momentum, the five stages, shout, bumps and reactions, in today's park. Speeds, turning, camera, crowd and shout can be adjusted while playing | Charging through the crowd is fun with no goal at all |
| 2 | A run: checklist, clock, markers, a plain finish, score and difficulty | People want another go |
| 3 | The first set map: the loop, map boards and the opening map | The order of stops is a real choice |
| 4 | The theme park's finish: the coaster, its line and the photo | |
| 5 | Random maps | Every map passes the checks |
| 6 | Sound | |

If step 1 isn't fun, it changes before anything is built on it.

## Not yet

| Idea | What it will use |
| --- | --- |
| Endless mode: a new checklist each time one is done | A mode |
| Carrying things from stop to stop, as a mode or a harder difficulty | A mode, and an effect |
| Chasing someone, or being chased | A mode, and people switching to chasing |
| Pickups that add time or give a power-up, always by touching them | A kind of stop, and an effect |
| People who react to what the player does, such as a photographer who gives chase when someone walks through the shot. The player has to be able to see it coming, and to get away | An announcement, and people switching to chasing |
| A surprise stop added partway through a hard run | The rules |

Extra time from a pickup helps a player finish, but doesn't add to the score.

Also later: choosing a character, voices and music, accounts, and online leaderboards.

## Open questions

| Question | Settled by |
| --- | --- |
| Which reactions to add | Trying them one at a time |
| Whether 6.5 m/s is too fast to weave through a crowd | Step 1 |
| The oldest phone the game supports | Trying the thickest crowd on an older phone |
| Whether players get lost without a minimap | Step 3. If they do, the next thing to try is a small ring with dots on it |
