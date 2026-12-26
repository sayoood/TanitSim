# Which techniques of late 2026 help the filmed streets?

Two reports about graphics made by AI models (December 2026) were read for ideas that fit our task: turning a drive filmed by one phone into a street that can be
driven, changed and measured. Rule: a technique is taken only when it brings a measured gain and does not weaken what already works here.

What we keep, because nothing in the reports replaces it: camera places and distances measured from the film, points trained on the film, the film's own fine
structure laid over them, one owner per place, a closed loop with pilot and traffic, honest numbers.

## Taken and built

| Idea in the reports | What we made of it | Gain (village) |
|---|---|---|
| Path tracer in C++ that bakes sunlight (browser demo "Afterlight") | `real/cpp/light.cpp`, `real/light.py`: sun, sky and three rounds of bounced light on the measured surface. The film was made under a closed cloud, so its colours are nearly free of shadows: divide by the cloud light, multiply by the light of any sun. | First real shadows of filmed houses and trees. 5.4 million triangles: tree of boxes 5 s, light of the street 25 s, 6 million points 25 s, all on the processor |
| Sky from the physics of light scattering | `lightlib.air`: colour of sky and sun come from one model, so they fit together at every height of the sun | No sky pictures needed |
| Surface from pictures (pose, distance, then mesh) | `real/cpp/fuse.cpp`, `real/solid.py`: the distances of 381 film pictures and 115 pictures of new streets are fused; flat viewing angles are corrected | Error against 118,695 triangulated points: 18.2 -> 10.4 cm (median); within 10 cm: 28 -> 49 %. Smears above the lanes: 172,895 -> 12,961 |
| Light stored in the points (idea of a light cache in 3D Gaussians) | Each point stores the turn of its surface, how much sky it sees and the light it got under the cloud (4 bytes). `src/real-light.js` draws these next to the filmed picture and changes the light of every pixel in one pass. | The sun can be moved with a slider. Filmed, moving and added cars throw shadows on the filmed road. A first version changed the colour of the points instead: shadows were blurry, because road points are large |
| Sharp edges for flat walls | `real/cpp/flat.cpp`: known filter for face normals (Zheng 2011), then the corners follow (Sun 2007). Used for the light only | Calm walls and straight shadows; costs 1 cm of accuracy (10.4 -> 11.4 cm) |
| Paint once, use everywhere: looks as rules instead of new pictures | `real/lookfield.py`: 36 painted pictures per look are turned into a colour rule of 12 numbers per half metre of street, in closed form. The page applies the rule to the sharp film pixel, so no edge can move | On painted pictures left out, night: 20.3 -> 17.5 of 255 against one rule for the whole street; evening 12.2 -> 9.3. 48 MB for six looks (before: 144 MB of colours, and softer) |
| Contrast after averaging | Rules from averages are always too flat (the page had about 80 % of the painted contrast). Each rule is turned up around the mean colour of its place until the contrast fits | Perceptual error (LPIPS) on pictures left out: evening .133 -> .129, night .279 -> .246, rain .194 -> .183, snow .382 -> .365 |
| Lamps found in pictures | `real/lamps.py`: bright spots in the painted night are followed through the film; the track gives the place of the lamp in space. Lit windows are put onto the points | 12 street lamps, median error of the tracks 0.4 to 2.4 pixels |
| C++ to WebAssembly with SIMD | `real/cpp/order.cpp`: order of all points for the page | 6.0 million points in 29 to 67 ms instead of 245 to 329 ms; all points stay in the page |
| A program that rides through the whole city and finds faults | `real/robot.mjs`: stands in every lane every 8 m, looks in four directions, finds holes, wrong road heights, steps | see `docs/iteration-119.md` |
| One strong painter as teacher, a cheap one for the many pictures | `real/looknet.py`: a small network learns looks from the painted pairs of one street and carries them to another; it can change colours but cannot move an edge | runs here, nothing is sent away; numbers in `docs/iteration-119.md` |

## Looked at and left out

| Idea | Why not |
|---|---|
| WebGPU / TSL instead of WebGL 2 | A second renderer to maintain. The slow part was the order of the points; that now takes 29 to 67 ms in the background, away from the picture. |
| Unreal Engine 5.9 | Not installed, needs more than 100 GB, and the result would not run in a browser. |
| Hand-written assembler | The C++ compiler already uses the vector instructions of the processor; the time is lost waiting for memory. |
| Video models that repaint a rendered drive | They change signs, houses and number of cars from picture to picture. That breaks "same place, same shape", which training data needs. |
| Orbit video around an object, then a mesh | Good for single objects. A street is seen from one side only, and our distances are measured, not guessed. |
| Surface turns from a video network (NormalCrafter) | Large download; the turns follow from our fused distances. Its licence is not clear enough from what we found. |
| Map data for the real place | Possible (houses behind the first row, other streets), but it would connect the film to a place. Only with the owner's agreement. |
| Many agents at once | The work here is limited by one graphics card, not by the writing of code. |

"QuasiRay", named in the first report, could not be found; the idea of a light cache in Gaussians is described in GSCache (arXiv 2507.19718).

## Related work on changing the light
ROSGS (arXiv 2509.11275), R3GW (2603.02801), GaRe (2507.20512), OSDR-GS (IJCAI 2025) and LumiGauss (2408.04474) learn own colour and light from pictures taken under
changing light. UrbanIR (2306.09349) works from one video, SRUG (2605.24700) guides a generative model by shadows. Our case is simpler and we use that: a film under a
closed cloud already is almost the own colour of the street. What is missing is the shape that throws the shadow, and this we have measured.

## Limits
- The film sees houses from the street only. Backs of roofs are missing, so some shadows are a little too short.
- Thin things (wires, twigs, fence bars) are smaller than the 10 cm cells: they throw a soft or no shadow.
- Windows and wet places do not mirror the computed sun.
- The painted looks come from single pictures made by a paid picture service for the village; the city gets them from the small network that learned from the village.
- Lit windows are where the painter put them, not where somebody was at home.
- Real shadows of a film made in sunshine cannot be removed this way.
- The true direction of north was not used; the sun is put where the scene needs it.
