# Build 0.121: more light for the same time

Status: finished on 1 January 2027.

![Before and after](light-121.jpg)

The plan came from a study of a film about a very detailed valley made with Three.js. Most of its methods were already here or cost too much. Four steps were left, and one rule: **a step stays only if a picture does not take longer, the same moment still gives the same picture, and an independent detector does not find fewer road users.**

## What is new

| Step | What | File |
|---|---|---|
| 1 | What stands completely behind houses is not drawn. Parts that did not move are not worked out again | `src/unseen.js`, `src/quick-scene.js` |
| 2 | Shadows of the sun reach 192 m instead of 48 m, on the large map and in the first town | `src/sun-shadow.js` |
| 3 | Shadows of clouds drift over the land | `src/cloud-shadow.js` |
| 4 | Sunlit walls light the shady side of the street, on the whole large map | `src/street-light.js` |

Steps 2 to 4 have one switch: **Image → Light outdoors** (`weather.landLight`). "As in build 0.120" gives the old light. Recordings made before 0.121 do not have the switch and keep the light they were made with.

## Results

Graphics card: NVIDIA GeForce RTX 4060, picture 1600 × 900, quality Balanced. Both builds stood at the same place and took turns. Each number comes from 64 samples of eight pictures. Other programs were running on this computer, so the table shows the quiet tenth of the samples and, in brackets, the middle one. Draw calls are those of the picture, without shadows.

| Place | 0.120, ms | 0.121 with the old light, ms | **0.121 with the new light, ms** | Time | Draw calls |
|---|---|---|---|---|---|
| First town | 9.2 (10.6) | 8.4 (10.7) | **8.9** (10.7) | -3 % | 1,039 → 1,039 |
| Altenau Old Town | 13.0 (15.0) | 6.7 (7.3) | **7.3** (8.4) | -44 % | 1,977 → 567 |
| Little Germany | 10.4 (13.2) | 6.9 (9.4) | **7.6** (10.6) | -26 % | 747 → 349 |
| Little America | 10.8 (16.2) | 8.0 (10.4) | **8.5** (11.4) | -21 % | 458 → 350 |
| Little China | 13.0 (17.1) | 7.7 (10.1) | **8.5** (11.1) | -35 % | 1,454 → 467 |
| Business Park | 6.6 (7.8) | 4.8 (5.5) | **5.3** (6.2) | -20 % | 401 → 363 |
| Ring Motorway | 3.4 (3.8) | 3.0 (3.0) | **3.2** (3.3) | -6 % | 250 → 241 |
| Motorway A 90 | 4.2 (4.9) | 3.6 (3.8) | **4.1** (4.3) | -3 % | 231 → 217 |
| Country Roads | 4.0 (4.4) | 3.2 (3.3) | **3.5** (3.5) | -13 % | 216 → 201 |
| Altenau Old Town, rain | 24.5 (28.2) | 10.6 (12.5) | **10.8** (13.9) | -56 % | 2,375 → 632 |
| Motorway A 90, rain | 5.6 (6.5) | 4.3 (4.4) | **4.5** (5.0) | -20 % | 288 → 274 |
| Altenau Old Town, night | 13.2 (14.9) | 6.7 (7.5) | **7.4** (8.4) | -44 % | 2,396 → 652 |
| Motorway A 90, night | 4.2 (4.7) | 3.7 (3.8) | **4.1** (4.2) | -4 % | 274 → 260 |

- In the first town the gain is small, and the middle samples are level (10.6 and 10.7 ms): its houses hide nothing yet. Everywhere else both numbers are lower.
- **Same moment, same picture.** Three ways to the same moment (drive there with and without drawing, look from another camera on the way) in two places: 0 of 1.44 million pixels differ, with the new light and without. Also after a trip to two other places the picture is the same, apart from one step of rounding in a few pixels.
- **Other modes.** Garage and filmed streets: no change. The off-road park and the operation center have the far shadows too.
- **Switch off = 0.120.** Six pictures of three places: at most 0.034 % of the pixels differ, by at most 6 of 255.
- **Detector.** Grounding DINO on 60 pairs of pictures (eight places by day, three at dusk, two in rain, two at night), same moment and same labels: 162 of 330 road users found with the new light, 160 without. 4 are found only with it, 2 only without. That is "not worse". It is too little to call it better.
- **Tests.** 1,028 in all: 1,024 pass, 4 are skipped, none fails. No file of the traffic, the physics or the scenarios was changed.

## How it works, and what to watch

### 1 Not drawing what nobody sees

