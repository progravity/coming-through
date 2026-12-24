# Coming Through! - Places Spec

Last updated: 2026-12-24

Everything that isn't a person is generated in code from a small set of shapes and painted surfaces. It keeps the game's three categories.

| Category | Where | Included |
| --- | --- | --- |
| Fixtures | On the path | Bench, lamppost, trash can, planter, signpost, park map, railing, café table, drinking fountain, and seven carts: ice cream, cotton candy, popcorn, hot dog, drinks, balloons, pinwheels |
| Buildings | Beside the path | Candy, souvenir, toy, clothes and drinks shops; burger place, pizzeria, taco place, noodle house, salad garden |
| Scenery | Background | Carousel, Ferris wheel, roller coaster, swing ride, drop tower, big top, hot air balloon; shade trees, pines, blossom trees, bushes, flower beds, hills, clouds |

## How each kind is built

- **Buildings:** shops are 7 m wide and restaurants 8.5 m. Each has its own colors, roof shape and rooftop symbol, so it can be recognized without words.
- **Restaurants have patios** with tables, open for the player to walk onto.
- **Moving parts:** rides turn, balloons bob and pinwheels spin.
- **Real-world logic:** wheels roll the way a cart is pulled, doors are reachable, and nothing floats or cuts through itself.

## Placement

The park starts as the demo's layout: one 120 m stretch that repeats, placed along the game's path. Later layouts, made from a run's seed, follow the same rules in this order.

1. Buildings and carts are placed first.
2. Each doorway is kept clear.
3. Lampposts come next, clear of awnings and cart canopies.
4. Signs, maps, fountains, benches, trash cans and planters fill the remaining spots.

- **Each object claims its own stretch of the path's edge.** If a spot is taken, the object moves to the nearest free one, or is left out.
- **No two objects may touch,** apart from railings that share a post, and foliage. An automated test checks the real shapes.
- **Every edge is closed** by a building, a patio or a railing, so there are no invisible walls.
- **Every solid object has a collision shape** that matches what the player sees. No gap is left where someone could get stuck.

## Detail and limits

- Each object has a full version up close and a simpler one for distance and shadows.
- Objects share one set of painted surfaces, and nearby objects are drawn together in 20 m stretches.
- The whole view, with 100 people, stays under about 850,000 triangles on a computer. The phone limit is to be settled by testing.

## Open questions

- **What the player can do at shops and carts.** Nothing, to begin with, as in the demo.
- **How many different buildings a run needs** before the repeats are noticeable.
