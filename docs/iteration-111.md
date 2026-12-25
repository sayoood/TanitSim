# A second world, free physics, photographic people and cars, scenarios, sensors, learning

[Watch the video report](../evidence/TaniWorld-0111-report-1080p.mp4) · [Pictures of every area](realism111.html) · [Tests](../evidence/world111/tests.txt) · [All 58 NCAP runs](../evidence/world111/ncap.txt) · [Performance](../evidence/world111/performance.txt)

**Build 0.111.0 adds a second world on an OpenDRIVE road network, replaces the driving physics by a free rigid body, and adds 30 photographic pedestrians, walking robots, 17 new vehicles, a scenario editor, lidar and top-view sensors, data augmentation and a larger learning gym.** The first world and all its functions stay. Old recordings open as before.

## For the next developer

| Topic | Where | Notes |
|---|---|---|
| Free rigid body, tyres, impacts, dents | `body.js` | Used by both worlds. `ego.body` in every frame |
| First world with the free body | `loop-physics.js`, `loop-map.js` | `cfg.physics:'rigid'` (default in the page), absent = physics of 0.110 |
| Way back to the route after a crash | `way-out.js` | Samples arcs against a clearance grid |
| Tyre marks, smoke, dust | `tyre-marks.js` | Picture only, not in label maps |
| Visible dents | `crumple.js` | Reads `a.damage.dents` |
| Second world: roads | `net.js`, `net-world.js`, `site-map.js` | Roads come from OpenDRIVE text (`xodr.js`) |
| Second world: simulation | `site.js`, `traffic.js` | Lanes, signals, right of way, lane changes, walkers |
| Areas, houses, furniture | `decor.js`, `site-props.js`, `site-signs.js`, `signage.js`, `backdrop.js`, `nature*.js`, `street-kit.js` | Placement is seeded |
| Parking on the street and in bays | `kerb-park.js` | Geometric plan, else hybrid A* |
| Race, drift and trail pilots | `race.js`, `offroad.js` | `sim.site.pilot = 'race' / 'drift' / 'trail'` |
| Scenarios | `story.js`, `osc.js`, `xodr.js`, `ncap.js`, `scenario-ui.js`, `studio.js` | [notes](notes-111/scenario.md) |
| Lidar and top view | `lidar*.js`, `surround*.js`, `sensor-panel.js` | [notes](notes-111/sensors.md) |
| People | `people.js`, `people-cast.js`, `carry.js`, `riders.js` | [notes](notes-111/people.md), [riders](notes-111/moto.md) |
| Robots | `robots.js` | [notes](notes-111/robots.md) |
| Cars | `cars.js`, `cars-catalog.js`, `traffic-view.js` | [notes](notes-111/cars.md). `tools/cars111-wheels.mjs` checks wheels, stance and lamps of a new model |
| Augmentation | `augment*.js` | [notes](notes-111/augment.md) |
| Learning | `rl-*.js`, `tanitrl.py`, `policy-*.js` | [notes](notes-111/rl.md) |

- Starts 0 to 24 are the first world and keep their numbers. Starts 25 to 33 are the second world: Little Germany, Little America, Little China, Ring Motorway, Service Area, NCAP City, Tanit Ring, Off-road Park, My Map.
- The second world lies around x 0, z −9000. Do not test for a world by coordinates. Use `sim.site`.
- `sim.pilot(sim)` works in both worlds. After an impact `wayOut` takes over until the car is back on its route. Scenarios and parking are excluded.
- `net.onLane(lane, x, z)` clamps to the ends of a lane. Lanes are cut at every new cross section, so use `inLine` from `traffic.js` when you look for vehicles beside you. Without it the motorway pilot overlooked cars at a cut.
- A lane that closes is unusable before its end. `usable(lane)` gives the metres.
- An actor's group stands at `actor.ground`. Poses of people and robots start at 0. Working clothes are never dyed, and the road crew wears a vest built from the body mesh (`vest` in `carry.js`).
- Learned policies drive through `driverFromPolicy`. It must call `task.tick` in every step, as training does. The race policy left the track until this was added.
- Recordings store `box` for every actor and `site` for the second world. `site-record.js` checks them. Rules are gated by build, so older files stay valid.
- Actor ids: 6000 to 6999 added by augmentation, 9100 to 9199 cones and barriers of augmentation.
- The server still serves only `png jpg hdr css js svg woff2 glb` from flat folders.

## Worlds

