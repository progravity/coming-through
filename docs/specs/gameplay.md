# Coming Through! - Gameplay Spec

Last updated: 2026-12-28

People are counting on you. You promised to bring them things, and you have to get through a crowd to do it before it's too late. The title means both: coming through the crowd, and coming through for someone.

This spec covers what the player does, what's at stake, how a run is won, and what has to be in place so later ideas fit without rebuilding the game. The people in the way are in the [Archetypes Spec](archetypes.md) and the [Crowd Spec](crowd.md).

**The question the player asks all the time is "how fast do I dare go right now?"** Hurry pushes them to run. What they carry, and who might be watching, push them to slow down. Anything added has to make that question more interesting.

- **Challenge:** reading people and getting past them.
- **Strategy:** what to fetch first, when to run, when to shout, when to turn back.
- **Reward:** arriving with your arms full, and seeing the faces of the people you came through for.

**Natural first, funny second.** The comedy comes from the situation, someone rushing through a packed park with too much in their arms, and from what people say. Nobody moves in an exaggerated way. People look like a simulation and behave like a game. It isn't an endless runner: the player goes where they like, and can stop or turn back.

Values marked *starting target* are guesses that only playing can settle. Everything else is decided.

## Terms

| Term | Meaning |
| --- | --- |
| **World** | The kind of place a run happens in, such as a theme park or an airport |
| **Map** | One particular place in a world: its path and where everything is |
| **Run** | One play, from the opening map to the result |
| **Friends** | The people counting on the player. The same small group in every world |
| **Itinerary** | What the friends asked for, and where to get it. Fetched in any order |
| **Item** | One thing on the itinerary. It belongs to the friend who asked for it |
| **Stop** | The place an item comes from |
| **Finish** | Where the friends are waiting |
| **Deadline** | The moment it's too late |
| **Pile** | What the player carries in their arms |
| **Mode** | A set of rules for a run. The one described here is the main mode |

## The core

These are the same in every world. If something can't be described without naming the world, it isn't core.

- Some people are counting on the player. Each asked for something, and there's a moment when it's too late.
- The player fetches things from stops in any order and carries them through the crowd to the finish.
- Going faster is riskier: the faster they go, the more a touch costs.
- Running into someone, or something, makes them drop what they carry.
- The player steers, chooses their pace, and shouts. They do nothing else.
- The crowd is made of people who can be read, and who react to the player.
- The last stretch to the finish is the thickest crowd of the run.

## Controls

| Action | Phone | Computer |
| --- | --- | --- |
| Steer | One thumb, anywhere on the screen | Arrow keys or WASD. Dragging with a mouse or trackpad turns the view, which steers too |
| Pace | How far the thumb is pushed: a little to walk, halfway to jog, all the way to run | Hold Shift to walk with care. Otherwise the pace builds to a run |
| Shout | Touch anywhere with another finger, or a quick tap when not steering | Space |

There is never another button. Picking up, putting in the backpack, saving something dropped and handing things over all happen by going there.

## Pace

- **It answers at once.** Starting, stopping, turning and slowing down feel immediate.
- **Slowing down has to be quick and easy,** because choosing to is part of the game.
- **There are five stages,** in one smooth build. Each looks like an ordinary person moving at that speed.
- **Speed builds** while the player keeps moving without bumping into anyone. Turning right round, stopping and touching people lose some.
- **Close calls add a little.** Passing someone closely at speed, without touching, gives a small push.

| Stage (*starting targets*) | Speed | Reached after |
| --- | --- | --- |
| Normal walk | 1.4 m/s | At once |
| Brisk walk | 2 m/s | 0.5 s |
| Slow jog | 2.5 m/s | 1 s |
| Run | 4 m/s | 3 s |
| Sprint | 6.5 m/s | 7 s |

Walking becomes running at about 2.2 m/s. A close call is within 0.4 m, at more than half of top speed, and adds 0.3 m/s.

Faster versions, with easier contact, were tried and dropped: the easier it is to run straight through, the less fun it is.

## Danger

| Pace | A touch is | To the player | To the pile |
| --- | --- | --- | --- |
| Walking | A brush | Slows a little | Stirs |
| Jogging | A bump | Drops to a walk | Wobbles |
| Running or sprinting | A collision | Brought up short | The top item falls |

- **Solid things count the same as people.**
- **A glancing touch counts one level lower.** The [Crowd Spec](crowd.md) has the numbers.
- **Walking isn't quite safe.** Several brushes close together add up, and some people walk into the player.
- **It's never a dice roll.** The player can always see why something fell.
- **There's no meter.** The pile leans and wobbles more the less steady it is, and that's how the player knows.

## Carrying

**Small things go in the backpack** the player wears. It holds three (*starting target*). They're safe there.

**Everything else goes on the pile** in the player's arms, up to five (*starting target*). A newly fetched item goes on top. A full pile looks like too much for one person to carry, but the player still moves naturally: arms round the pile, shorter arm swing, leaning back a little.

| How steady the pile is (*starting targets*) | |
| --- | --- |
| A brush takes | A fifth |
| A bump takes | Half |
| Settles again, from nothing to steady, in | 4 s without a touch |
| At nothing | The top item falls |
| After something falls | Nothing else can for 2 s |

