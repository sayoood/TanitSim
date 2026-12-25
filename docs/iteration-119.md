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
| Beyond the film | `plan.py`, `extend.py`, `reground.py` | invented places, joined with the filmed ones |
| Changeable | `cut.py`, `styles.py`, `shell.py`, `solids.py`, `net.mjs` | clean road below parked cars, looks, solid surface, lanes |
| Page | `pack.py`, `scene.py`, `extra.py`, `plates.mjs`, `detail.py` | files in `public/real/<clip>/` |
| Proof | `bench.py`, `baseline.py`, `side.py`, `measure.py`, `facts.py` | all numbers of paper and report |
| Data | `data.mjs`, `dataq.py`, `data-plan.json` | pictures, labels, quality marks |

In the page: `src/real-world.js` (replay, taking over, changes), `src/real-view.js` (looks, light, weather), `src/real-detail.js` (fine structure), `src/real-ui.js` (panel).

## What we learned on the way

- **Distance must count until the last training step.** Otherwise the points slide in depth. The picture still looks right from the filmed place, but fences become wavy one metre beside it.
- **Measure the camera places again during the training.** A few millimetres and hundredths of a degree make the difference between soft and sharp.
- **More points did not bring back brick and asphalt.** Splitting the picture into points and missing part did.
- **The camera is the best ruler for the road.** Its height over the road is constant. Distances from a network are wrong on dark, wet road.
- **Thin road points let the view pass.** The distance read from them is up to 40 % too large. The measured road surface must decide there.
- **The edge of the bonnet is not straight.** A straight cut left a step in the colour of the road. The fade now follows the real edge.
- **Fog was counted twice on car glass**, so white cars had bright windows. Corrected in `src/cars.js` for all places.
- **One graphics card, several projects.** Two trainings at the same time stopped each other for lack of memory. All sessions on this computer now take a common lock file first.

## Privacy

The videos show real people and number plates. Plates and faces are blurred before any training. The videos, the worlds made from them and the pictures of them stay on this computer and are not in the public repository. See [repository.md](repository.md).
