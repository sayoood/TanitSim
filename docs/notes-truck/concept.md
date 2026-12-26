# Hall 5, the truck hall: concept

State: 2026-12-26. Written before the final trainings. The results are in [the paper](paper/main.pdf), a short table is in [hall-5.md](../coordination/hall-5.md).

## 1. The question

In hall 4 one model drives a car: a looking brain that reads the road and three mirrors, and a second network for hands and feet. **Can the same model learn to drive a 40 t road train without being trained from zero, and without forgetting the car?**

A truck is not a bigger car. Four things change at the same time:

| | Car (hall 4) | Road train (hall 5) |
|---|---|---|
| Length, width | car size | 16.50 m, 2.55 m, bends in the middle |
| Path in a turn | rear wheels follow closely | the trailer cuts the corner by metres |
| Braking, pulling away | at once, strong | air brake with delay, weak engine, tips over in fast bends |
| View behind | one inside mirror, two outside mirrors | no inside mirror, four large side mirrors, two mirrors for the area next to and in front of the cab |
| Wheel | steep, 300 mm (at 78 % scale) | flat, 351 mm (at 78 % scale, 450 mm in the real truck), more turning for the same bend |

## 2. The idea: vehicles between car and truck

One number, `lam`, describes the vehicle. `lam = 0` is the car of hall 4, `lam = 1` the road train. There are 17 steps. Every quantity (size, axles, trailer, delay of the brake, tipping limit, mirrors, wheel, pedals) moves with it.

1. **Start from the car model.** The brain gets 16 more inputs that describe the vehicle. Their weights start at 0 and they are 0 for the car. So at the first moment the model does exactly what it did in hall 4.
2. **A frontier moves from the car to the truck.** Half of the tries happen in the newest vehicle, the other half in all vehicles before it. When the newest vehicle is driven well enough, the frontier moves on.
3. **The car stays in the training.** This is meant to prevent forgetting.
4. **Hands and feet in the same way.** Nine driver places between car and truck, each with its own wheel size, tilt, position, moment of inertia, friction and pedal stiffness.
5. **An anchor to the car driver.** While a brain learns, it is held near the brain of the car. The hold is full in the car and falls to nothing in the road train, for hands and feet with the third power of the distance to the truck. Without it, rare and fast movements of the car were forgotten (see section 3a).