- Around the eye lies a ring of 2,048 directions with 44 distances. For each it holds how high the houses up to there reach. A thing is hidden when the houses in front reach over its top in every direction that it covers. In the old town 1,244 of 1,694 draw calls left no pixel before.
- Every rounding goes to the side of "visible". The test tries thousands of hidden things against real lines of sight (`tests/unseen121.test.mjs`).
- **Who is not needed sleeps.** A car has about 30 parts, a person dozens of joints, and all were worked out in every picture, also behind the camera. Now a road user is left out completely when neither the camera nor the near shadow map sees it, and left out of the near map when its shadow cannot reach it.
- The parts of a map cell are sorted once, when the cell is built: what throws a far shadow, only a near one, or none. A shadow pass skips whole groups and whole cells.
- Hidden things still throw shadows. Three.js lists what it draws first and renders the shadows after that; between the two everything comes back (`lift` in `src/view.js`).
- **A wrong guess, found by measuring.** The area around a road user was "half the diagonal and 0.9 m". A coach reaches 2.6 m past that, a box truck 0.7 m, a car 0.4 m (contact shadow and glow of the lamps). Now the margin grows with the length, and all 23 kinds fit.
- **Picture with and without the hiding**, 195 pictures (eight places by day, three at night, two in rain): steps of rounding, and in a few views single pixels. I looked at four of them: three times a wall has a crack thinner than a pixel, where something lit behind it shows or no longer shows; once it is one pixel behind a water drop. Once, 25 pixels differed in the business park while the map was still being built and other programs loaded the computer; four more runs did not show it again, so I cannot explain it. In rain many pixels change by 1 or 2 of 255, because glows are added in another order.
- **Places of objects.** 3,700 of 3,756 visited objects never move inside their parent, but all were worked out in every picture. Now place, turn and size are compared first, fixed car parts go with their car, and hidden parts without children wait. The result is the same to the last bit as from Three.js itself (`tests/quick112.test.mjs`).
- Traffic lights: only heads within 630 m are drawn, and their colours go to the card only when a lamp changes.

### 2 Far shadows

- The near map (96 m wide) and the far map (384 m wide) lie side by side in one picture, so no material needs another texture. The ground uses nearly all that a card allows.
- Both grids stand still in the world and move in whole steps of the far map, so edges do not creep while the car drives.
- **The far map draws outlines only.** First it drew every window sill and every wheel again: 571 more draw calls and 2.2 million triangles in Little Germany, 4 ms. Now a house is a box with its roof and a car is one plain body, all cars in two draw calls. People, small plants and thin posts have no far shadow.
- **A fault of this step, found by the test of step 1.** Three.js sends a projection to the card only when the program or the camera object changes. Both maps used one camera object, so now and then the first thing of the near map was drawn with the projection of the far one, and a strip of sunlight beside the car was wrong. Each map has a camera of its own now.
- **Size counts, not the shape.** Copies of one shape were judged by the size of the shape. So 20 cm knobs went into the far map of the first town, and its facades did not. Now the largest copy decides (1.8 m long, 45 cm wide, 15 cm high), and every block of the first town has one plain outline: 87 draw calls instead of 283.
- Shadow places are read with a fixed level of detail (`textureLod`). Without that a card works out both sides of every branch.

### 3 Clouds

- A layer 1,100 m up with soft patches, a pure function of place, wind and time. Between 6 % and about 65 % cover; a clear, grey, wet or foggy sky has none. The darkest place keeps 20 % of the sun. The sky keeps its light.
- The glare of the sun follows the cloud over the car.
- The patches do not match the photographed clouds in the sky one by one.

### 4 Light between walls

- For every second metre of ground near houses it is known how much of the sky the walls cover, and with which colour, for four sides. The sun is not in it: one field serves every hour.
- Worked out once per map cell, 17 ms on average, up to 1 ms per picture ahead of the car. 5 × 5 cells lie in one picture on the card. The same place gives the same field, whatever was seen before.
- Checked against the formula for an endless wall: within 0.03 of the covered share at 3, 6 and 12 m.
- Left out: a second bounce, trees, and light that is stopped by other houses on its way to the wall.

## Also in this build

- The build name inside recordings was still 0.118.0 in the last two builds. It is right again.
- The plate of a car could depend on what the page had shown before: the cache did not tell electric cars (with an E) from others with the same number. It does now.
- The operation center of the laptop agent is part of this build (`ops.html`).

## Open

- In the 3DGS city a cloud darkens the road and the lawn, but not the scanned trees: their light is part of the scan.
- The unseen test knows houses only. Hills and trees do not hide anything yet.
- The first town has far shadows and clouds, and road users sleep there, but houses hide nothing: they are not in the list. That is the largest reserve left.
- Cells farther than 260 m are still built a little per picture, as in 0.120. In the first pictures after a start the far distance can be incomplete.
