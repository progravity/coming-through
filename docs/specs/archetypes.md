# Coming Through! - Archetypes Spec

Last updated: 2026-12-28

An archetype is a kind of person or group the player learns to recognize and deal with. The crowd is where the game's challenge comes from, so an archetype is more than a look and a walk: it also says **what they notice about the player, what they do about it, and what that does to the player.**

How ordinary people walk, pause and talk is in the [Crowd Spec](crowd.md). What's at stake when the player meets them is in the [Gameplay Spec](gameplay.md).

Values marked *starting target* are guesses that only playing can settle. Everything else is decided.

## Rules for every archetype

- **It's recognizable.** The player can tell what it is from about 15 m, by shape, clothes or behavior, before it matters.
- **It gives a tell** before it does anything that affects the player, long enough to react at a jog.
- **It has an answer.** There's at least one good way to deal with it, and the player can work it out by watching.
- **It can be escaped.** Nobody holds the player for more than about 2 seconds or follows them forever.
- **It's consistent.** The same thing from the player gets the same kind of response. Chance varies the details, never whether it's fair.
- **It's natural.** People do what a real person might, a little more readily. Nobody is hurt.
- **It works in every world.** The world changes its look and words, not what it does.

## The sheet

Every archetype is one sheet of data, with the same parts. A new archetype is mostly a new sheet. Code is only needed for something nobody in the game can notice or do yet.

| Part | What it holds |
| --- | --- |
| **Name and kind** | Its ID and name, and whether it's a person or a group |
| **Look** | Body types and ages it can have, outfits or a uniform, colors, and what they hold or carry |
| **Manner** | Pace, which part of the path they keep to, how often and where they stop, what they do when they stop, their gestures |
| **Senses** | How far and how wide they see, how far they hear, what blocks it, and what makes them miss things, such as a phone |
| **Interests** | What they watch: a friend, a sight, a phone, or the player |
| **Temper** | How quickly the player annoys them, and how quickly they get over it |
| **Responses** | What they do about the player. See below |
| **Contact** | What touching them does, where that differs from anyone else |
| **Shout** | Whether they hear it, and what they do |
| **Words** | What they say, and when |
| **Tell and answer** | How the player recognizes them, and how to deal with them |
| **Places** | Where they appear, how many at once, and from which difficulty |

A **group** has these as well:

| Part | What it holds |
| --- | --- |
| **Roles** | Who is in it, such as one leader and six to ten members. Each role has its own look and manner |
| **Matching** | What they wear alike: a shirt, a hat, a color |
| **Formation** | How they walk and stand together, how close they keep, and how they turn and stop |
| **Holding together** | Whether the player can pass between them, what happens to the formation when they do, and how they regroup |
| **Shared responses** | What the group does together, and what only one role does |

## Responses

A response is the heart of an archetype. It joins **something they notice** to **something they do**, and says what that **does to the player.** An archetype can have several.

| Part | Example: security |
| --- | --- |
| **Notices** | The player running, in sight, for more than 0.7 s |
| **Only if** | They aren't dealing with someone else |
| **Tell** | Turns to the player, hand up: "Slow down, please!" |
| **Does** | Follows the player |
| **To the player** | On reaching them: brought to a stop for 1.5 s |
| **Ends when** | The player walks for 1 s, gets out of sight for 2 s, or 8 s have gone by |
| **Then** | Goes back to their round, and ignores the player for 5 s |

Responses can lead to one another: a warning, then following, then stopping the player. The most urgent one wins, and a person does one thing at a time.

### What people can notice

| About the player | About what's around them |
| --- | --- |
| Coming toward them, and how soon they'll meet | Someone or something in their way |
| Their pace: walking, jogging, running | Something dropped near them |
| Very close, or standing in their way | What their own group is doing |
| Touching them, and how hard | Someone near them being bumped |
| Only just missing them | How long they've been doing something |
| The shout | |
| Crossing a line, such as between a camera and its subject, or through their group | |
| What the player is carrying, and how unsteady it is | |

### What people can do

| Small | Moving | To the player |
| --- | --- | --- |
| Look, or look round after them | Step aside, or freeze | Follow |
| Say something | Match the player's side-steps | Catch up and stop them |
| Gesture: a hand up, a shrug, a point | Slow, stop or turn round | Stand in the way |
| Warn the others in their group | Gather their group, or let it part | Hand back something they dropped |
| | Carry on as if nothing happened | |

### What it can do to the player

Everything goes through the one way of affecting the player for a while (see "Foundations" in the [Gameplay Spec](gameplay.md)):

- a brush, a bump or a collision
- slowed, or brought to a stop, for a set time
- the pile made unsteady, or steadier
- a way opened, or closed

## What's known about each person

For responses like these, every person in the crowd needs more than a position and a walk. This is the least the game keeps about someone:

| | What it is |
| --- | --- |
| **Who** | Their archetype, their group and their role in it |
| **Doing** | The one thing they're doing, since when, what it's aimed at, and what they go back to afterwards |
| **Attention** | Who or what they're looking at, and whether they've seen the player: not at all, noticed, or dealing with them |
| **Mood toward the player** | How annoyed they are, which rises with each thing the player does to them and fades with time |
| **Memory** | What the player last did to them and when, how often, and which responses have to wait before they can happen again |
| **Intent** | Where they mean to go, so that others and the player's own steering can be judged against it |

