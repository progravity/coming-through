# Coming Through! - Art Style Spec

Last updated: 2026-12-24

Everything in the game is built by its own code, in the look of the Crowd Cast demo. There are no model files, no image files and no Meshy.

This set replaces the specs written for Meshy models:

| New spec | Replaces |
| --- | --- |
| [Art Style](art-style.md) | Art Style Spec |
| [People](people.md) | Person Model Spec, and the worn and carried parts of the Item Model Spec |
| [Places](places.md) | Nothing; places never had a spec |
| [Crowd](crowd.md) | Nothing; behavior was still to be written |
| [Graphics Options](graphics-options.md) | Nothing; this is new |

The [Setting Spec](setting.md) stays. Its rules still hold, but where it says "model" it will need to say "person" or "outfit".

## The look

Cartoony and believable: rounded shapes, bright flat colors and crisp cel shading, with painted detail where it adds character.

| Decision | Value |
| --- | --- |
| Source | Shapes, colors and textures all generated in code |
| Shading | Three flat bands: shade, lit and bright, with sharp edges between them |
| Light | One warm sun and cool fill light, so shade leans purple-blue, never gray or black |
| Rim light | A thin bright edge on people, so they stand out in a crowd |
| Shadows | Cast on the ground and on other things; the player can change this in Graphics Options |
| Outlines | Off by default; available in Graphics Options |
| Patterns | Allowed: stripes, plaid, florals and shirt graphics; brick, planks and shingles |
| Shape | Soft, rounded and slightly simplified, with real-world proportions |
| Faces | Painted like an illustration, with brows, eyes that blink, nose and mouth |
| Sky and distance | Bright daytime sky, and distant things fade gently into it |

## Rules

- **No words in the park.** Signs, menus and shopfronts use pictures and symbols. Speech bubbles and the game's own menus are the exceptions.
- **Original designs only.** No real brands, characters or park attractions.
- **People stand out from places.** Buildings and scenery never compete with the crowd for attention.
- **One style for everything.** People, buildings, objects and scenery share the same light and shading steps.
- **Readable before detailed.** Detail that can't be seen from the player's camera isn't built.

## Reference

The Crowd Cast demo is the reference for how things should look. Its source is in `docs/reference/crowd-cast/`. Until the game matches the demo, the demo wins wherever the two disagree. After that, this spec does.
