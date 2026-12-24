# Crowd Cast

The demo that sets how Coming Through! looks and plays. This is a reference copy: nothing here ships with the game.

- `index.html` is the finished demo in one file. Open it in a browser to see it (it loads Three.js and a font from the web).
- `src/` is the source it's built from. `python3 build.py`, run inside `src/`, writes `src/index.html`.

The files in `src/` share one scope and are joined in the order `build.py` lists. `play.js` goes inside `main.js` at `/*PLAY*/`, and the five `p*.js` places files (`pkit`, `pfix`, `pbuild`, `pfar`, `pworld`) are wrapped together as `Places`.

| Files | What they do |
| --- | --- |
| `core`, `look`, `paint` | Math helpers, cel shading, painted textures |
| `body`, `head`, `clothes`, `people` | Building a person, and rolling who they are |
| `motion`, `motion2`, `gesture` | Walking styles, movement, gestures |
| `lod` | Simpler versions of a person for distance |
| `pkit`, `pfix`, `pbuild`, `pfar`, `pworld` | Building the park, its objects and its layout |
| `main` | The page, the views, the crowd's behavior, the benchmark |
| `play` | The player, collisions, camera, speech bubbles, input |

Works with Three.js 0.170 and 0.185. Adding `?test=1` to the address stops the animation loop and exposes `window.D` for scripted checks.
