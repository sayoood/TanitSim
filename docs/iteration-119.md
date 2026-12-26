# Real drives: a phone video becomes a street you can drive in, leave and change

Build 0.119. For the other agent: this page says what is new, how it works, what was measured, and what does not work yet. The step-by-step guide for a new drive is in [real/README.md](../real/README.md).

## What is new

1. **Two real drives are places in TaniWorld**: a village street (38 s, 474 m) and a city street (46 s, 395 m). Open them like any other place. The page starts with the exact replay.
2. **Take the wheel** at any moment, by hand or with the pilot. The car leaves the filmed way, the filmed road users go on and react.
3. **The world goes on beyond the film**: side street, straight on after the crossing. These parts are invented in the same style, until the world ends.
4. **Change the drive**: weather and light, vehicles, people, cones, trucks, traffic lights, or one number for a complete variation.
5. **Fine structure from the film**: brick, plaster, asphalt and fences look like the film, because the page brings back what the 3D points miss.
6. **Virtual camera data**: eight cameras with exact labels and a measured quality for every picture, for the original and for changed drives.
7. **A scientific paper** with comparison methods that we ran on the same pictures (kept private until the owner releases it).

## How it works, in short

| Step | Program | What comes out |
|---|---|---|
| Outlines, path, metres, horizon | `real/track.py`, `sfm.py`, `repair.py`, `level.py`, `place.py` | camera path with true scale and vertical |
| Private data | `private.py` | plates and faces unreadable, before anything is learned |
| Distances, road, road users | `depth.py`, `tune.py`, `ground.py`, `settle.py`, `motion.py`, `objects.py` | measured street and movements |
| Street and road users | `train.py`, `actors.py` | 3D Gaussians |
| Beyond the film | `plan.py`, `grow.py` + `growgl.py` | invented places, view by view, joined with the filmed ones |
| Changeable | `cut.py`, `styles.py`, `shell.py`, `solids.py`, `net.mjs` | clean road below parked cars, looks, solid surface, lanes |
| Page | `pack.py`, `scene.py`, `extra.py`, `plates.mjs`, `detail.py` | files in `public/real/<clip>/` |
| Proof | `bench.py`, `baseline.py`, `side.py`, `measure.py`, `facts.py` | all numbers of paper and report |
| Data | `data.mjs`, `dataq.py`, `data-plan.json` | pictures, labels, quality marks |

In the page: `src/real-world.js` (replay, taking over, changes), `src/real-view.js` (looks, light, weather), `src/real-detail.js` (fine structure), `src/real-ui.js` (panel).

## What we learned on the way

