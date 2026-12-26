# Coming Through! - Graphics Options Spec

Last updated: 2026-12-26

Players can turn graphics features on, off or down from a menu in the game. They're called options, never settings.

## The options

The game starts on **Automatic**, which shows everything at full quality and lowers only sharpness when a device can't keep up. The player can pick another preset or change any single option. Changing one switches the preset to Custom.

| Option | Choices | Automatic | Low | Medium | High |
| --- | --- | --- | --- | --- | --- |
| Shadows | Off, Simple, Full | Full | Simple | Full | Full |
| Sharpness | Automatic, 1×, 1.5×, 2× | Automatic | 1× | 1.5× | 2× |
| People detail | Low, Medium, High | High | Low | Medium | High |
| Scenery | Reduced, Full | Full | Reduced | Full | Full |
| Surface detail | Standard, Fine | Standard on phones, Fine on computers | Standard | Fine | Fine |
| Outlines | Off, On | Off | Off | Off | Off |

Low and Medium are starting targets, to be settled on a phone.

- **Shadows:** Full puts shaped shadows near the player and soft ones farther away. Simple gives every person a soft shadow; buildings and objects keep theirs. Off removes all of them.
- **Sharpness:** Automatic starts at the screen's own sharpness, up to 2×, and lowers it a step at a time if the game stays under 50 frames a second. Choices sharper than the screen aren't offered.
- **People detail:** how close someone must be before they're drawn with more detail. High is what Automatic uses.
- **Scenery:** Reduced leaves out the most distant rides and trees, and stops the rides moving.
- **Surface detail:** the resolution of painted surfaces such as brick and planks.
- **Outlines:** a dark line around people.

Two more options aren't part of any preset, so changing them doesn't switch it to Custom:

- **Camera shake:** On or Off. It starts on, unless the device asks for reduced motion.
- **Show frame rate:** On or Off. It starts off.

## Rules

- **Options never change the run.** The same seed plays the same way at every choice, so scores stay comparable.
- **Fading people who block the view isn't an option,** because it affects play.
- **Changes show immediately,** with the game visible behind the menu. Surface detail may take a moment to rebuild.
- **The menu also shows the run's seed,** with a button that copies a link to that run.
- **Choices are saved on the device,** since a phone and a computer need different ones.
- **One button resets everything,** including camera shake and the frame rate display.
- **The menu opens with Esc or a small button on the screen,** and pauses the game while it's open. It works by keyboard and by touch.

## Crowd size

**Crowd size isn't a graphics option.** A bigger crowd is a harder game, so difficulty sets it, the same on every device (see the [Gameplay Spec](gameplay.md)). Until difficulty is built, it's 60 people on phones and 100 on computers, or 100 everywhere for a link with a seed.
