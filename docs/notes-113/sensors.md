# Sensors 0.113: IMU, GPS and semantic pictures

Topic `sensors113`. Two new things, nothing else: (1) an IMU and a GNSS (GPS) sensor, (2) class and instance pictures that exist only when you ask for them. No radar.

## 1. Files

| file | what | needs |
|---|---|---|
| `src/ins.js` | IMU + GNSS model, WGS84 conversion, CSV and recording rows | no three, runs in Node, page and workers (imports `sim.js`, `ride.js`, `site.js`, so it is not for the worker bundle of the RL lab) |
| `src/ins-ui.js` | switch, live display, log, CSV button, recording rows, manifest | page |
| `src/semantic-classes.js` | class table (Cityscapes), actor rules, mesh rules | pure |
| `src/semantic-files.js` | PNG writers (8 bit, 16 bit), colour map, file names | pure |
| `src/semantic.js` | the extra render pass | three |
| `src/semantic-ui.js` | buttons: current view, rig camera, whole recording | page |
| `tests/sensors113.test.mjs` | 16 tests | Node |

Small edits in shared files: `src/sensor-panel.js` (last lines: `for(const f of ctx.sections??[])f()`), `src/studio.js` (import, two tools, `insT.tick` in `tick()`, `sections:[...]` in `openSensors`, `manifest()` merges the INS manifest), `src/main.js` (one line in the `studio({...})` context: `seek`, `redraw`, `rigCamera`). `data.js`, `gym/`, `xodr.js`, `scenario-ui.js`, `build.js`, README were not touched.

## 2. IMU + GNSS

### API

```js
import {createIns} from './src/ins.js'
const ins = createIns(sim, {seed, noise:true, dt:1/60, origin:{lat,lon,alt},
  imu:{grade:'automotive', mount:{x,y,z,yaw,pitch,roll}, params:{accel:{...},gyro:{...},orientation:{...}}},
  gnss:{grade:'automotive', hz:10, mount:{x,y,z}, params:{...}}})
step(sim, cmd)
const s = ins.sample(sim)
// s = {t, imu:{accel:[x,y,z], gyro:[x,y,z], orientation:[x,y,z,w], accelCov, gyroCov, orientationCov},
//      gnss: null | {lat,lon,alt,cov:[9],status,vel:[e,n,u],sats, mode,hdop,stamp,latency},
//      truth:{...}}
```
- Axes REP-103: x forward, y left, z up. World ENU. Mounting is in the same vehicle frame as the lidar mounts (origin on the road under the rear axle). Defaults: IMU at the body centre, 0.45 m high; antenna 0.3 m behind the body centre, 1.5 m high.
- `accel` is specific force in m/s^2 (rest reads +9.80665 on z). `gyro` rad/s. `orientation` is the sensor frame in ENU (ROS convention; the pitch in `truth` follows ROS, nose up is negative).
- IMU every call (60 Hz). GNSS at `hz` (1, 5, 10, 20): `null` between fixes. During an outage the call also returns `null`; `truth.gnss.outage` and `truth.gnss.reason` (`indoor`, `bridge`, `reacquisition`) tell why.
- GNSS `status` is NavSatStatus (-1 none, 0 fix, 1 SBAS, 2 RTK). `mode` is the text: `single`, `rtk-float`, `rtk-fixed`. `cov` is a 3 x 3 (ENU, m^2) diagonal.
- `truth`: `pos` (rear axle on the road, ENU m from the world origin), `vel`, `antenna`, `imuPos`, `lla`, `specificForce`, `gyro`, `orientation`, `bearing` (compass, clockwise from north), `yaw`/`pitch`/`roll` (ROS), `speed`, `sky`, `env`, `contact`, `discontinuity`, `warmup`, `gnss:{outage,reason,err,mode}`.
- `noise:false` gives the perfect values (no quantisation, no saturation, covariance 0).
- Other exports: `geodetic(origin,e,n,u)`, `enu(origin,lat,lon,alt)`, `origins`, `originFor(sim)`, `imuGrades`, `gnssGrades`, `skyView`, `insRecord`, `insCsv`, quaternion helpers.
- Panel: Sensors button, section "IMU + GPS" (off by default): switch, error models on/off, IMU grade, GNSS grade, GNSS rate, live display (accel, turn rate, fix, accuracy, satellites, sky view, cost per step), "Save log as CSV" (last ten minutes). `lab.studio.ins` gives `state`, `log`, `last`, `ins`.
- Recording: while the switch is on, `meta.ins` holds the convention, origin, mounting, grades and seed, and every recorded frame carries `ins`, one compact row per 60 Hz tick since the previous frame (`t, a, w, q, p, b` and `g` when a fix arrived). No extra files, so the file count check of `data.js` is not affected.