- **Distance must count until the last training step.** Otherwise the points slide in depth. The picture still looks right from the filmed place, but fences become wavy one metre beside it.
- **Measure the camera places again during the training.** A few millimetres and hundredths of a degree make the difference between soft and sharp.
- **More points did not bring back brick and asphalt.** Splitting the picture into points and missing part did.
- **Points beside the lens smear over the whole picture.** The usual drawing method treats every point as small and near the middle of the picture. A point 20 cm in front of the lens plane and 20 m to the side then covers everything with grey. On the filmed way the training hides this, but a view turned by 40° was full of fog. All programs now leave out points whose centre lies far outside the picture, as the page does.
- **A picture model must not choose the camera.** Our first extension (`extend.py`) let the model repaint whole views, with a film picture as the pattern. It turned views to the side back into a road that runs straight ahead. 133 such pictures contradicted each other, and the street became speckled and full of ghosts. Now (`grow.py`) known pixels are held in every painting step, so the view cannot move.
- **Tell the model where the road is.** Without a plan it paints a new road in every direction. A sketch in flat colours from the lane graph (road, pavement, garden) solves this. Hold it only in the first of six steps: two of four steps are too many, then the ground stays flat like the sketch.
- **Do not average two views that disagree.** Each point now has a side: a direction, an angle and a smallest distance from which it is drawn (5 bytes in `world.tsr`). A filmed point is only hidden where the film never was. So the filmed way does not change, whatever is invented around it.
- **View by view, not all at once.** Each new view already shows what the earlier ones added.
- **A white wall under a grey sky looks like sky.** A rule from colour and calm texture cut holes into white houses, and every later view tore there. Buildings are now found by name (Grounding DINO) and outlined (SAM 2.1); inside an outline nothing is sky (`real/houses.py`).
- **Sky in the film is not sky from everywhere.** Beside the filmed way an unseen house can stand in that direction. Sky counts as known only where a camera really looked through the air along this ray.
- **Repair the scraps instead of keeping them.** Small torn pieces of an earlier view, and small islands of badly seen road, are painted anew. Only solid areas are kept.
- **Ask the film before you ask the imagination.** The houses beside the road were filmed, only at a flat angle. As points they are smears from the side, so the picture model invented another street with lawns and a road where real houses stand. `film.py` places the film pictures in space with their measured distances and lets every pixel fetch its colour from the picture that saw it best. Now the real walls, windows and garden walls stand there, and the model only cleans them.
- **How free may the picture model be?** Of six steps the last four are free for walls (straight windows, clean edges, right building) and three for the ground (with four it turned paving into asphalt). With five it ignores the film.
- **Fill gaps from their own kind.** Holes in the road take their colour from road, holes in walls from walls. A soft border that mixed in the sky behind gave bright outlines in the road.
- **"Known" is not the same as "sharp".** A wall that many film pictures saw can still be a blur of points from the side. `grow.py` now compares the fine detail of both and takes the film where it shows clearly more.
- **Test the input of a slow step on its own.** What the painter gets can be looked at in a minute on the processor; every wrong mask found there saves an hour on the graphics card.
- **Adam moves points that nobody watches.** Its momentum and every term such as "keep points small" also act on points that the current picture does not see. After ten short trainings the start of the street had crumbled into dots, while the loss of the current views looked fine. `growgl.py` now moves only the points that a step sees, and `film_worst` is checked after every part.
- **Compare the world with its own templates.** The painted views looked perfect, the world had holes there, because later views hide points of earlier ones. `mend` looks at the world from every finished view and adds what is missing for that side; `thin` drops what fills less than about half a pixel in every picture. 75 views: median 20.8 dB before, 26.8 dB after, with 2.9 million points. These are the same painted views the points were fitted to, so the number says how well the world keeps its templates, not how it looks from new places.
- **Beyond the film the road needs a plan, not a prompt.** With an empty grey area in front of it, the picture model put grass islands into the road, and every next view copied them. Three causes: road points of earlier views were thrown away (seen flat from far away, a few centimetres count as "in front of the film"); points were stretched along fixed axes instead of along the view, which left gaps; and nothing in the input showed the kerb. Now the road is never "in front", the long side of a point follows the view, and road, pavement and kerb are drawn from the ground plan before painting.
- **Hand pictures on, not points.** Beyond the film every view was built on the points of the views before it, and their coarse drawing became smears that the picture model kept. `film.py` now treats finished painted views like film pictures: a new view fetches houses and road from them in full sharpness. The same fence, house and lamp now stay the same over many views. Two rules belong to it: nothing invented may stand on the road, and large points close to the camera are no obstacle in front of it.
- **Test with the same input as the real run.** A quick test without the distances of the points looked right, the real run did not.
- **The world ends before the invention contradicts the film.** At the end of the drive the film looks far down the next street. Houses invented there stand where the film saw through, so the limits remove them and they look torn. The road beyond the film is therefore only as long as the near part holds; views further on are left out (`-skip`), while the ground plan (`lanes-plan.json`) still reaches further.
- **Shapes first, then the picture.** For streets beyond the film the order "invent a picture, then measure its distances" gives smeared houses. A test turned it round: simple 3D houses, painted as a photograph by a picture model, and the picture laid back onto the shapes. Points then fit to the cameras in 79 % of all matches at 6 m (local method 56 %, the same picture model without shapes 18 %). The picture model must not get a street photograph as style for the road: it copies the road and the reflections of the windscreen.
- **One view without fixed points vanished.** Its distances were fitted to a factor of 20,000. The fit now starts wide, becomes narrow, and falls back to the plain median.
- **A median hid a real fault.** "The filmed way stays the same: 43 dB" was the middle over the whole drive, while only its first part had new points yet. When the new points reached the middle, it fell to 28 dB: they lay on the same walls as the filmed points and blurred them. Now an imagined point on a surface that the film shows well is hidden from the film's directions (rule 3 in `growgl.py`), `clear` checks this again after each fit, and `film` prints the values along the drive and not only the middle.
- **A pattern on the road came from the car, not from the picture model.** The loudspeaker grille of the dashboard is reflected in the windscreen as a field of small dots. The median over the drive cannot find it, because it trembles by a few pixels. In the spectrum of a small window the dots are single high peaks and asphalt is not, so `dots.py` cuts these peaks. Lane lines and kerbs are left out. Look at the source pictures with strong contrast before blaming a later step.
- **A filmed point seen from the wrong side is a grey veil.** More than 37 degrees beside every film picture that saw it, a filmed point is now switched off. Before, these smears lay over the new parts.
- **Compare the sketch with the film.** A light sketch colour for the pavement gave beige paving and snow, but the real one is dark asphalt behind a granite kerb. Colours, texts and the final tone now follow the median of the film, and the kerb is a line of its own in the sketch.
- **Give a broken value a guard.** A loop variable had overwritten the map of known places; every blurry spot then counted as clear. `growgl.py` now stops when this map leaves the range 0 to 1.
- **Looks need pictures from the side streets as well.** With film pictures only, a side street at night was just tinted. 36 painted views per look are now part of the learning (`styles.py ... extra=g`).
- **Who is covered is farther away.** A pickup behind a white car was placed in front of it, because only a part of its outline was visible. The fit of all road users now knows this order, and a hidden edge still says "at least up to here".
- **Watch the first and the last pictures of a road user.** An oncoming car is cut by the picture border when it passes. The old fit had no rule for smooth motion there and threw the car 10 m back in the last picture. The hardest jump was 1881 m/s² in the village and 6019 m/s² in the city; it is now 16 and 18 m/s².
- **A new street is best made from the filmed street.** `quilt.py` + `cpp/street.cpp` sew new side streets from real 3D pieces of the filmed one (left and right side, way there and way back). The shapes are fixed before anything is painted.
- **The film can paint places it never saw.** Every line of sight in a new street is carried back to the filmed street, and the film pixel found there is used (`photo.py`, C++ `street_photo`). No network, no cost, no drift. On the way into the street its pictures are as close to the real film as those of Nano Banana (kernel distance 39 against 37, points alone 62). On the way back the film never looked, and there Nano Banana is clearly better (40 against 68). Real pixels where they exist and Nano Banana elsewhere is the best of all (25 to 28).
- **A picture model can move the whole picture without telling.** Nano Banana shifted 6 of 23 street pictures, 15 of 48 repainted looks and 6 of 8 repaired pictures by 90 to 200 pixels. Nobody sees it in the single picture, but the 3D world tears. `fit2d.py` measures every output against its input and moves it back.
- **All film pictures need one tone.** The phone changes brightness and colour all the time. Without a common tone, pixels from different pictures make patches.
- **A world learned from 23 pictures is good in 23 places.** Halfway between them it was full of needles. The finished pictures are now used as a new film: `viewdepth.py` and `fitdepth.py` measure their distances (ruler: the road and details seen in two pictures), `bend.py` corrects small shifts, `dense.py` draws an agreeing picture every 2.5 m, `fitstreet.py` learns the world from these.
- **Every place needs one owner.** Two finished pictures of the same wall differ a little. The owner is the picture that shows the place from the most suitable distance, whoever looks at it. A surface counts only when no better owner looks through it.
- **The obvious ruler was the wrong one.** Using the quilted 3D points to correct the distances of the finished pictures made the prediction of left-out pictures worse (20 % instead of 26 % of the blocks within 2 pixels). Details found in two pictures are the better ruler. Tested, then left out.
- **Gates.** The film saw the mouth of a side street from outside. These points hang like a curtain inside the new street. A gate switches between the filmed and the new points (`gates.py`), so the filmed drive does not change.
- **The bonnet is a mirror.** It showed the plate of the car in front upside down, readable. The bonnet area is now blurred in all pictures (`bonnet.py`). The plate finder needed a second round as well (`private2.py`). Look for private data also in reflections.
- **The camera is the best ruler for the road.** Its height over the road is constant. Distances from a network are wrong on dark, wet road.
- **Thin road points let the view pass.** The distance read from them is up to 40 % too large. The measured road surface must decide there.
- **The edge of the bonnet is not straight.** A straight cut left a step in the colour of the road. The fade now follows the real edge.
- **Fog was counted twice on car glass**, so white cars had bright windows. Corrected in `src/cars.js` for all places.
- **One graphics card, several projects.** Two trainings at the same time stopped each other for lack of memory. All sessions on this computer now take a common lock file first.

## Privacy

The videos show real people and number plates. Plates and faces are blurred before any training. The videos, the worlds made from them and the pictures of them stay on this computer and are not in the public repository. See [repository.md](repository.md).
