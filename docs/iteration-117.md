# Real eyes, a cabin mirror and a new cabin

[Watch the film, 9:00 min](../evidence/TaniWorld-0118-film-1080p.mp4) · [Technical report (PDF)](../reports/TanitSim%20technical%20report.pdf) · [Poster: all AI methods](../reports/TaniWorld%20AI%20methods%20poster.pdf) · [Notes on hall 4](notes-117/gym.md) · [Notes on the cabin](notes-118/cabin.md) · [Imagers with sources](notes-118/imagers.md) · [Tests](../evidence/gym118/tests.txt)

This part of build 0.118.0 changes hall 4 (robots that learn where to look), the cabin, the vehicles of the street, and the cameras of the whole simulator. The integration hall with charging is described in [iteration-118.md](iteration-118.md).

## What was wrong in your screenshots

| Seen | Cause | Now |
|---|---|---|
| The bus drives in the wrong direction | Its model is stored facing backwards, and its lamps had swapped names. **The coach of the main simulator drove backwards too, in all builds so far.** | Turned, lamps correct, in both places. A test checks lamps and direction for every vehicle |
| The cyclist is stiff and turned the wrong way | One rigid model, coloured by height | Scanned people (Rocketbox, free licence) on 4 bikes and 3 motorcycles and scooters, and 6 walkers. They pedal, wheels turn, the pace follows the speed |

[Coach before and after](../evidence/gym117/coach-before-after.jpg)

## Robots with real eyes

Until now the robots recognised every car in their view without a fault. Now a small detector does it, from the live picture of their eyes.

| Detector on 6,976 test pictures it never saw | |
|---|---|
| Found, up to 50 m away | 84 % |
| Found, all distances | 75 % |
| Found in the mirrors | 63 % |
| Typical error of the distance | 3.7 % |
| Typical error of the speed | 0.4 m/s |
| Kind correct | 93 % |
| Signs and traffic lights correct | 92 % |
| Invented things | 5 in 100 pictures |

It has 0.42 million parameters and runs in the browser without a library. Weak points: people beyond 20 m (39 % and less) and anything small in rain or fog.

**In the loop, 440 situations each:**

| The robot sees with | Right |
|---|---|
| The real detector | **73 %** (± 2) |
| The error model of the training | 84 % (± 2) |
| Perfect eyes | 87 % (± 2) |

So 11 points are still open between model and real detector. Most is lost in the roundabout (41 instead of 85 %), when turning left (57 instead of 86 %) and with the ambulance (67 instead of 97 %). First the gap was hidden; three causes were found and repaired: errors last for seconds, the speed of crossing cars was missing, and the memory believed too much ([details](notes-117/gym.md)).

## New situations

Hall 4 had six situations in daylight, now it has eleven, in day, dusk, night, rain and fog: **turn left, zebra crossing, pass an obstacle, roundabout, make way for an ambulance** are new. Pedestrians, cyclists, motorcycles, vans and coaches take part.

**Cabin mirror:** the robots can look into it as a sixth place. It shows the road straight behind the car.

## Results

The goals you named: **no rules needed, shorter looks, same safety.** All brains below drove the same new traffic (seed 777, about 16,000 situations).

| Head | Right | Eyes off the road | One look |
|---|---|---|---|
| **Learned by itself (brain of the hall)** | **82 %** | **5 %** | **0.6 s** |
| The same after its first training step | 78 % | 11 % | 1.1 s |
| Taught like in a driving school | 82 % | 32 % | 1.2 s |
| Always the same round | 77 % | 75 % | 1.4 s |
| Only the road ahead | 78 % | 0 % | – |
| Limit: told about everybody | 92 % | – | – |

- **As good as the driving-school rules, with one sixth of the time off the road.** No rule about looking was given.
- **Looking pays where it is needed:** in lane change to the left, merging, crossing and turning right, 79 % go right with a free head and 69 % with a fixed one.
- **Before a change to the right lane it looks right in only 34 to 50 % of the cases**, because it brings nothing there: fixed and free head are equal (84 and 85 %).
- **With the whole body** (hands turn the wheel, feet press the pedals): 79 %, mean of two runs with 64 robots for 5 minutes each.
- These numbers cannot be compared with the 97 % of build 0.116: there the robots saw without errors, by day, in six situations.

## Cabin

Rebuilt after your photographs of the real car. [Before and after](../evidence/cabin118/before-after.jpg), [wide view](../evidence/cabin118/wide.jpg), [at night](../evidence/cabin118/night.jpg).