And this is what everyone can know about the player: where they are, which way and how fast they're going and meant to go a moment ago, their stage, whether they can be seen from here, what they carry and how steady it is, and what they just did.

- **It costs nothing when it isn't needed.** Most people are far from the player and only walk. Senses are checked only for those near enough to use them, and never by how someone is drawn.
- **It's all part of the run,** so it's repeatable: fixed steps, and each person's own random numbers.
- **What the player does is announced** (a brush, a collision, a shout, a near miss, a crossed line, a dropped item), and responses listen for that.

## The archetypes

### Passer-by

Everyone who isn't something else, alone or in a small group, as the [Crowd Spec](crowd.md) describes. Most of the crowd, always. They step around the player, make way for the shout, and look round after a near miss. **Answer:** just go round.

### Phone walker

- **Look and manner:** head down over a phone, a little slow, drifting to one side and back.
- **Notices:** almost nothing. They don't hear the shout, and don't step aside.
- **Tell and answer:** the lowered head. Give them room, on the side they're drifting away from.

### Sudden stopper

- **Look and manner:** an ordinary walker who stops in the middle of the path to look at something.
- **Tell:** their head turns to the sight and they slow for about 0.8 s, then stop dead.
- **Notices:** the shout, late, while they're looking.
- **Answer:** see the head turn, and don't be right behind them.

### Side-stepper

The awkward dance with someone coming the other way.

- **Look and manner:** walks toward the player, looking at them, slightly unsure.
- **Notices:** the player coming at them within about 5 m, and which way they move.
- **Does:** steps to the same side as the player, about 0.35 s behind them, up to three times. Then they stop, laugh and wave the player past.
- **To the player:** they're in the way. At a run it's a collision.
- **Answer:** feint one way and go the other faster than they can follow. Or slow down, or shout, which makes them stand still.

### Photographer

- **Look and manner:** two or more people. One stands with a camera or phone held up, and the others pose a few meters away.
- **Tell:** the raised camera, the pose, and a gap between them that others walk around.
- **Notices:** the player crossing between camera and subject while a picture is being taken.
- **Does:** "Hey! You're in my shot!" and follows at a jog for up to 4 s or 12 m, then gives up.
- **To the player:** if they catch up, they stop them for about 1 s to complain, and the pile wobbles.
- **Answer:** go behind the camera, wait for the picture, or accept it and run.

### Couple

- **Look and manner:** two people hand in hand, a little apart, slower than most.
- **Notices:** the player coming between them.
- **Does:** they don't let go. For the shout, both go to the same side.
- **To the player:** going between them is a bump at any pace above a walk.
- **Answer:** go round, on the side with more room.

### Tour group

- **Roles:** one leader holding up a flag or an umbrella, and six to ten members.
- **Matching:** the same shirt or hat for the members, in one strong color. The leader's is different.
- **Manner:** the members follow the leader closely, two or three abreast. The leader stops to point something out, and the group gathers in a half circle.
- **Notices:** the shout. The leader hears it and calls the group in, which takes about 1.5 s to open a gap. Members don't react by themselves.
- **Does:** if the player pushes through, those they touch complain, and the group closes again behind them.
- **To the player:** it's a slow, wide wall. A run into it is a collision.
- **Answer:** see the flag early and take the other side. Shout early and wait for the gap, or squeeze through at a walk. **It also hides the player from security.**

### Security

- **Look:** a uniform that stands out over the crowd. Each world has its own.
- **Manner:** walks a slow round, stops, and looks about. Which way they face matters.
- **Notices:** the player running, in front of them, within about 14 m, with nobody blocking the view. Collisions near them count too.
- **Does:** three steps.
  1. **Warns:** turns, a hand up, "Slow down, please!"
  2. **Follows,** if the player still runs 1 s later, at about 5 m/s: faster than a run, slower than a sprint.
  3. **Stops them,** if they catch up: "No running, please!", for about 1.5 s.
- **Ends when:** the player walks for 1 s, or stays out of sight for 2 s, or after 8 s.
- **Answer:** walk while they can see you, keep people in between, or gamble on a sprint.

## Which come first

| Order | Archetypes | Why |
| --- | --- | --- |
| 1 | Passer-by, phone walker | They're in the game already, and move onto sheets |
| 2 | Security, side-stepper | They try out following, stopping and reacting to the player's moves |
| 3 | Tour group | Tries out roles, matching and formations |
| 4 | Photographer, sudden stopper, couple | Mostly new sheets by then |

One at a time, each played before the next is built. One that isn't fun is changed or dropped.

**Later ideas:** someone with a stroller, a child who darts off with a parent after them, a person walking slowly with a big load, a mascot with a ring of fans, someone handing out flyers, a line that crosses the path, someone in just as much of a hurry as the player.

## How many

- **Most people are passers-by:** at least three in four (*starting target*), so the others stand out.
- **They're spread out,** so the player deals with one or two at a time on Easy, and with combinations on Hard.
- **Difficulty** sets which appear, how many, and how much time their tells give, never less than it takes to react.
- **A world** says which it has and how common they are, their looks and their words. Security is a guard in a park, an officer in an airport and a mall cop in a mall.

## Seeing and adjusting them

- **A lab** shows one archetype at a time on a quiet path, with a stand-in for the player that can walk, run, shout, or cross in front of them. It shows what the person has noticed, what they're doing and why.
- **The sheet's numbers can be adjusted while watching,** and copied out as text.