**Big things make it harder in their own way,** so the load changes how the player moves, and the order matters:

| Trait | What it does | For example |
| --- | --- | --- |
| Plain | Nothing special | A boxed gift, a hat |
| Wide | The player needs more room | A giant teddy |
| Tippy | Quick turns at a jog or faster make the pile wobble | A cake, a tray of drinks |
| Spoils | Is ruined if it isn't delivered in time after it's fetched. It shows: ice cream melts, coffee stops steaming | An ice cream, a coffee |
| Blocks the view | Hides a little of what's ahead | A bunch of balloons |

An item has one trait, or none. An itinerary mixes them.

## Dropping and saving

1. **It falls** a step or two away, and a marker shows where.
2. **The player has about 5 s** (*starting target*) to go back and pick it up by reaching it. It goes back on the pile.
3. **If someone steps on it, or time runs out, it's lost.** People walk round it when they can.
4. **A lost item is back on the itinerary,** and has to be fetched again from its stop.

Only one thing falls at a time. Fragile things aren't different when they fall: everything can be saved.

## The shout

"Coming through!" clears a way ahead.

- People in front who hear it take a few quick steps to the nearer side, then carry on. The faster the player is going, the quicker they move. Groups part to let the player through.
- People on their phones don't hear it. Other archetypes have their own way of taking it.
- It opens a way, not an empty path: the player still has to steer.
- It then has to recharge, shown on the player rather than in a corner of the screen.

| Value | Starting target |
| --- | --- |
| Reach | 8 m ahead, in a wedge from 1 m to 2.5 m to each side |
| Recharge | 4 s |

## A run

1. **The ask.** The whole map fills the screen, with the finish, the stops, and what each friend wants. The player can plan an order. The clock hasn't started. A tap or key begins.
2. **Fetching.** Reaching a stop picks up its item, with a quick flourish and no waiting. The first time each item is fetched adds a little time to the clock. Fetching it again after losing it doesn't.
3. **Coming through.** The finish is open the whole time. **The player can go there whenever they like, with whatever they have.** Going back for one more thing, or making sure of the ones they hold, is the biggest decision in the game.
4. **The handover.** Each friend gets what they asked for, or doesn't, and shows it.
5. **The result.** "You came through for 4 of 5."

**If the deadline passes** before the player reaches the finish, they let everyone down, and the run ends there.

Playing the same map again, or starting a new one, takes one tap. An ordinary run lasts about three minutes (*starting target*).

## Friends

- **The same small group in every world,** about six people, each with a name, a look and their own taste. The player gets to know them, and wants to come through for them.
- **They ask for what suits them,** so an itinerary feels like it comes from someone.
- **Their reaction is the reward:** delighted with the right thing, touched when it was clearly hard to get, and a good sport when it didn't come.

## Finding the way

Phones have little room, so during play the screen shows only four things: the clock, a row of small icons for the itinerary, a marker above each stop still to visit, and one arrow at the edge of the screen for the nearest stop out of view, or for the finish. There's no minimap.

**Map boards** stand at a few places along the path. Standing still beside one opens the map again, and moving away closes it. It also shows where the crowd is thickest. The clock keeps running and the crowd keeps moving, so reading it is a trade: lose momentum, gain a better route.

## Score

The result that matters is who the player came through for. The score is for comparing runs. **The most anyone can score is 1,000,** and every run starts from that and loses points:

| For | Points (*starting targets*) |
| --- | --- |
| Each friend who didn't get their item | An equal share of 600 |
| Each second slower than the map's target time | −3 |
| Each collision | −10 |

- **The target time** is a nearly perfect run of that map at that difficulty, so 1,000 is possible but rare.
- **Reaching the finish always scores something:** never less than 100, if the player came through for anyone.
- **Equal scores** are ranked by the faster time.
- **A clean run,** with nothing dropped, earns its own award.
- **The best score** is kept for each map and difficulty. Online leaderboards may come later.

## Difficulty

| | Easy | Normal | Hard |
| --- | --- | --- | --- |
| Items (*starting target*) | 3 | 5 | 7 |
| Traits | Mostly plain | A mix | Several difficult ones |
| Crowd | Lighter | Medium | Thickest |
| Archetypes | A few, one at a time | Most of them | All, in combinations |
| Clock | Generous | Fair | Tight |

## The same game on every device

Scores from phones and computers go in one list, so a run has to be equally hard on both.

- **The same crowd.** Difficulty sets the number of people. Screen size and graphics options never do.
- **The thickest crowd is set by phones:** it has to run well on the oldest phone the game supports.
- **The same view.** Everyone sees equally far ahead. A wide screen may show more at the sides, but nothing there gives an advantage.
- **No reward for a slow device.** The game slows down when a device can't keep up, which gives more time to react. A run that slowed by more than 5% (*starting target*) can be finished, but isn't kept as a best score, and the result says why.
- **Repeatable.** The map, the crowd, the itinerary and the clock all come from the seed. Steering, pace and shouting are the player's input. See "Repeatable runs" in the [Crowd Spec](crowd.md).