| You saw | Cause | Now |
|---|---|---|
| Glitch on the left | A loose tube ran through the mirror screen, and two plates stuck out beside it | Mirror screen, vent, handle and door are one shape. A test looks from the driver's eye and fails if anything stands in front of a screen |
| Display without smooth curves | A rounded rectangle | One curved panel with pointed ends and a real edge, like in the photo |

- **One line** runs from the left rear door along the dashboard to the right rear door. All parts follow it: metal band, fabric with double seam, light line, armrests (`src/a6-front.js`).
- **New parts:** centre vent, console with start button, gear selector and charging tray, screen for the passenger, wheel that is flat above and below, with the TaniWorld symbol.
- **Displays** in the layout of the real car, with live values: speed, traffic sign, map, next turn.
- **At night** the light inside goes down with the light outside.
- **Found on the way:** the roof LiDAR of the A6 fell through the glass roof and stood on the centre console. It is on the roof now.

The Q4 has the same cabin. Hall 4 and hall 3 have the new wheel and dashboard of this build, halls 1 and 2 keep the old ones.

## Cameras like in real cars

**Camera look** (panel "Cameras & drone") works for the main view, for every recorded camera, and for the eyes of the robots. You can set noise, lens distortion, colour fringes, darker corners, blur and sharpening separately, from 0 to 3 times the preset. "Off" is one of the choices, and it is the start value.

**Every camera has its own imager** (panel "Cameras & drone", **Imager**). Choose from 13 real automotive image sensors:

| Maker | Imagers |
|---|---|
| Sony | IMX735 (17.4 MP), IMX728 (8.4 MP), IMX490 (5.4 MP, noise **measured**), IMX390 (2.5 MP) |
| onsemi | AR0823AT, AR0820AT (8.3 MP), AR0233AT (2.6 MP), AR0147AT (1.3 MP) |
| OmniVision | OX08B40, OX08D10 (8.3 MP), OX03C10 (2.5 MP) |
| Samsung | ISOCELL Auto 1H1 (8.3 MP), ISOCELL Auto 4AC (1.2 MP) |

Also there: a cheap dash camera, the robot eye of hall 4, and "clean picture".

| What the choice changes | How |
|---|---|
| Resolution and reach | Picture sizes of this chip, focal length in mm, pixels per degree, height of a person 100 m away |
| Brightness range | Bright places burn out when the range is too small |
| LED flicker | Traffic lights can be dark in single pictures. The mode against it (LFM) can be switched per camera |
| Noise, lens, colour | As above, adjustable |

- **Compare imagers** shows the same moment through six imagers.
- **Six cameras with real imagers** is a ready rig.
- The recording says for each camera which imager it had, and which numbers are estimates.
- **Honest:** size, pixel size and range are published for most parts. Electrons, noise and lens are estimates, except for the IMX490. Rolling shutter is not simulated. [Table with sources](notes-118/imagers.md)
- **Bug fixed:** an exported rig lost the chosen cameras.

The noise in the picture matches the formula of the sensor within 2 %, except near black. Sources and the list of estimates: [automotive-cameras.md](notes-117/automotive-cameras.md).

**Ideas from the realism video:** lens effects, sensor noise, and haze that is denser near the ground are built in, in the main view, in recorded cameras and in the eyes of the robots. Its fourth idea, a slightly shaking camera, is not. [Analysis](notes-117/realism-video.md).

## Speed

Measured on an RTX 4060 in Chrome at 1920 × 1080, nothing else running.

| | Time for one picture |
|---|---|
| New cabin, driver's view on the boulevard | 24 to 26 ms, the old cabin needed the same |
| Camera look switched on | no measurable change (up to 0.7 ms) |
| Main simulator from behind, boulevard | 20 to 23 ms |
| Main simulator from behind, simple road | 9 ms |
| Halls 1 to 4, average | 16.7 ms = 60 pictures per second |
| Hall 4 with the real detector | 16.7 ms on average, slowest 5 %: 27 ms |

On the boulevard, the driver's view stays below 60 pictures per second (about 40), because the mirrors are drawn too.

## Honest limits

- The training uses an error model of the detector, measured on test pictures. Only the robot in front of the visitor sees with the real detector. In the loop with the real detector it is 73 instead of 84 % (see above).
- The detector knows only our rendered pictures. It was not tested on photos.
- The base G1 has no neck. The robot shown is a G1 with neck (G1+), ±110°.
- All situations are short scenes of up to 26 seconds.