| Area | What is there |
|---|---|
| Little Germany | Half-timbered and plaster houses, 30 and 50 zones, signals, tram-free main street, kerb parking, yellow town signs |
| Little America | Wide streets, hanging signals, stop lines on the near side, brick blocks, water towers, yellow centre lines |
| Little China | Six-lane avenue, towers with neon signs, gantries, e-scooters, Chinese plates and signs |
| Ring Motorway | Three and four lanes, acceleration and deceleration lanes, exits, a motorway junction, gantries |
| Service Area | Fuel station with pumps, shop, car and truck bays, lane through the bays |
| NCAP City | Fenced proving ground with gate, control tower, test straights and a small town at a crossing |
| Tanit Ring | 2.6 km track with kerbs, pit lane, stands and a skid pad |
| Off-road Park | Trail through a forest with ruts, water, steep ramps and rocks |
| My Map | Loads an OpenDRIVE file or the map from the editor |

## Physics

The car is a rigid body on four tyres with load transfer, combined slip and a grip table per ground. A road edge is no wall. The car climbs kerbs, slides over grass and hits what really stands there. Impacts use impulses with the masses of both partners. Hit cars slide, spin and keep their dents.

After a crash or a departure the pilot looks for a way back. In 60 forced departures and crashes in four areas it returned to its route in 59.

## NCAP

NCAP City contains 53 Euro NCAP and 5 US NCAP scenarios, as far as the published protocols state their geometry. **Run every scenario** runs them one after the other and shows a table with score colour, impact speed and time to collision. With the built-in assistance 55 of 58 pass, without it 7. The three others are two head-on cases and one late cut-in that no braking avoids. Point values follow the published bands. This is a simulation aid, not an official rating.

## Footage study

Public driving videos of these places were watched in the browser and single pictures were measured. No video was stored or used in the product.

| Footage | Brightness percentiles 1 / 5 / 25 / 50 / 75 / 95 / 99 | Saturation | Fine contrast p50 / p75 / p90 |
|---|---|---|---|
| Stockholm, city, day | 13 / 47 / 99 / 130 / 167 / 213 / 240 | .18 | 7 / 13 / 21 |
| Shenzhen, city, day | 17 / 59 / 92 / 134 / 173 / 219 / 233 | .17–.23 | 3–7 / 7–18 / 15–31 |
| Small town, USA | 29 / 37 / 74 / 129 / 215 / 233 / 237 | .23–.36 | 4–11 / 9–22 / 15–32 |
| German country road | 9–16 / 19–27 / 67–78 / 137–184 / 218–223 / 235–240 / 240–245 | .27–.33 | 5–8 / 10–17 / 17–24 |
| Autobahn A3 | 12 / 20 / 117 / 138 / 161 / 193 / 216 | .39–.47 | 2–3 / 5–7 / 9–13 |
| Pine road in mist | 18 / 26 / 53 / 78 / 110 / 228 / 238 | .24–.29 | 3–6 / 7–14 / 12–22 |
| New York, rain at night | 6 / 7 / 12 / 18 / 30 / 90 / 160 | .44–.64 | 1–3 / 4–7 / 8–12 |

What it changed:
- **Sky.** Real skies are far brighter than ours were (blue channel 212 to 255 against 155 to 179). The sky was lifted to 215 to 232. The 95th percentile of the picture rose from 178–191 to 190–227.
- **Distance.** Footage always shows land behind land. `backdrop.js` adds fields, woods, hills and far towns out to 9 km.
- **Edges.** Real roads have ragged edges, patches, dust and grass that grows into the gravel. The hard strips at the roundabout and beside country roads are gone.
- **Still open.** Fine contrast in our cities is about 5 / 12 / 23. City footage has 7–10 / 13–20 / 21–33.

## Learning

TanitRL has 10 tasks, six algorithms written for this project (PPO, SAC, TD3, DQN, CEM, ES), cloning and DAgger, free observation and action sets, reward presets with own weights, shaping, costs with a Lagrange multiplier, curricula and domain randomisation. Training runs in the page (**RL Lab**), in Node (`tools/rl-run.mjs`) or in Python through `TanitRL-v1` (`tanitrl.py`, Gymnasium).

| Task | Method | Success per seed | Time per run |
|---|---|---|---|
| Lane keeping | PPO, SAC, TD3, DQN | 1.0 / 1.0 / 1.0 each | 81, 540, 421, 280 s |
| Lane keeping | CEM, ES | .85 / .25 / .40 and 1.0 / 0 / .05 | 76, 79 s |
| Emergency braking | PPO, safe and sport reward | 1.0 / 1.0 / 1.0 each | 74, 49 s |
| Emergency braking | PPO, comfort reward | 0 / 0 / 0. The reward was too soft to stop in time | 55 s |
| Drift circle | Cloning, then PPO | 1.0 / 1.0 / 1.0 | 218 s |
| Race track, start anywhere | Cloning, then PPO, 3 million steps | 1.0 / .90 / 1.0 | 1213 s |
| Parking along the kerb, path given | DAgger from the planner | .90 / .95 / .80 | 548 s |
| Parking along the kerb, path given | Cloning, then PPO | .70 / 0 / .30 | 1576 s |
| Parking along the kerb, no path | PPO, SAC | 0 in every run | 672, 1137 s |