## Maps

- **A map is a loop,** so there are no dead ends, and every trip starts with a choice of which way round. A lap at top speed takes about a minute (*starting target*). Shortcuts across it come later.
- **Places stay where they are.** What changes between runs is the itinerary and the crowd.
- **Set maps and random maps use the same format:** a list of what goes where. Nothing else in the game knows which kind it's playing.

Random maps come after the first set map, because playing that one shows which distances, widths and crowds are good. Every random map has to pass these checks before a player sees it. One that fails is replaced, and after several failures the game uses a map known to be good.

- Every stop and the finish can be reached from both directions.
- There's always a gap wide enough to get through.
- The clock allows for the real distances and the crowd.
- Stops are spread around the loop.
- Each stretch has a landmark of its own.

## What a world supplies

| World | Where the friends are | What they need | Too late when | The final crowd |
| --- | --- | --- | --- | --- |
| Theme park | In line for the big coaster | Churros, a hat, a giant teddy | They reach the front | The ride's line |
| Airport | At the gate | Passports, coffee, a lost toy | The doors close | Everyone crowding the gate |
| Shopping mall | Setting up a surprise party | A cake, balloons, a gift | The guest arrives | Shoppers at the food court |
| Sidewalk | At the office before a big pitch | Coffees, a laptop, the printouts | The meeting starts | The rush at the doors |

A world also supplies its stops and items, which archetypes it has and how they look, the words for all of it, and at most one twist of its own, such as a parade crossing the park or an airport's moving walkways. Only the theme park is being built. The others are here to keep the core honest.

**In the theme park,** the handover is followed by the photo taken on the ride: the player is in it with their friends and everything they carried, or there's an empty seat. The first version has a plain arch for a finish, with a thick crowd in front of it.

## Sound

Sound comes last, once the gameplay is settled, because what it needs depends on that. The basic effects are likely to be footsteps that quicken with speed, the shout, bumps, close calls, picking something up, dropping it, and the clock running low. Sound can be turned off in the options. Voices and music come later.

## Foundations

These are built properly from the start, in the simplest form that's needed, so later ideas are additions rather than rewrites.

1. **A run's rules are separate from the crowd and movement.** The rules hold the itinerary, the clock, the score and how it ends. A mode is another set of rules. The crowd and the player never know which mode is being played.
2. **The game announces what happens:** a brush, a bump, a collision, a near miss, a shout, an item fetched, dropped, saved or lost. Rules, archetypes, sound and score listen. Adding a listener never changes what it listens to.
3. **One way to affect the player for a while:** a named effect that changes pace, turning, the shout or the pile, and wears off. Stumbles, being stopped by security and awkward items all use it.
4. **Each person is doing one thing at a time, and it can be switched.** What they notice and do about the player comes from their archetype's sheet. See the [Archetypes Spec](archetypes.md).
5. **Items are data too:** a name, a size, a trait, a look and a stop. A new item is a new entry.

All of them run in the game's fixed steps, use the run's named random streams, and know nothing of the screen or the graphics options.

**Nothing under "Not yet" is built early.** A foundation only has to leave room for it.

## Order of work

| Step | What | Done when |
| --- | --- | --- |
| 1 | **The core loop,** rough: choosing a pace, the three levels of danger, a pile with a few plain items, dropping and saving, three stops, a clock and a friend to bring things to. In today's park, with today's crowd | Deciding how fast to go is tense, and dropping something hurts |
| 2 | **Archetypes,** a few at a time, in the order the Archetypes Spec gives | Getting through the crowd is interesting by itself, and the player learns to read it |
| 3 | **A run,** complete: the itinerary and friends, the traits, the backpack, markers, the handover, the result, score and difficulty | People want another go |
| 4 | The first set map: the loop, map boards and the opening map | The order of stops is a real choice |
| 5 | The theme park's finish: the coaster, its line and the photo | |
| 6 | Random maps | Every map passes the checks |
| 7 | Sound | |

If a step isn't fun, it changes before anything is built on it.

## Not yet

| Idea | What it will use |
| --- | --- |
| Endless mode: a new itinerary each time one is delivered | A mode |
| Chasing someone, or being chased | A mode, and archetypes that follow |
| Pickups that add time or help for a while, always by touching them | A kind of stop, and an effect |
| A friend who calls with one more thing, partway through a hard run | The rules |
| Keeping what the player collected, and unlocking worlds | Saved results |

Extra time from a pickup helps a player finish, but doesn't add to the score.

Also later: choosing a character, voices and music, accounts, and online leaderboards.

## Open questions

| Question | Settled by |
| --- | --- |
| Whether going back for a lost item feels fair or crushing | Step 1 |
| Whether 5 s is enough to save something | Step 1 |
| How the crowd should be laid out, so there are gaps and walls worth running at | Steps 1 and 2 |
| Who the friends are | Before step 3 |
| The oldest phone the game supports | Trying the thickest crowd on an older phone |
| Whether players get lost without a minimap | Step 4. If they do, the next thing to try is a small ring with dots on it |
