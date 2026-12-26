# Coming Through! - People Spec

Last updated: 2026-12-25

Every person, the player included, is generated from a recipe: a body, a face, hair, an outfit and a walk, all chosen from the run's seed. The same recipe always gives the same person. Any body can wear any outfit made for it, so new clothes work on everyone without extra files.

## Bodies

There are ten adult body types, from about 1.62 to 1.86 m tall. Build matches the Setting Spec's average and heavy-set shares.

| Body type | Sex | Build |
| --- | --- | --- |
| Lean, Average, Athletic | Male | Average |
| Stocky, Big | Male | Heavy-set |
| Petite, Slender, Sporty, Curvy | Female | Average |
| Plus | Female | Heavy-set |

- **Skin tones:** eight, named only by lightness.
- **Faces:** each is different in shape, features and age. Older adults have older faces and usually gray hair.
- **Children and elders:** not included yet. They need bodies of their own, not resized adults.

## Hair, clothing and items

| Part | Choices |
| --- | --- |
| Hair | Buzz, crop, quiff, side part, messy, curls, bald, pixie, bob, long, wavy, ponytail, bun, afro |
| Beard | None, short, big, goatee, moustache, stubble |
| Top | T-shirt, V-neck, polo, button-up, tucked shirt, long sleeve, sweater, tank top, dress |
| Layer | None, hoodie, open shirt, denim jacket, bomber, blazer, puffer vest |
| Bottoms | Slim jeans, straight jeans, chinos, joggers, leggings, capris, shorts, cargo shorts, A-line, pleated and long skirts |
| Shoes | Sneakers, high-tops, boots, loafers |
| Hat | None, cap, beanie, sun hat |
| Glasses | None, round, square, sunglasses |
| Bag | None, backpack, crossbody, waist pack |
| Held | Phone |

- **Outfits are picked as whole looks,** so the pieces go together. A setting chooses which looks it prefers or leaves out.
- **Colors come from small matched palettes,** with patterns limited to the garments they suit.
- **Groups never contain two people of the same design.**

## Movement

Movement is calculated, not played back from clips. That's what lets people stop, turn and be bumped at any moment.

- **Feet stay planted.** A foot on the ground doesn't slide, and each step lands where the body is going to be.
- **Everyone walks a little differently.** There are twelve walking styles, such as brisk, ambling, bouncy and head-down, from 0.86 to 1.55 m/s, with small personal differences on top.
- **No one is seen starting up.** People are already in mid-walk, or standing naturally, when they first appear.
- **Blocked people stop or slide.** Legs never keep walking against something solid.
- **Gestures:** hands on hips, hands in pockets, using a phone, taking a photo, holding bag straps, checking a watch, shading eyes, pointing, talking, and three reactions to being bumped.
- **Running** is still to be designed. The first attempt, in the demo, was rejected because it looked like tiptoeing.

## Detail and limits

| Level | Triangles | Used when a person is this tall on screen | Movement updated |
| --- | --- | --- | --- |
| 1 | About 18,700 | Over 520 pixels, and always for the player | Every frame |
| 2 | 6,500 | 210–520 pixels | Up to 70 times a second |
| 3 | 2,300 | 95–210 pixels | About 32 times a second |
| 4 | 850 | Under 95 pixels | About 21 times a second |

- One texture per design: 512×512 in the game, the player included, and 1024×1024 for close-ups in the labs. One draw per person.
- **Loading:** the game should be ready to play within 3 seconds on a computer and 10 on a phone.
- 36 designs are generated for each run, from its seed, and reused through the crowd.
- People off screen aren't posed or drawn, but they keep moving through the park.

These limits are starting targets, to be settled on a phone.

## Open questions

- **Choosing your own character.** The player is one fixed character for now. The People lab's Wardrobe already does most of what choosing would need.
- **Staff:** what the park uniform looks like, and where staff stand.