Success is the share of 20 evaluation episodes with fixed seeds. The random policy has 0 in every row. The page offers four trained examples. **Drive** hands one to the car. The shipped parking policy parked 9 of 9 times without a contact in three areas when a neighbouring bay was empty. With both neighbours occupied it still reached the bay but touched a car in 6 of 9 runs. All runs, also the failed ones, are in [the notes](notes-111/rl.md).

## Measured

| What | Result | Evidence |
|---|---|---|
| Automatic tests | 576 of 576 pass in the installed project | [list](../evidence/world111/tests.txt) |
| Route pilot, 8 areas, 2 seeds, 4 minutes each | 54.8 km, 0 contacts, 0 s off the road | [runs](../evidence/world111/pilot.txt) |
| Recovery after forced departures and crashes | 59 of 60 back on the route | Four areas, seeded |
| Euro NCAP and US NCAP scenarios | 55 of 58 with assistance, 7 of 58 without | [all runs](../evidence/world111/ncap.txt) |
| Augmentation | 24 of 24 variants valid, no orphan labels | [notes](notes-111/augment.md) |
| Pictures per second, 1600 × 900, day | 88 to 112 in the first world, 31 to 67 in the second | [all places](../evidence/world111/performance.txt) |
| Little China, rain at night | 26 pictures per second. The slowest place | same file |

The pictures per second were measured on an RTX 4060 laptop in the setting Balanced. Recordings do not depend on them because the simulation runs in fixed steps.

Two of the tests check the exported OpenDRIVE and OpenSCENARIO files against the official schemas. They need a Python environment with `scenariogeneration` and `xmlschema`, named in `TANI_VALIDATOR_VENV`, and are skipped without it.

Three pairs of pictures show the same place, seed and second in 0.110 and 0.111: [Market Crossing before](../evidence/world111/before-crossing-110.jpg) and [after](../evidence/world111/before-crossing-111.jpg), [School Crossing before](../evidence/world111/before-school-110.jpg) and [after](../evidence/world111/before-school-111.jpg), [East Works before](../evidence/world111/before-works-110.jpg) and [after](../evidence/world111/before-works-111.jpg).

## Limits

- **Cars.** Tyres and rims are the weakest part of the new models. Two models were dropped because their windows were painted. A Chinese-market car, a city bus and a box truck with a free licence were not found.
- **Robots.** They walk on flat ground up to 1.1 m/s. They have no arms with a task and do not climb stairs.
- **Traffic.** At the crossing of Little Germany the longest wait of a car was 174 s under heavy traffic.
- **Euro NCAP.** The points follow the published bands but are not an official rating. Scenarios that need equipment, such as driver monitoring, are not included.
- **OpenSCENARIO.** 1.x is read and written for the listed elements. DSL 2 is a subset. The editor marks what the subset cannot express.
- **Lidar.** Rain and fog follow extinction and a noise model. There are no multi-path echoes and no crosstalk.
- **Damage.** Dents are a picture of the impulse. Steering and engine keep working.
- **Augmentation.** Behaviour changes move actors on their recorded road. In the second world the ego does not react to them.
- **Image generation.** The Gemini key works but its free tier has no image quota. All new pictures come from free photographic sources.

## Film and tools

The film runs 8 min 24 s: [1440p master](../evidence/TaniWorld-0111-report.mp4), [1080p](../evidence/TaniWorld-0111-report-1080p.mp4), 60 pictures per second, 12 chapters, own music and simulator sound.

```
set TANI_MODULES=<folder with playwright-core and three>
node tools/film111-ui.mjs --tree=. --out=<folder>
node tools/film111.mjs --tree=. --out=<folder>
python tools/film111.py <folder> evidence/TaniWorld-0111-report.mp4
```

`--only=` renders single shots. Every shot dissolves from the one before it, so name that one too and pass it in `--lead=`. `tools/lab111.mjs` measures the time per picture for a list of places. `tools/augment111-lab.mjs` checks recorded and changed drives against each other.

Restore 0.110.0 with [source-0.110.0.zip](../evidence/source-0.110.0.zip) and [source-0.110.0-tools.zip](../evidence/source-0.110.0-tools.zip). Files that this work deleted are in [cleanup.txt](../evidence/world111/cleanup.txt).
