# Contested Ground

*An algorithmic philosophy for the Chess-Boxing arena ground*

Contested Ground is about a border that two worlds keep pushing back and forth. Neither side draws it. It appears where two forces cancel. The work starts from one scalar field, called vitality. It is positive where life holds and negative where blight has taken over. The picture is only the visible trace of that number. The front is not a line someone placed. It is the zero contour of a field that has to stay fair: every value at a point is the exact negative of the value at its 180 degree rotation. Whatever the forest wins in one place, the ember country wins at the mirrored place. Fairness is built into the mathematics, not added afterwards by inspecting the image, and getting that antisymmetry to read as organic took a meticulously crafted algorithm.

The field is layered, domain-warped noise laid over a diagonal pull from the forest base to the ember base. The warp turns a straight diagonal into a coastline: peninsulas of meadow push into ash, and tongues of scorch reach into the grass. A hyperbolic tangent sets how hard the border is. At low sharpness the two worlds blur into a long sick twilight of dry hay and soil. At high sharpness they meet like a frost line. Every constant in this chain, including warp reach, octave falloff and the steepness of the tanh, was tuned through painstaking iteration. A small change gives a different war.

The color is a ramp, not a palette pick. Deep forest gives way to moss, then olive, then sun-dried hay, then soil, then charred gray, then ash. Distance from the front decides where each point falls on the ramp, so the ground reads like a map of exposure: the closer to the fight, the drier and paler the grass. Because this is ground and ground ranks last in the readability hierarchy, every stop is held in a low, quiet value band. Below the zero line, ridged noise opens thin veins of ember. They glow only in the transition band, where things are still burning. Deep in the blight nothing is left to burn.

Then the brush arrives. Thousands of short strokes are seeded and each one follows the field. Near the front it travels along the iso-lines, so the border is painted in parallel bands, the way a painter traces a shoreline. Deep inside a territory the gradient fades and a slow flow field takes over: grass sweeping in the wind, cinders settling. Each stroke takes its color from the ground under it with a small jitter of value, so the surface builds up like hand-laid paint, not filled pixels. In the study the accumulation is animated, because the process is the piece. In the game the same painting is baked once into a cache and blitted.

Last comes the drift. Ash crosses the border: gray flecks are scattered into the meadow with a density that falls off exponentially with distance from the front, all leaning on the same wind toward the forest corner. A few sparks stay alive on the burning side. Under everything is an older order, a faint warped lattice of light and dark squares, sixteen by eight, with a dark square in the near-left corner, that most viewers will never notice. The algorithm should feel like the product of deep computational expertise and patient refinement. Each seed is a new battlefield, and every one of them is fair.

## What the study adds for the game

| Need | How the study serves it |
|---|---|
| 1600 x 800 | Canvas is exactly the arena size; the viewer scales it to fit |
| Palette | Ramp stops are `types/palette.ts` tokens, dimmed into the ground value band ([README 3 and 6](../README.md)); no other hues except the faint ember vein |
| Exact 180 degree fairness | `v(p) = -v(rot180 p)` by construction; the viewer reports `max abs(v(p) + v(rot p))` and the earthy/blight area split (50.0% / 50.0%) |
| Real layout | The "Show real COVERS rects" toggle overlays a snapshot of `types/arena.ts` (re-copy the `HALF` array if the layout changes) |
| Buried board | 16 x 8 lattice kept at 0.04 by default, at most a few levels of value; DESIGN section 7 says no visible grid |
| Handoff | The game mock (`/?target=arena`) re-implements the same field, ramp and strokes in plain canvas 2D with a seeded PRNG; p5 is used only in this standalone file |

Open `arena-ground.html` directly in a browser (p5 loads from a CDN). Seed buttons walk through battlefields, sliders retune the front, and "Download PNG" saves the current ground.
