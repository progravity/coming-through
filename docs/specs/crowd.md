# Coming Through! - Crowd Spec

Last updated: 2026-12-26

The crowd is made of small groups of people who walk, talk, stop and react to being bumped. The numbers came from the demo and can be tuned from here.

## Groups and pauses

- **Group size:** 42% of groups are one person, 38% two, 13% three and 7% four. People in a group match pace, stay together and talk.
- **Walking:** each group keeps to its own part of the path, and stops every 16 to 48 seconds.
- **Stopping:** two times out of three, a group pulls over to the edge first. Otherwise it stops where it is.
- **Someone alone** pauses for 5 to 15 seconds to use a phone, look around, take a photo or rest.
- **A group** pauses for 9 to 26 seconds. About 70% face each other and chat. The rest look at a sight together or do their own thing.
- **Arriving:** nobody is placed inside a solid object.
- **Avoiding:** people see others about 3 m ahead and step around strangers, objects and paused groups.

## Behaviors

Today everyone is an ordinary walker, alone or in a group, and some of them look at phones. The other six behaviors are variations on that, still to be built. None of them affects how someone looks.

| Behavior | How it differs | Status |
| --- | --- | --- |
| Typical | The ordinary walker described above | In the game |
| Group Walker | Three or four people walking side by side | Ready to build |
| Slow Walker | Walks slowly and stays in line | Ready to build |
| Distracted | Always on a phone, and doesn't see you coming | Ready to build |
| Sudden Stopper | Stops mid-path without warning | Ready to build |
| Weaver | Moves fast and cuts across | Waits for running |
| Darter | A child who dashes from a parent's side | Waits for children |

## Collisions

How hard a bump is depends on how fast the two people close on each other. Each person's weight decides who gets moved more.

|  | Brush | Bump | Hard bump |
| --- | --- | --- | --- |
| Closing speed | Under 0.95 m/s | 0.95–2.6 m/s | Over 2.6 m/s |
| Counts as a bump | No | Yes | Yes |
| Player keeps | 85% of speed | 55% | 30% |
| Player loses control for | 0.06 s | 0.28 s | 0.55 s |
| Other person | Glances over | Staggers, stops about 1.5 s, gestures | Staggers, turns to face you, stops about 2.5 s |

- **Someone on a phone** is surprised, and often apologizes instead.
- **Their group** looks round to see what happened.
- **The player** staggers too, raises a hand, and usually says sorry.
- **The same person** can't be bumped again for 1.3 seconds.
- **What a bump costs in the game** is in the [Gameplay Spec](gameplay.md). Until that's built, bumps are only counted.

## Speech bubbles

Bubbles are short, friendly to all ages, and sit above the speaker's head.

| When | Examples |
| --- | --- |
| Brush | Oh! · Excuse me · Whoops |
| Bump | Hey! · Watch it! · Oof! · Careful! |
| Hard bump | Slow down! · Seriously?! · What the… |
| On a phone | Huh? · Oh, sorry! · My bad |
| Walking through a conversation | Um… · Excuse you |
| The player | Sorry! · Oops, sorry! · Pardon me |

## Keeping the player visible

Anyone or anything between the camera and the player fades to a fine dot pattern and returns when it's out of the way. This is always on, because it affects play.

## Player movement

This is how the player moves today. The [Gameplay Spec](gameplay.md) replaces it as it's built.

- **Speed:** 1.9 m/s, or 2.45 m/s hurrying.
- **Obstacles:** the player slides along things at an angle, and stops and stands naturally when walking straight in.
- **Feel:** starts, stops and turns are quick, arcade style. Fine-tuning continues over time.

## Repeatable runs

The same seed, number of people and player input give exactly the same run on any device. Nobody's behavior depends on graphics options, frame rate, or whether they're on screen. A link with a seed means 100 people everywhere, unless it says otherwise. Blinks, glances and the exact words in a bubble may vary.
