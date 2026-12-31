# Build 0.120: a larger TaniWorld

Status: finished on 31 December 2026. The results stand below the targets. [Technical report, PDF](../reports/TaniWorld%200.120%20technical%20report.pdf)

![The large map](map-120.png)

## Where 0.119 stands (measured on `0145a7d`)

| | Second world today |
|---|---|
| Motorway carriageway | 16.3 km, one ring (`src/ring.js`) |
| Ramps | 4.1 km: 7 exits, 7 entries, 1 service area |
| Other roads | 16.7 km |
| Junctions with an area | 49: 17 with signals, 4 all-way stop, 5 priority, 23 right before left (15 of them only join two roads) |
| Roundabouts | none (the first world has one) |
| Roads with less than 4 m to drive on | 0.2 km |
| Time to build | roads 38 ms, network 312 ms, terrain 464 ms (888,516 cells of 4 m) |
| Speed limits | fixed numbers on the lanes, fixed signs |
| Time of day | a fixed hour; the height of the sun is a sine of the hour, without date and place |

## Targets

| Topic | Target | How it is checked |
|---|---|---|
| Motorways | at least 60 km of carriageway, 20 exits, 20 entries, 4 service areas; the ring joined to new motorways by real motorway junctions | network check without errors, route pilot over every exit and entry without contact |
| Electronic signs | gantries with a sign for every lane: limit, lane closed, change lane, end; text board with warnings | same input gives the same signs; no flicker (hysteresis); limits fall in steps before a jam |
| Messages to vehicles | every electronic sign also sends what it means: kind, place, lanes, value, reason, valid until | own car and traffic follow it; contained in recordings, labels and ROS 2 |
| Fixed signs | sheeting that throws light back, edge, rear side, clamps, posts, wear; size and height after the national rules | pictures by day, at night with headlamps, in rain, beside photographs |
| Intersections | roundabouts with one and two lanes, mini roundabout, offset crossing, five arms, fork, right turn past an island, narrow old-town crossing | conflict table for every type, traffic for 10 minutes without contact or standstill |
| Narrow streets | at least 8 km below 4 m, with passing places | two cars that meet can pass or wait; own car and traffic |
| Asphalt | stone mastic, open-pored, old and patched, concrete slabs, repairs with bitumen | contrast in bands of size against the measured film road (0.119), no visible repeat |
| Traffic | more kinds of trucks, cars and motorcycles | wheels, lamps, stance and size checked for every model |
| Time of day | clock that runs with 1 to 3600 times real speed; sun from date and place; twilight, moon, lamps, dew, drying road, traffic by the hour | sun against published almanac values; replay gives the same picture; no jump in brightness between two pictures |
| Off-road | tracks that change between asphalt, broken asphalt, gravel and earth | grip and picture change at the same place |
| Speed | not slower than 0.119 at the old places; at least 30 pictures per second at the new ones | same method as 0.111 |

## Decisions

1. **The old map stays available.** Recordings, scenarios, learning tasks and starts 25 to 33 depend on road names, lane numbers and the order of the network. The larger map is a second version of the same world. A recording says which one it was made in; without that word it is the old one.
2. **New roads get their own range of numbers and stand behind the old ones in the list.** So most lanes keep their index, and a difference is easy to find.
3. **Electronic signs are part of the simulation, not of the picture.** A controller reads traffic and weather, sets the state, and lanes, pilots, picture, labels and messages all read this one state.
4. **The clock is part of the simulation as well.** The hour comes from the tick, so a replay is exact.
5. **New vehicles and pictures only with a known licence.** Models that have to be downloaded are listed and approved first.
6. **Nothing made from the filmed streets enters this repository.** They connect through an optional local file.

## Order

1. Second version of the map, first new motorway with a motorway junction
2. Electronic signs, messages, reaction of the traffic
3. Clock, sun, twilight, lamps
4. Intersections and narrow streets, rules for meeting traffic
5. Fixed signs, asphalt
6. Vehicles
7. Hybrid off-road
8. Local connection of the filmed streets
9. Whole test suite, film, report

Each step is measured before and after. A step that does not make things better is not kept.

## Results

### 1 The large map

`siteWorld('land')`, built by `ring({wide:true})`, `src/country.js` and `src/hamlets.js`. The old map (`siteWorld('ring')`) has the same roads and objects byte for byte (only the ground beside the roads was raised to meet them), and six old starts give the same drive after 40 s to the last digit.

| | 0.119 | 0.120 | target |
|---|---|---|---|
| Motorway carriageway | 16.3 km | 62 km | 60 km |
| Exits / entries | 7 / 7 | 33 / 33 | 20 / 20 |
| Service areas | 1 | 5 | 4 |
| Roundabouts | 0 | 10 | |
| Junctions | 49 | 192 | |
| Single-track roads with passing places, under 4 m | 0.2 km | 8.0 km | 8 km |
| One-way lanes 3.1 m wide through an old town | 0 | 1.5 km | |
| Mixed off-road course | 0 | 2.95 km | |
| World built in | 0.8 s | about 10 s | |