### Where the numbers come from (physics)

Pose comes from `bodyBasis`/`localPoint` of `ride.js` (the same pose the renderer draws, with pitch, roll, slope of the garage, suspension and the rigid body). The point of the IMU is moved by its mounting. Velocity of that point:
- rigid body (second world, first world with `physics:'rigid'`): the physical velocity `body.v` plus `w x r` (lever arm). The collision code moves the position by hand after a contact; that is no motion of the car and must not become acceleration, so positions are not differentiated here.
- other cases (kinematic first world, garage ramps, suspension): backward difference of the position of the point, which is exact for the semi-implicit Euler step the simulator uses.

Acceleration is the backward difference of that velocity, specific force `f = R^T (a - g)`, `g = (0,0,-9.80665)`. Angular rate is the rotation between the last two orientations, in vehicle axes. After a jump (other simulation object, time going back, more than 200 m/s) the history is cleared and `truth.discontinuity` is set.

### Error models

IMU measured = (I + S + M) * true + bias + white noise, then clipping and quantisation (`range`, `bits`).
- white noise per sample: `N / sqrt(dt)` (N = noise density per sqrt(Hz), dt = 1/60 s)
- bias = turn-on constant (random per run) + first order Gauss-Markov with `sigma = BI / 0.437` and correlation time `tau` (a Gauss-Markov process shows an Allan minimum of 0.437 sigma; Brown and Hwang). `BI` is the bias instability of the data sheet.
- scale error (3 axes) and cross-axis terms (6 values) per run, from a normal distribution
- orientation output: small slowly changing error (roll, pitch `roll sigma`; yaw `yaw sigma`; Gauss-Markov)
- covariances: `accelCov`, `gyroCov`, `orientationCov` diagonal, = white + bias variance (+ turn-on)

| grade | accel N | accel BI | gyro N | gyro BI | range accel / gyro | bits | source (rounded) |
|---|---|---|---|---|---|---|---|
| consumer | 230 ug/sqrt(Hz) | 60 ug | 0.014 deg/s/sqrt(Hz) | 12 deg/h | 16 g / 2000 deg/s | 16 | Bosch BMI088 flyer and data sheet |
| automotive | VRW 0.037 m/s/sqrt(h) | 13 ug | ARW 0.34 deg/sqrt(h) | 8 deg/h | 8 g / 450 deg/s | 20 | Analog Devices ADIS16470 / 16465 |
| tactical | VRW 0.02 m/s/sqrt(h) (assumed) | 5 ug (assumed) | ARW 0.13 deg/sqrt(h) | 2.3 deg/h | 10 g / 450 deg/s | 24 | ADIS16505-1 (page lists 2.3 dph, 0.13 deg/sqrt(h)) |

All values live in `imuGrades` and can be overridden with `imu.params`.

