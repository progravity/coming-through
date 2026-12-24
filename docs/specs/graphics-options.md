# Coming Through! - Graphics Options Spec

Last updated: 2026-12-24

Players can turn graphics features on, off or down from a menu in the game. They're called options because "setting" already means the kind of place a run happens in.

## The options

The game picks a preset for the device, and the player can choose another or change any single option. Changing one switches the preset to Custom.

| Option | Choices | Low | Medium | High |
| --- | --- | --- | --- | --- |
| Shadows | Off, Simple, Full | Simple | Full | Full |
| Sharpness | Automatic, 1×, 1.5×, 2× | 1× | Up to 1.5× | Up to 2× |
| People detail | Low, Medium, High | Low | Medium | High |
| Scenery | Reduced, Full | Reduced | Full | Full |
| Surface detail | Standard, Fine | Standard | Fine | Fine |
| Outlines | Off, On | Off | Off | Off |
| Camera shake | Off, On | On | On | On |
| Show frame rate | Off, On | Off | Off | Off |

Preset values are starting targets.

- **Shadows:** Simple puts a soft shadow under each person. Full casts real ones near the player and simple ones farther away.
- **Sharpness:** Automatic lowers it a step at a time if the game stays under 50 frames a second.
- **People detail:** how close someone must be before they're drawn with more detail.
- **Scenery:** Reduced leaves out the most distant rides and trees, and stops the rides moving.
- **Surface detail:** the resolution of painted surfaces such as brick and planks.
- **Camera shake:** starts off if the device asks for reduced motion.

## Rules

- **Options never change the run.** The same seed plays the same way at every choice, so scores stay comparable.
- **Fading people who block the view isn't an option,** because it affects play.
- **Changes show immediately,** with the game visible behind the menu. Surface detail may take a moment to rebuild.
- **Choices are saved on the device,** since a phone and a computer need different ones.
- **One button returns everything to Automatic.**
- **The menu opens from the start screen and the pause menu,** and works by keyboard and touch.

## Open question

**Crowd size** starts as the demo's: 60 people on phones and 100 on computers. A bigger crowd is also a harder game, so I recommend keeping it out of this menu and deciding it with difficulty later.