- New kinds of junctions: trumpet and full motorway junction, roundabouts, mini roundabout, five arms, a phase for each arm, priority that turns, staggered side roads, lanes for turning left.
- **Faults of the old map found on the way and corrected:** the meadow beside every road began with a step of 27 cm (median), now 2 cm; sand lay on the verge of motorway exits; some barriers were drawn inside out; the distant landscape stood around the old centre and floated above the horizon (step at the border 117.9 m, now 0).
- **Merging:** a driver looked for a gap only on the last 21 m and then stood in the narrowing part. On the large map drivers look along the whole lane.
- **Meeting on a single-track road:** both drivers used to wait for each other for up to 112 s. With one rule who reserves the passing place the longest wait of the own car in three drives of 150 s is 16.5 s, without a contact.

### 2 Electronic signs and messages

`src/matrix.js` (state and messages), `src/signage.js` and `src/matrix-view.js` (places and picture). One state feeds signs, own car, traffic, radio messages, recordings and labels.

- Reasons: jam, end of a jam, road works, breakdown, rain, fog, ice, wind. Limits fall in steps before a jam and rise in steps after it.
- A message (`sim.site.signs.messages`) carries: `type` IVI (what a sign shows) or DENM (a hazard), `source`, `road`, `position`, `distance_m`, `lanes` with `limit_kmh` and `state`, `reason` with cause and code, `speed_kmh`, `text` in German and English, `since_s`, `until_s`, `received`, `readable`, `holds`. The fields follow the idea of the European message sets; it is not their binary format.
- Effect, twelve drives per case with the same seeds, once with signs and messages, once with dark signs and no messages. Braking of the own car in m/s²:

| Hazard | Signs | Hardest braking, mean | Worst drive | Time above 3 m/s² | Smallest time to contact | Drives with a contact |
|---|---|---|---|---|---|---|
| Jam | with | 1.6 | 2.1 | 0.0 s | 2.4 s | 0 of 12 |
|  | without | 2.4 | 2.9 | 0.0 s | 2.6 s | 0 of 12 |
| Road works, one lane closed | with | 1.9 | 2.6 | 0.0 s | 8.0 s | 0 of 12 |
|  | without | 5.2 | 18.8 | 1.7 s | contact | 1 of 12 |
| Broken-down vehicle | with | 2.0 | 3.6 | 0.1 s | 3.6 s | 0 of 12 |
|  | without | 3.2 | 7.9 | 0.6 s | 2.2 s | 0 of 12 |

- In 34 of 36 pairs the hardest braking is softer with signs. In the jam the smallest time to contact is not better (2.4 s against 2.6 s): the end of a queue is seen in time either way.
- What radio messages add when there are signs as well was not measured again with the corrected driver. Before the correction it was small and only visible for the broken-down vehicle.
- "Without" is a hard case on purpose: the driver has no warning at all, not even from the beacons in the distance.
- **Three faults of the drivers came to light in these drives** (`tests/cutin120.test.mjs`), corrected on the large map:
  1. When a car cut in 13 m ahead and 3.4 m/s slower, the own car braked with 7.7 m/s² although 0.6 were enough. Now: what the difference in speed needs, plus what the car ahead brakes, plus 1.2 m/s². Only for moving vehicles.
  2. `nearestThreat` preferred the faster of two vehicles ahead. A beacon at 20 m lost against a car at 40 m, and lorries drove through the lorry ahead. Now the one counts that asks for the most room in proportion to its distance. Halls and the old map keep the old rule, because their drives and learning tasks depend on it.
  3. While changing lanes the own car did not look at the last vehicle on the new lane.

### 3 Time of day

`src/daytime.js`: sun and moon from date and hour, weather that changes over the day, wet roads that dry, traffic by the clock. Speeds 1, 10, 60, 300, 1800, 3600. The place is a round number (49° north, 10° east). The clock comes from the tick, so a replay has the same light.

- Rain, snow and wind reach the tyres. Until 0.119 they stayed in the picture. Way to stop from 86 km/h: dry 32.4 m, wet 43.0 m, snow 93.6 m.
- Seven starts in rain and snow, two seeds each: no contact.

### 4 Places

Altenau (old town with one-way lanes), a business park with a four-phase junction, single-track farm roads. Three seeds each without a contact. Longest wait of the own car 44 s, at the four-phase signals. All of this was repeated with the final drivers.

### 5 Signs and road surfaces

- 1,058 fixed signs with posts, clamps, rear side, wear and sheeting that throws light back.
- Eight wearing courses by road: stone mastic new 34 km, old 44, open-pored 17, surface dressing 15, plain asphalt 10, farm road 6.5, concrete 6.4, fresh 2.7, town 1.9. One street has one surface. `public/site-road.jpg` comes from eight pictures made with Nano Banana, made seamless and free of light and shade.

### 6 Lorries and motorcycles