**Check against public pages (web search, 2026-12-22; I read search result texts and product pages, not the PDFs, so no page numbers):**
- BMI088: the Bosch flyer (https://www.bosch-sensortec.com/media/boschsensortec/downloads/product_flyer/bst-bmi088-fl000.pdf) gives accel noise **230** ug/sqrt(Hz), gyro 0.014 deg/s/sqrt(Hz), zero offset over life +-30 mg and +-1 deg/s. My earlier 175 ug was wrong (it looks like a different Bosch part) and the 20 mg offset was wrong. Corrected: noise 230 ug, turn-on sigma 10 mg (= 30 mg / 3). Gyro turn-on sigma 0.3 deg/s (= 1 / 3) unchanged. Data sheet: https://cdn.sparkfun.com/assets/c/c/e/4/7/BMI088_Datasheet.pdf (not opened).
- ADIS16470 (https://www.analog.com/en/products/adis16470.html): gyro in-run bias stability 8 deg/h and accel 13 ug confirmed (Rev. C); ARW 0.34 deg/sqrt(h) and VRW 0.037 m/s/sqrt(h) confirmed only in the Rev. A table, not seen in Rev. C. Kept.
- ADIS16505 (https://www.analog.com/en/products/adis16505.html): the page lists 2.3 deg/h and 0.13 deg/sqrt(h) for the -1 variant. I changed the tactical gyro to these. The tactical accel VRW and bias instability, and every bias correlation time, turn-on, scale and cross-axis value, are **assumptions** (no source found).
- BMI088 bias instability (60 ug, 12 deg/h) is not in the sheets; assumed.

GNSS: position error = white (per fix) + Gauss-Markov (atmosphere, orbit, slow multipath) per axis, vertical times 1.6 to 1.8. Velocity error white. The fix is delayed by `latency` (interpolated between two steps; the measurement instant is `t - latency`).

| grade | white / GM sigma, tau | latency | satellites open sky | source |
|---|---|---|---|---|
| consumer | 0.8 m / 1.8 m, 120 s | 120 ms | 9 to 14 | assumption 2.5 m CEP (phone class); u-blox MAX-M10S data sheet UBX-20035208 gives 1.5 m CEP in the best case |
| automotive | 0.5 m / 1.0 m, 180 s | 60 ms | 14 to 24 | u-blox ZED-F9P data sheet, non-RTK PVT 1.5 m CEP (the same figure for the ZED-F9R was not found) |
| rtk | 8 mm / 4 mm, 30 s (float: 0.12 / 0.25 m) | 50 ms | 18 to 32 | u-blox ZED-F9P, 0.01 m + 1 ppm |

Checked 2026-12-22: ZED-F9P RTK 0.01 m + 1 ppm CEP confirmed (https://www.mouser.com/datasheet/2/813/ZED_F9P_Data_Sheet-2489427.pdf), MAX-M10S 1.5 m CEP with the footnote that it assumes an airborne 4 g platform (https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf). Not confirmed: 2.5 m CEP for the M8, 1.5 m CEP for the ZED-F9R. Latencies, the float figures and the split of the error into white and correlated parts are assumptions.

Environment (`skyView`, from world data, cheap): garage = indoor, no fix. First world: under one of the three motorway bridges `sky 0.1` (outage), town part `0.5` (house rows). Second world: from the buildings within 70 m, 12 sectors, `sky = mean(1 - sin(highest roof angle))`, cached until the car moved 3 m. Errors grow with `1 + (1 - sky)(mp - 1) 1.5` (white) and its square root (correlated); satellites `x (0.25 + 0.75 sky)`; below sky 0.12 no fix; 2.5 s (RTK 8 s) re-acquisition after an outage; RTK drops to float below 0.65 and to single below 0.3.

Geographic origins (`origins`): the worlds are invented, the anchors are only plausible places: world 1 near Paris (48.85837, 2.29448, 35 m), Little Germany near Rothenburg, Little America near Indianapolis, Little China near Shanghai, Ring/NCAP/Service in southern Germany, Tanit Ring in the Eifel, Off-road Park in Tyrol, My Map near Munich. World coordinates (0,0) = the anchor. The conversion is exact (ECEF), tested by round trip below 1 micrometre.

### Measured (Node, this machine, shared CPU)

- Integrating the perfect IMU (strapdown: quaternion from gyro, `v += (R f + g) dt`, `p += v dt`, start from truth) for 60 s of pilot driving, mount at the rear axle:

| world | distance | position error | heading error |
|---|---|---|---|
| Central Boulevard, kinematic | 440 m | 0.00 cm | 0 deg |
| Central Boulevard, suspension 2 | 440 m | 0.00 cm | 5e-13 deg |
| Little Germany, rigid | 476 m | 3.8 cm | 2e-13 deg |
| Ring Motorway, rigid | 1874 m | 5.7 cm | 5e-15 deg |
| Tanit Garage, ramps | 11 m | 0.00 cm | 6e-14 deg |

  The kinematic cases are exact on purpose (same scheme as the simulator). The rigid case differs by a few cm because the sub-stepped physics (240 Hz) is sampled at 60 Hz.
- Rest, braking (-8 to -11 m/s^2 on x), right-hand circle (gyro z negative, lateral specific force `-v * w`), grade (+g sin(slope) on x for nose up) and bank are checked in the tests.
- Spikes: 120 s of pilot driving in 9 zones of both worlds, nothing above 12 m/s^2 outside flagged contacts (largest 10.6 m/s^2, hard braking). Contacts are real jolts: the kinematic car stops within one step (300 m/s^2 and more, a few g more than the automotive range, so the sensor saturates) and the rigid body gets an impulse (20 to 250 m/s^2 seen). They are kept, flagged by `truth.contact`, and clipped by the sensor range. The pushes of the collision code are removed (see above).
- Noise: sample deviation of 20000 rest samples is within 0.8 to 1.35 of `N/sqrt(dt)` for the consumer grade; values are multiples of the LSB; saturation at the range.
- GNSS error, RMS per horizontal axis, 40 receivers with different seeds, 5 minutes each (measured again on 23 December after the correction to the data sheets; the older numbers were single runs):

  | grade | open sky (Meadow Valley) | single runs, 5 to 95 % | height | between houses (Central Boulevard) | height |
  |---|---|---|---|---|---|
  | consumer | 2.05 m | 1.41 to 2.78 m | 3.41 m | 3.82 m | 6.36 m |
  | automotive | 1.15 m | 0.79 to 1.61 m | 1.72 m | 1.78 m | 2.64 m |
  | RTK | 9 mm | 9 to 10 mm | 16 mm | 0.31 m (falls back to float) | 0.51 m |

  Rate exactly 10 Hz; the fix lags the truth by `speed x latency` (checked to 5 cm).
- Adding the sensor does not change the simulation: SHA-256 of the whole state (ego, cars, people, counters) after 900 steps is equal with and without sensor in three worlds. Same seed gives the same bits (JSON of 400 samples equal).
- Cost per step: 6 to 140 us in Node (varies with the load of the machine), 81 us in the page (rigid world, GNSS 10 Hz incl. sky view). Off: zero, `studio.tick` returns at once.

## 3. Semantic and instance pictures

### API

```js
import {makeSemantic} from './src/semantic.js'
const sem = makeSemantic(view)              // allocates nothing
const r = await sem.render(sim, {camera:'view'})        // the picture on screen (same size, same camera)
const r = await sem.render(sim, {camera:rigCam})        // a rig camera {width,height,fov,right,up,forward,yaw,pitch,roll}
// r = {width,height,label:Uint8Array, instance:Uint16Array, rule:Uint8Array, stats:{unlabelled,guessed,byRule}}  (rows top first)
sem.release()                                // frees the target, the helper attributes and the shader variants
```
`view.update(sim,w)` must have run before (the main loop does it). Files: `semanticFiles(r, name, tick)` gives `semantic/<name>/<tick9>_label.png` (8 bit class id), `_color.png`, `_instance.png` (16 bit); the panel adds `_rgb.jpg` and `classes.json` and downloads a zip. In the Sensors panel: "Current view", "Rig camera", "Whole recording" (open recording, every row, every 5th or every 20th row; the replay is stepped with `seek`). From the console: `lab.studio.semantic.current('view')`, `.batch(cam, every)`.

- Classes: Cityscapes ids and colours of the 19 training classes, plus `lane marking` (34) and `static` (4, colour (40,40,40) because the original black equals "unlabelled"); `dynamic` (5) is used for cones, balls, cartons, wheels and the fox. Table in `semantic-classes.js`.
- Instance id = actor id + 1, the number that `pixels.js` writes into the instance maps and that the sim lists (`cars`, `people`, `objects`) use; 0 = no actor; **65535 = the ego car** (the rig maps hide the ego). Parked cars use their `world.parked` id.
- Exact pixels: non-multisampled RGBA8 target, nearest filter, `NoBlending`. Alpha-tested leaves and hair use the same cut-out as the colour pass (alphaTest, map, alphaMap, and the `customDepthMaterial` hook that pixels.js uses for wind and other vertex work). Glass of an actor (windows, lamps) is drawn as the actor; transparent decals, sprites, lines, points, sky and cloud meshes are not drawn; the sky is the clear value (class 23).
- How a mesh gets its class (elegant part, in `semantic-classes.js` and `semantic.js`):
  1. actor (`userData.rasterId`): the kind text of the sim actor (kind, variant, model) decides car, truck, bus, person (robots too), motorcycle, bicycle; the part name decides rider (skin, hair, clothes) or bike.
  2. second world, by the attributes of the geometry (no name needed): `surf` (ground chunk, class **per vertex** from the road layer and lane width: road, sidewalk, terrain), `ink` (paint: lane marking), `spot` (decal: road), `tint`/`room` (walls and windows: building).
  3. names of assets, materials and parents, and texture file names (pole, fence, traffic sign, vegetation, terrain, building and so on).
  4. shape and colour (rules named `g:...`): flat and dark = road, thin and tall = pole, tall = building, elevated panel = sign, and so on.
  5. nothing matches: class 0.
  Only some mesh names exist in the project, most are anonymous groups of merged geometry, so levels 2 to 4 carry most pixels. A rule that guesses is named `g:`; `stats.guessed` is the pixel share of such guesses.
- Debug: `render(sim,{debug:true})` returns `groups` (one entry per mesh group with its rule and descriptor) and `skipped` (meshes that were not drawn, with the reason). `tools` used for this work are in the scratch folder only.

### Measured (headless Chrome, shared GPU, Central Boulevard 1280 x 640 unless said)

- 25 views, 13 in the first world (boulevard day, drone and night, works, orchard, A6, meadow, stone lane, market, promenade, vignes, canal, garage) and 12 in the second world (Little Germany, America and China day/drone/night, ring motorway, service area, NCAP city, race track, off-road park): share of **unlabelled** pixels mean **0.0015 %**, worst view **0.021 %** (goal < 0.5 %). Share decided by a shape/colour guess (`g:` rules): mean **4.5 %**, first world **7.2 %** (was 11.0 % before the follow-up), second world 1.7 %, worst 22.9 % (promenade). So "unlabelled" is low by construction of the rules; the guess share is the honest number. I looked at the contact sheets of 16 of the 25 views myself (the last garage, traffic light and meadow checks after the final rules); errors I saw are in section 5.
- Instance map against the existing instance maps of `pixels.js` (rig camera 960 x 540, 18 actors): 11,899 of 11,924 pixels that carry an actor in both agree (99.8 %); no actor pixel of the old map is missing; 545 pixels more carry an actor in the new map (glass counted to its car). The 25 differing pixels carry another actor id in the new map (6 of one pair, 19 of another); I did not check where they lie, probably contact edges of neighbouring actors.
- Cost when off: median frame 22.5 ms before, 21.5 ms after `makeSemantic` was created, no change of geometry, texture or program counts (1117 / 323 / 129 in both). Nothing is added to the frame loop, `studio.js` calls it only from buttons.
- Cost when used: one picture 150 to 330 ms (pass plus read-back, shaders already compiled), first picture after a `release` about 1 s (shader variants are compiled again; they are freed on purpose). While it exists: one RGBA8 target of the picture size, 4 bytes per pixel, plus a Float32 attribute `semClass` per second-world ground chunk (freed by `release`). The panel calls `release` after every job.
- Pictures: `docs/notes-113/sensors/semantic-world1.jpg`, `semantic-world2.jpg`, `semantic-world2b.jpg` (left RGB, right class colours).

## 4. Tests

`node --import ./tools/test-scene.mjs --test tests/sensors113.test.mjs`: 16 of 16 (geodesy, quaternions, rest, grade and bank, braking and circle, 60 s integration in five worlds, hash equality, determinism, noise statistics and quantisation, saturation, GNSS rate/latency/grades/garage outage/sky view, cost, class table, actor rules, mesh rules, PNG round trips). The browser parts (render pass, panel, recording rows, zip) were run by hand in headless Chrome; they have no automatic test.

## 5. Open points and what does not work

- Not done: Python bridge / gym path (`gym/` was off limits for this task). Radar: not built, as asked.
- The headline sensor numbers were checked on public pages (section 2); the PDFs were not read page by page, and bias instability, turn-on, scale, cross-axis, correlation times, GNSS latency, float figures and the white/correlated split are assumptions.
- First world, kinematic physics has flat ground: altitude changes only on garage ramps and in the rigid mode. The first-world viaduct underpass in the west and tunnels of the second world are not outages; only garage, the three bridges and the house-based sky view.
- GNSS outage returns `null` (no message), not a message with status -1.
- No magnetometer, no wheel odometry, no engine vibration on the IMU (the road bumps of `ride.js` and the rigid body are in the signal).
- Semantic: bays and arrows in the garage are lane marking now (rule `g:garage-paint`, garage only). Cones and bicycle racks are `static` on purpose (that is the Cityscapes class for them); movable things (ball, carton, wheel, fox) are `dynamic`. Remaining mistakes: stone retaining walls are `wall` only where the texture is named, towers and lamp poles in the first world are still decided by shape (`g:`). Rig cameras with lens distortion (`optics:true`) are rendered as a pinhole, so they do not line up with a distorted RGB picture. The ego car in `view` mode has instance 65535, in rig mode it is hidden.
- Class rules are tuned on the 25 views listed; a new asset with an anonymous mesh will fall to a `g:` rule. Add a name or texture rule in `semantic-classes.js`, run `render(sim,{debug:true})` and look at `groups`.
- Replay shows the recorded IMU and GPS row of the current frame in a small box (`#insReplay`, `studio.hud`, `insReplayRow`/`insReplayText`). Checked on 23 December in Chrome with a real recording that was opened again. The receiver is slower than the pictures, so the box and the live panel show the last fix with its age (at most two seconds back) instead of "no fix". The box stands above the speedometer.

## 6. Follow-up round (names at the source, unknown objects)

- Names added at the source (one line each, nothing reads them except the classifier): `signals112.js` names the groups `signal group`, the instanced heads `traffic light head`, the lenses `traffic light lens` and the mast mesh `signal pole`, so heads are class traffic light (19) and poles are class pole (17) in the second world. `world.js` (one line after the material definitions): `zebra marking`, `lane marking`, `steel pole`, `roof tiles`, `house wall`, `tower glass facade`.
- Rules: `forms.jpg` is building; raised low barrier tops are fence; a name that holds `rack`, `bin`, `bench`, `planter`, `hydrant`, `bollard`, `cone` is static; garage floor paint is lane marking; `\btrees?\b` replaces the plain substring (the old rule made "unitree" and "street ..." vegetation).
- **Unknown named objects (the robot hall):** every name that no rule knows falls through to the shape rules (`g:` ...), and when nothing fits the pixels get class 0, never an exception (test `mesh rules`). Robot parts named `unitree`, `humanoid`, `robot`, `g1`, `h1`, `h2`, `pelvis`, `_hip_`, `torso_link` are class person (humanoids), `quadruped`, `go2`, `b2` dynamic; robot actors with a `rasterId` are person through `actorClass('robot')`. Buildings with `hall`, `station`, `garage` in the name are building. If the hall adds its own materials, give the mesh or material a name with one of these words and it is exact.
