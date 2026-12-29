# Coming Through! - Crowd Spec

Last updated: 2026-12-28

The crowd is made of small groups of people who walk, talk, stop and react to being bumped. This spec covers what ordinary people do. The ones who take an interest in the player are in the [Archetypes Spec](archetypes.md).

## Groups and pauses

- **Group size:** 42% of groups are one person, 38% two, 13% three and 7% four. People in a group match pace, stay together and talk.
- **Walking:** each group keeps to its own part of the path, and stops every 16 to 48 seconds.
- **Stopping:** two times out of three, a group pulls over to the edge first. Otherwise it stops where it is.
- **Someone alone** pauses for 5 to 15 seconds to use a phone, look around, take a photo or rest.
- **A group** pauses for 9 to 26 seconds. About 70% face each other and chat. The rest look at a sight together or do their own thing.
- **Arriving:** nobody is placed inside a solid object.
- **Avoiding:** people see others about 3 m ahead and step around strangers, objects and paused groups.

## Archetypes

Most people are the ordinary walkers described above. The others, such as security and tour groups, notice the player and do something about it. They're in the [Archetypes Spec](archetypes.md), with what the game has to know about each person for that.

## Collisions

How hard a touch is follows from **the player's pace,** and how straight they hit. A glancing touch, beside the middle of the other person, counts one level lower. So walking with care is nearly safe, and running into someone never is.

|  | Brush | Bump | Collision |
| --- | --- | --- | --- |
| Player's pace | Walking, under 2.2 m/s | Jogging, 2.2–3.5 m/s | Running, over 3.5 m/s |
| Player | Slows a little | Drops to a walk | Is brought up short, then goes on at a walk after about 0.4 s |
| Other person | Glances over | Staggers, stops about 1.5 s, gestures | Staggers, turns to face the player, stops about 2.5 s |

The paces are starting targets. What each does to the things the player carries is in the [Gameplay Spec](gameplay.md).

- **Solid things** count the same as people, at the same paces.
- **Someone walking into the player** is a brush, unless their archetype says otherwise.
- **After any of these the two slip past each other.** The player is never pinned, and gets through a tight group at a walk.
- **Someone on a phone** is surprised, and often apologizes instead.
- **Their group** looks round to see what happened.
- **The player** staggers too, raises a hand if one is free, and usually says sorry.
- **The same person** can't be bumped again for 1.3 seconds.
- **Each person's weight** decides who gets moved more.

## Speech bubbles

Bubbles are short, friendly to all ages, and sit above the speaker's head.

| When | Examples |
| --- | --- |
| Brush | Oh! · Excuse me · Whoops |
| Bump | Hey! · Watch it! · Oof! · Careful! |
| Collision | Slow down! · Seriously?! · What the… |
| On a phone | Huh? · Oh, sorry! · My bad |
| Walking through a conversation | Um… · Excuse you |
| Only just missed | Whoa! · Easy! · Yikes! |
| Making way for the shout | Oh! · Sorry! · Go ahead! |
| The player's shout | Coming through! |
| The player | Sorry! · Oops, sorry! · Pardon me |

## Keeping the player visible

Anyone or anything between the camera and the player fades to a fine dot pattern and returns when it's out of the way. This is always on, because it affects play.

## Player movement

Speeds, momentum and the five stages are in the [Gameplay Spec](gameplay.md).

- **Obstacles:** the player slides along things at an angle, and stops and stands naturally when walking straight in.
- **Feel:** starts, stops and turns are quick, arcade style. Fine-tuning continues over time.

## Repeatable runs

The same seed, number of people and player input give exactly the same run on any device. Nobody's behavior depends on graphics options, frame rate, or whether they're on screen. A link with a seed means 100 people everywhere, unless it says otherwise. Blinks, glances and the exact words in a bubble may vary.