`src/heavies.js`, `src/rigs-view.js`, `tools/rigs120.py`.

- Five semitrailers modelled in Blender (curtain, reefer, tank, box, tipper), three levels of detail each. The trailer follows the tractor through a hinge: rear never beside the road, largest angle 45° in a roundabout.
- Motorcycles in traffic lean into bends, stay away in snow, and have their own lamps. Before, the lamp code drew the cone of a car behind them.
- Ten drives of 80 s with 44 vehicles: 0 pairs of vehicles ever stood in each other. With the rule of 0.119: 2 pairs, 3.0 s in total.
- Drives of 100 s over six places: no contact, 4 to 13 lorries and 5 to 19 motorcycles per drive.
- Not done: new car models. They would have to be downloaded, which needs a permission.

### 7 Mixed off-road course

`src/mixed.js`, start "Mixed Off-road Course". One way of 2,952 m with eleven kinds of ground: asphalt, broken asphalt, gravel, twin track, rock, concrete wheel strips, split ground (left asphalt, right gravel), mud with ruts, sand, a ford, cobbles.

- Shape, grip and picture come from one function (`mixedAt`), so the tyre stands on what is drawn.
- Steepest part 15.1 %. The pilot drives the whole course without a contact, at most 6 cm beside the middle.

### 8 Ingo City

`src/ingo.js`. Start "Road to Ingo City". The two filmed streets are places of the large map now, for those who have their files. Without the files the tunnel leads back.

- Two roads end in tunnels (`road.tunnel`). In the dark part the world changes; speed and clock go along. Three street ends join the filmed streets with each other and with the map.
- The filmed streets follow the clock, the clouds and the rain of the map (`src/real-light.js`, `src/real-view.js`): looks are mixed on the graphics card, and around sunset the light of the low sun and the evening overlap, so there is no plain grey between them.
- Faults found in the drives: a filmed car could begin its life 12 m ahead of a visitor (it waits now); lights stayed red for ever after the end of the film (they switch in a cycle of 50 s now); a filmed car and the own car waited face to face for ever (the filmed car gives way after 3 s).
- 48 drives from all six entrances: no contact, all found the next passage. `tests/ingo120.test.mjs`.

### 9 Faults of the picture found while filming

- Shadows of street trees lay on the road as a grid of dashes when the sun stood high. They thin out in patches of leaves now (`src/photo-trees.js`).
- A motorcycle in another colour was not drawn when one in the original colour had come first: the copy took the light code along and got it a second time (`src/riders.js`).
- The headlight cones of other cars ended in a straight line 31 m ahead. They reach 46 m now and fade out (`src/lighting.js`).
- The message from the signs was in the simulation, in recordings and in ROS 2, but not on the display of the car: the page did not hand the simulation to `navigation`. It does now, and a test holds it (`src/sim.js`, `src/hud.js`, `src/a6-screens.js`).
- Lamp posts of the old service area stood on the shoulder, and fallen trunks reached onto the mixed course. Both are gone, and a test looks for solid objects on every lane of the large map.

### 10 Speed and tests

Time for one picture of 1600 × 900, median of 90 pictures while driving, GeForce RTX 4060 (`tools/speed120.mjs`). Old places: the better of two rounds for each build. New places: one round.

| Place | 0.119 | 0.120 |
|---|---|---|
| Ring Motorway | 13.1 ms (76 per second) | 11.0 ms (91 per second) |
| Little Germany | 16.8 ms (60 per second) | 15.1 ms (66 per second) |
| Service Area | 13.8 ms (72 per second) | 14.6 ms (68 per second) |
| Off-road Park | 9.3 ms (108 per second) | 7.2 ms (139 per second) |
| Motorway A 90 | not there | 8.7 ms (115 per second) |
| Motorway Cross | not there | 8.9 ms (112 per second) |
| Altenau Old Town | not there | 18.9 ms (53 per second) |
| Business Park | not there | 14.3 ms (70 per second) |
| Single-Track Lanes | not there | 11.5 ms (87 per second) |
| Mixed Off-road Course | not there | 8.5 ms (118 per second) |

Other programs were running and memory was almost full: single values differ by up to a factor of two between the rounds. So this shows "not slower", not "faster". The slowest 5 % of the pictures took 10 to 56 ms.

Whole test suite with the filmed streets, final state: 974 tests, 970 pass, 4 left out (ASAM files that may not be copied), 0 fail. Six old starts drive the same as in 0.119, to the last digit.

## Tools

| Tool | Use |
|---|---|
| Three.js, own shaders | everything that runs in the page |
| C++ | no new part in this build. Network and terrain take 10.6 s in JavaScript, once per start: a candidate for the next build |
| Blender 5.2 (installed) | the five trailers, by script |
| Image generation | 11 pictures: eight road surfaces, three prints for trailers. Listed in `assets.md` |
| Unreal Engine 5.9 | not installed, needs more than 100 GB, and its result does not run in a browser |
