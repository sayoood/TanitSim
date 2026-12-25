# Hall 5, the truck hall: concept

State: 2026-12-25. Written before the final trainings. Results are in `gym.md`, not here.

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

Related work changes the body of a robot in steps or trains one policy for many bodies: [McARL](https://arxiv.org/abs/2505.18418), [URMAv2](https://arxiv.org/abs/2509.02815), [Towards Embodiment Scaling Laws](https://arxiv.org/abs/2505.05753). One search found no work that carries a driving policy from a car to an articulated truck. That is a weak statement and must be checked again before the paper claims anything.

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

## 4. Numbers and sources

Kinds of source: **M** manufacturer, **R** regulation, **S** scientific, **W** only seen in a search extract, **D** own calculation, **A** assumption.

| Quantity | Value used | Kind | Source |
|---|---|---|---|
| Length, width, height, weight | 16.50 m, 2.55 m, 4.00 m, 40 t | R | [96/53/EC](https://eur-lex.europa.eu/eli/dir/1996/53/2019-08-14) |
| Turning ring | 12.50 m outside, 5.30 m inside | R | same |
| Wheelbase of the tractor | 3.70 m | M | [Volvo FH 4x2](https://stpi.it.volvo.com/STPIFiles/Volvo/ModelRange/fh42t3a_gbr_eng.pdf), 13.4 m turning circle between kerbs |
| Kingpin to middle axle of the trailer | 7.63 m | M | [Krone Profi Liner](https://www.krone-trailer.com/fileadmin/media/downloads/EN/Pritschensattelauflieger/Datenblaetter/Profi_Liner/Profi_Liner_4-CS_GB.pdf) |
| Steering wheel | 450 mm (451 mm for an exact 351 mm at 78 %) | M | [Volvo FH](https://www.volvotrucks.co.uk/en-gb/trucks/models/volvo-fh/specifications.html): 450 or 500 mm |
| Tilt of the wheel | 35 degrees | A | Volvo gives an adjusting range of 28 degrees, Mercedes 10 to 42 (W) |
| Steering ratio | 20 : 1 in the middle | S | [Tagesson 2014](https://publications.lib.chalmers.se/records/fulltext/206138/206138.pdf), table 3.1 |
| Torque at the wheel | 2 to 4 N m | S | [Shyrokau 2015](https://repository.tudelft.nl/file/File_4e12e1a4-2f57-4fb0-9706-6082781c7156), [Ashok Kumar and Erikmats 2023](https://odr.chalmers.se/bitstreams/30581386-25e0-41ab-8d56-a52b2cd44413/download) |
| Brake pressure 75 % | within 0.6 s, trailer 0.4 s; used: 0.35 s delay | R, A | [UN R13](https://eur-lex.europa.eu/eli/reg/2016/194/oj) |
| Full braking | 6.5 m/s² (at least 5.0 required) | A, R | same |
| Brake pedal force | at most 700 N in the real truck | R | same |
| Pulling away, loaded | 0.8 to 1.0 m/s² | S | [SAE 2020-01-0882](https://www.jsheld.com/uploads/Acceleration-of-Left-Turning-Heavy-Trucks.pdf) |
| Tipping limit | 3.4 m/s² sideways (0.35 g) | S | [UMTRI-99-19](https://comt.ca/english/programs/trucking/Stability/UMTRI%20Rollover%20of%20Heavy%20Commercial%20Vehicles%201999.pdf), [FHWA-RD-89-226](https://rosap.ntl.bts.gov/view/dot/68271/dot_68271_DS1.pdf) |
| Height of the eyes | 2.45 m | A | no European value found; American cabs: 2.72 m on average |
| Mirrors | fields of classes II, IV, V, VI | R | [UN R46](https://eur-lex.europa.eu/eli/reg/2014/46/oj) |

The mirrors are calculated with single light rays on curved glass (`gym/tools/truck-mirrors.py`). Main and wide-angle mirrors cover the required fields. **The front and kerb mirrors are joined into one view that covers 88 % of the required area**, so this part does not meet the regulation completely.

### Forces of the robot's wheel and pedals

The Unitree G1 is 1.32 m tall, so the driver place is built at 78 %. Its arms and ankles are weaker than those of a person. The forces are therefore scaled to the robot; they are **not** the forces of a real truck.

| | Car | Truck |
|---|---|---|
| Outer diameter of the wheel | 300 mm | 351 mm |
| Tilt | 14 degrees | 35 degrees |
| Moment of inertia | 0.022 kg m² | 0.055 kg m² |
| Spring to the middle | 0.22 N m/rad | 0.30 N m/rad |
| Damping | 0.045 N m s/rad | 0.10 N m s/rad |
| Friction | 0.025 N m | 0.08 N m |
| Stiffness of the throttle | 7.0 N m/rad | 11.0 N m/rad |
| Stiffness of the brake | 15.6 N m/rad | 34.0 N m/rad |

## 5. What is simplified

- **Steering by wire, without changing the grip.** The robot turns the wheel by at most 149 degrees to each side with both hands on the rim. A real truck needs more than four turns from stop to stop. Turning hand over hand is a possible next step, not part of this hall.
- Driving in lanes and at junctions. No driving backwards, no docking.
- The trailer follows exactly (kinematic). Tipping is a limit on the sideways acceleration, not a rolling body.
- The robot starts seated. It does not climb into the cab.
- The robot is told the place and speed of what it can see, in the direct view or in the mirrors. It does not read camera pictures.

## 6. Limits that decide about "done"

From the handover: each skill at least 95 % of 512 tries with noise, pushes and changing friction; the whole mission at least 85 %; the check in a second simulator (MuJoCo) is reported, and below 70 % the cause comes first; three seeds; no part more than 5 mm inside another; halls 1 to 4 unchanged.

The looking brain of the car reaches 83.8 % on its 11 situations. For the truck the honest yardstick is the best yardstick driver in the same situations, given next to every result.