**The idea of bodies in between is not ours.** [REvolveR](https://arxiv.org/abs/2202.05244) (ICML 2022) changes one robot step by step into another and trains the policy along the way; [HERD](https://arxiv.org/abs/2212.04359) and [Meta-Evolve](https://arxiv.org/abs/2405.03534) go on from there. Others train one policy for many bodies: [McARL](https://arxiv.org/abs/2505.18418), [URMAv2](https://arxiv.org/abs/2509.02815), [Towards Embodiment Scaling Laws](https://arxiv.org/abs/2505.05753). The pull towards an older policy is known from [Kickstarting](https://arxiv.org/abs/1803.03835). Learned driving of a truck with a trailer exists as well: [Hoel et al.](https://arxiv.org/abs/1803.10056) (speed and lane), [Attard and Bajada](https://arxiv.org/abs/2401.04980) (roundabout).

What is different here: the thing that grows is not the robot but **what it operates**, with vehicle, driver place, forces and mirrors at the same time; the old skill has to stay; and gaze, hands and feet are learned. Three searches on 2026-12-26 found no work that carries a learned driver from a car to an articulated truck. That is not a proof that there is none.

## 3. What is compared

Same number of decisions, three seeds each:

| Way | Question it answers |
|---|---|
| Car model without training | How far does the car skill reach? |
| From zero in the truck | Is the car model worth anything? |
| Car model, trained only in the truck | Are the steps in between worth anything? |
| Car model, moving frontier | Our proposal |

For all of them: success in the truck, success in the car afterwards, success in four vehicles that were never trained (van, 12 m bus, tractor without trailer, longer trailer of 17.8 m), and where the robot looks as the vehicle grows. Then without the wide-angle and close-range mirrors, and the right turn with cyclists on its own.

If the proposal does not win, the paper says so.

## 3a. What the first trainings taught us

| Problem | Cause | Remedy |
|---|---|---|
| The brain stopped following the car ahead in small vehicles | It paid to make way for an ambulance that was not there | Price for making way without need raised from 1.2 to 3 |
| The skill of the car faded | Means and scales of the inputs moved with the vehicle | They stay those of the car |
| Success in a truck looked better than it was | Tests of 25 s ended before the turn | Drives of 75 s, up to 58 s for one situation, discount .995 instead of .99 |
| Mirrors of the truck showed nothing | Objects look up to five times smaller in them, and the detector got the picture at 366 pixels per radian | In a mirror the detector also gets the part around the glass three times finer. The camera of the robot has about 1400 |
| Robots lost the wheel | At the cut between two situations the wheel was still turned far | The wheel is handed over: it goes back at a human speed while the next situation already runs. The same rule for all vehicles |
| Robots lost the wheel again, only in the car | In late training 5 % of the practice was in the car, and passing a van there turns the wheel with more than 600 degrees per second in the fastest moments | Anchor to the car driver for hands and feet, too |
| Robots lost the wheel in the tractor without trailer, which nobody had trained (10 to 30 times per hour) | Two reasons. Its wheel is the large one of the road train, but it was turned as fast as in a van. And hands and feet had practised little with vehicles that answer quicker than their seat suggests | The fastest turn now belongs to the wheel, not to the length of the vehicle. In 60 % of the practice (before: 30 %) another vehicle of the family answers to the same wheel and pedals. Better, but not solved: 4.9 per hour in the final test of three trainings |
| Robots lost the wheel in the city bus, also never trained (21 per hour) | **Our bus was wrong.** Its front wheels turned by 34 degrees at most, a turning circle of 26 m. In the roundabout it stood at the end stop and swung to the other one | Turning circle as in the data sheet of a real 12 m bus. 1.7 per hour in the final test. The bus is only used in tests, so no training was touched; every way of learning is measured with the corrected bus |

## 4. Numbers and sources

Kinds of source: **M** manufacturer, **R** regulation, **S** scientific, **W** only seen in a search extract, **D** own calculation, **A** assumption.

| Quantity | Value used | Kind | Source |
|---|---|---|---|
| Length, width, height, weight | 16.50 m, 2.55 m, 4.00 m, 40 t | R | [96/53/EC](https://eur-lex.europa.eu/eli/dir/1996/53/2019-08-14) |
| Turning ring | 12.50 m outside, 5.30 m inside, also for buses | R | same; (EU) 1230/2012, Annex I, part B, point 7.3.1, read in the [British copy](https://www.legislation.gov.uk/eur/2012/1230/annex/I) |
| Wheelbase of the tractor | 3.70 m | M | [Volvo FH 4x2](https://stpi.it.volvo.com/STPIFiles/Volvo/ModelRange/fh42t3a_gbr_eng.pdf), 13.4 m turning circle between kerbs |
| City bus 12 m: wheelbase, overhangs, turning circle | 5.90 m, 2.7 and 3.4 m, 22.97 m between walls (mean lock 43.5 degrees) | M | [Mercedes-Benz Citaro, technical data](https://www.mercedes-benz-bus.com/de/de/models/citaro/facts-citaro.pdf) |
| Kingpin to middle axle of the trailer | 7.63 m | M | [Krone Profi Liner](https://www.krone-trailer.com/fileadmin/media/downloads/EN/Pritschensattelauflieger/Datenblaetter/Profi_Liner/Profi_Liner_4-CS_GB.pdf) |
| Steering wheel | 450 mm (451 mm for an exact 351 mm at 78 %) | M | [Volvo FH](https://www.volvotrucks.co.uk/en-gb/trucks/models/volvo-fh/specifications.html): 450 or 500 mm |
| Tilt of the wheel | 35 degrees | A | Volvo gives an adjusting range of 28 degrees, Mercedes 10 to 42 (W) |
| Steering ratio | 20 : 1 in the middle (car 15 : 1) | S | [Tagesson 2014](https://publications.lib.chalmers.se/records/fulltext/206138/206138.pdf), table 3.1, read on 2026-12-26. The same table has a wheel radius of 0.225 m for the tractor |
| Torque at the wheel, real truck | 80 km/h: 2.4, 3.5, 4.1 and 4.85 N m at 10, 20, 30 and 50 degrees; on the way back 1.1, 2.0 and 2.7 N m at 20, 30 and 50; so 1.1 to 1.3 N m of friction. 90 degree turns: 7 to 8.5 N m, for a moment 11 and 19 at the end stop | S | Tagesson 2014, figure 3.1; [Peter 2012](https://odr.chalmers.se/server/api/core/bitstreams/8b9e6c75-b7c1-4130-a337-bac922294742/content) (Chalmers and Volvo Trucks, a Volvo FH on the test track), pages 53 and 157. Read by eye from printed curves |
| Moment of inertia of the wheel, real truck | 0.10 kg m² | A | no measured value for a truck found. Car wheel (0.06), grown with the third power of the radius |
| Understeer of the tractor | 0.08 rad per g (car of hall 4: 0.03) | S | Tagesson 2014, table 3.1 |
| Slip angle of the trailer tyres | 0.15 rad per g | A | one divided by a cornering coefficient of 6.7 per rad |
| Brake pressure 75 % | within 0.6 s, trailer 0.4 s; used: 0.35 s delay | R, A | [UN R13](https://eur-lex.europa.eu/eli/reg/2016/194/oj) |
| Full braking | 6.5 m/s² (at least 5.0 required) | A, R | same |
| Brake pedal, real truck | 57, 115, 190, 338 and 435 N after 22, 42, 62, 82 and 109 mm; at most 700 N allowed | S, R | Peter 2012, figure 36; UN R13 |
| Throttle, real truck | 40 N at the end | S | recommended: 18 to 45 N (Dreyfuss, quoted in Peter 2012, page 22) |
| Pulling away | planned with 0.75 m/s², at most 1.0. Speed 3 s after the start 2.0 m/s (measured 2.8, 85th percentiles 2.1 and 3.8), after 12 s 8.8 m/s (6.9; 4.5 and 8.9); first 25 m in 8.5 s (8.3) | S | [SAE 2020-01-0882](https://www.jsheld.com/uploads/Acceleration-of-Left-Turning-Heavy-Trucks.pdf), figure 14. A real truck is quicker at first and slower later |
| Sideways acceleration in turns | about 0.12 g at the peak | S | same, table 4: peaks 0.114 g (after a stop) and 0.150 g (rolling) |
| Tipping limit | 3.4 m/s² sideways (0.35 g). A typical tank trailer has 0.35 g, box trailers have 0.25 to 0.5 g depending on the load | S | [UMTRI-99-19](https://comt.ca/english/programs/trucking/Stability/UMTRI%20Rollover%20of%20Heavy%20Commercial%20Vehicles%201999.pdf), [FHWA-RD-89-226](https://rosap.ntl.bts.gov/view/dot/68271/dot_68271_DS1.pdf) |
| Height of the eyes | 2.45 m | A | no European value found; American cabs: 2.72 m on average |
| Eyesight for a truck licence | 0.8 in the better eye, 0.1 in the other | R | [2006/126/EC, Annex III, 6.4](https://www.legislation.gov.uk/eudr/2006/126/annex/III) |
| Turning right in town | walking pace above 3.5 t when cyclists or pedestrians must be expected | R | [StVO, section 9(6)](https://www.gesetze-im-internet.de/stvo_2013/__9.html). The robot drives faster than that, see section 5 |
| Camera of the robot | 69 x 42 degrees, 1920 x 1080: 1397 pixels per radian in the middle | M | [RealSense D435i](https://www.intelrealsense.com/depth-camera), named by sellers as the head camera of the G1; not confirmed by Unitree |
| Mirrors | fields of classes II, IV, V, VI | R | [UN R46](https://eur-lex.europa.eu/eli/reg/2014/46/oj) |

The mirrors are calculated with single light rays on curved glass (`gym/tools/truck-mirrors.py`). Main and wide-angle mirrors cover the required fields. **The front and kerb mirrors are joined into one view that covers 88 % of the required area**, so this part does not meet the regulation completely.

### Forces of the robot's wheel and pedals

The Unitree G1 is 1.32 m tall, so the driver place is built at 78 %. Angles and times are those of the real truck. A force counts 0.78³ = 0.47 times, a torque, a stiffness and a moment of inertia 0.78⁴ = 0.37 times. So a force keeps its ratio to the weight of the driver: the robot has 34 kg, 0.47 times a person of 72 kg.

**Corrected on 2026-12-26.** The owner asked whether wheel, forces and dynamics are those of a real truck. They were not everywhere. `gym/tools/truck-real.py` now compares them with the measured curves, and `tests/truck.test.mjs` does the same with the driver place that the page loads.

| Converted to the real truck | Before | Now | Measured |
|---|---|---|---|
| Wheel, outside | 450 mm | 450 mm | 450 or 500 mm |
| Friction of the wheel | 0.22 N m | 1.2 N m | 1.1 to 1.3 N m |
| Torque at 80 km/h, 30 degrees | 3.3 N m | 3.9 N m | 4.1 N m |
| Torque in a tight turn | 4.0 N m | 7.4 N m | 7 to 8.5 N m |
| Moment of inertia of the wheel | 0.15 kg m² | 0.10 kg m² | none found, estimate 0.10 |
| Brake pedal, end | 168 N, evenly stiff | 443 N, gets stiffer | 435 N, gets stiffer |
| Throttle, end | 55 N | 40 N | 18 to 45 N |
| Understeer of the tractor | 0.033 rad/g | 0.08 rad/g | 0.08 rad/g |
| Trailer at speed | ran further inwards (wrong sign) | runs further outwards | outwards |

The numbers in the simulation:

| | Car | Truck |
|---|---|---|
| Outer diameter of the wheel | 300 mm | 351 mm |
| Tilt | 14 degrees | 35 degrees |
| Moment of inertia | 0.022 kg m² | 0.038 kg m² |
| Spring to the middle | 0.22 N m/rad | 0.80 N m/rad |
| Damping | 0.045 N m s/rad | 0.10 N m s/rad |
| Friction | 0.025 N m | 0.44 N m |
| Self-aligning torque | `ffb · min(0.4 + 0.06 v, 1.4) / (1 + 1.25 \|angle\|)` | `ffb · min(0.9 + 0.0227 v, 1.4) / (1 + 3.57 \|angle\|)` |
| Stiffness of the throttle | 7.0 N m/rad | 8.0 N m/rad |
| Stiffness of the brake | 15.6 N m/rad | 45 N m/rad at the start, 90 from 0.33 rad on |

`ffb` is a number between 0.5 and 4 N m/rad, new for every drive: loads, roads and power steering differ.

## 5. What is simplified

- **Steering by wire, without changing the grip.** The robot turns the wheel by at most 149 degrees to each side with both hands on the rim. A real truck needs more than four turns from stop to stop. Turning hand over hand is a possible next step, not part of this hall.
- Driving in lanes and at junctions. No driving backwards, no docking.
- The trailer follows its coupling; the slip of its tyres is one constant. Tipping is a limit on the sideways acceleration, not a rolling body.
- Turning right is planned at 13.7 km/h (15.5 km/h in the car). German law asks for walking pace there above 3.5 t. The traffic in the hall was built for the time gaps of hall 4; a slower turn is a next step.
- The robot starts seated. It does not climb into the cab.
- The robot is told the place and speed of what it can see, in the direct view or in the mirrors. It does not read camera pictures.
- The front wheels of the tractor turn by 31 degrees at most; the 13.4 m turning circle of the real one means about 39. With hands that stay on the wheel (149 degrees) and a ratio of 20 around the middle, more is not possible.

## 6. Limits that decide about "done"

From the handover: each skill at least 95 % of 512 tries with noise, pushes and changing friction; the whole mission at least 85 %; the check in a second simulator (MuJoCo) is reported, and below 70 % the cause comes first; three seeds; no part more than 5 mm inside another; halls 1 to 4 unchanged.

The looking brain of the car reaches 83.8 % on its 11 situations. For the truck the honest yardstick is the best yardstick driver in the same situations, given next to every result.
