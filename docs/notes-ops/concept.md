# Operation center: concept

Order of the owner, 30 December 2026. Laptop agent, branch `ops-center`.
Written before the first line of the engine and before the first measurement.

## What it is

A new hall in TaniWorld, west of Little Germany on the Waldweg. From here people supervise three kinds of driverless systems:

| System | Task | Model |
|---|---|---|
| Robotaxi "TanitTaxi" | Bring people from A to B | own design, Blender |
| Delivery bot "TanitBot" | Bring goods from A to B on the pavement | own design, Blender |
| Humanoid, Unitree G1 and H1 | Walk from A to B | models of hall 1, real walking motion |

The mode is off by default. The user or an agent switches it on and sets the numbers.

## Two remarks about the law

1. **UN R158 is not the rule for automated driving.** It is the rule for reversing: what a driver must see behind the car. The new rule for automated driving systems is **UN R185** (OJ L 2026/2601, 3 December 2026). The center follows R185. It also covers R158, because taxis and bots drive backwards out of a parking space.
2. **German law gives no maximum number of vehicles for one person.** It says "without delay". So the study must find the number, with limits that we fix ourselves (below).

The full list "duty → function → record → test" is `src/ops-law.js`. The document `law.md` is made from it.
Remote driving is another law with its own licence, one vehicle for one person. Our operators never steer.

## One engine, two speeds

- **World**: every system really moves, on the lanes and pavements of TaniWorld, with the traffic, the lights and the people. Used for the picture, the sensors and the films.
- **Fast**: the same missions, operators, events and releases, but the way is only a time. Used for days and weeks and for the study. The times come from the world mode and are compared with it.

Everything is deterministic: same seed, same result.

## The life of a taxi mission

Reservation → assignment to a taxi → an operator confirms → drive to the guest → stop at the kerb → identity check, door opens → guest gets in, belt, door closes → drive → stop at the kerb → guest gets out → drive to a free parking space or a charger → wait → next mission.

Bots: order → load at the shop → way on the pavement → crossings → recipient opens the lid → back. Humanoids: walk from A to B, wait, next.

## Operators

An operator has a group of `n` systems. They do four kinds of work: answer requests, confirm missions, make rounds over their systems, write down what happened. The model:

- Time for a request = time until they are free + time to understand the situation + time to act.
- Time to understand grows with the time since the last look at this system.
- Tired people are slower: longer shifts, night hours, no breaks.
- Under time pressure people make more mistakes. The vehicle checks every release again (veto).
- Two ways of work are compared: **own group** and **shared pool**.

## Events: random, systematic and hunting

Three sources, the mix is a setting:

1. **Random**: a Poisson process with rates per kilometre and hour. Rates depend on weather, light, place and time. Events also come in bursts, for example when heavy rain hits the whole fleet at once. Bursts are what brings operators to their limit.
2. **Systematic**: a list of points that fills the space of each scenario evenly (Halton sequence). So rare corners are tried too.
3. **Hunting**: new cases close to the last failures and near misses of the current software. This finds the border of what the software can do.

**No event has a fixed result.** Speed, distance, reaction and brakes decide whether there is a contact.

## Incident room

For each contact and each critical event:

1. Record from 7 s before to 7 s after, protected by a chain of check sums.
2. Replay from the record, with speed, distance and time to collision.
3. The same case with a careful human driver (model of UN R157: 0.4 s to see the risk, 0.75 s delay, 0.774 g).
4. **What if?** Each breach of a duty is repaired alone and together with the others. From this follows how much each side caused (Shapley value).
5. First legal view: who pays, which paragraph, which limit, what is still open.
6. Reports: first notice, 30-day report, yearly summary.
7. Consequences: lock, new rule, training, notice to others.

This is a first assessment by a simulation. It is not legal advice.

## Scenario room and weekly release

All critical cases stand in a visible library. Once a week:

1. Cases of the week go into the library.
2. The rules of the software (speeds, distances, waiting times) are searched again, with all stored cases and new variants.
3. **Gate**: no stored case may get worse.
4. Shadow test beside the old version, then 5 %, 25 %, 100 % of the fleet.
5. If the numbers get worse the old version comes back.

## Own ideas that fit

- **Weather plan**: with a storm coming, the center reduces the fleet before the storm, not in it.
- **Ground a version**: one order stops all vehicles with one software version (R185 no. 6.1.4.4).
- **Rescue line**: fire brigade and police get the state of a vehicle and can make it safe.
- **Attack drill**: commands without a signature are sent on purpose. They must be refused.
- **Yearly exam** of the operators with simulated faults (AFGBV § 14).
- **Live check of the law**: a wall that shows for each duty whether it is fulfilled now.
- **Second center**: when a link or a site fails, another group takes over.
- **Handover of a shift** with overlap, because open cases get lost there.
- **Charging plan**, so that not all taxis charge at the evening peak.

## Limits, fixed on 30 December 2026 before the first measurement

### How many systems can one operator watch?

The number `n` is accepted when all lines hold for a shift of 8 hours, with the unfavourable end of the 95 % range over at least 20 seeds:

| No. | What | Limit |
|---|---|---|
| L1 | Red requests (contact, passenger in danger, switch off, safe stop with passengers): first action | within 10 s in 95 % |
| L2 | Amber requests (release, blocked way, door, link): first action | within 30 s in 95 % |
| L3 | Share of the shift with work | at most 70 % |
| L4 | Wrong releases, before the veto of the vehicle | at most 2 % |
| L5 | Silent faults that nobody reports: noticed | within 120 s in 90 % |

The result is a range over the assumptions, not one magic number.

### Engine

| No. | What | Limit |
|---|---|---|
| E1 | One week, 100 systems, fast mode, this laptop | at most 10 s |
| E2 | Same seed twice | same check sum |
| E3 | World mode, 12 taxis, 10 bots, 4 humanoids, 1 hour | no overlap of bodies that is not a stored event |
| E4 | Missions that end or have a written reason | 100 % |
| E5 | Trip time, fast against world, median | within 10 % |
| E6 | TanitBot | at most 6 km/h, never on the carriageway outside crossings |

### Learning

| No. | What | Limit |
|---|---|---|
| R1 | Release that makes a stored case worse | never |
| R2 | Contacts on held-out cases after 6 weekly releases against frozen software | at least 50 % fewer, 95 % range without 0 |

### World and picture

| No. | What | Limit |
|---|---|---|
| W1 | Old roads, lanes, traffic places, pavements, objects | 0 differences |
| W2 | Mode off: result of the simulation | same to the last bit |
| W3 | Mode on (12, 10, 4): time for one step | at most 2 ms more |
| W4 | Mode on in Little Germany, quality Balanced | at most 15 % fewer pictures per second |

## Assumptions with sources

| Number | Value | Source |
|---|---|---|
| Request for help | one in 6 to 8 km, 80 % solved by the car itself | Cruise 2023, NBC New York |
| Share of time with help | 2 to 4 % | Cruise 2023, NBC New York |
| Vehicles for one agent on duty | about 43 (3000 vehicles, 70 agents) | letter of Waymo, 17 February 2026 |
| | 20, goal 30 | Pony.ai, 2025, press |
| Remote drivers | 2 vehicles good, 4 clearly worse | NC State University 2026 |
| Answer of an agent | "seconds"; one-way delay 150 ms, abroad 250 ms | letter of Waymo |
| Loss by late understanding | 36 % less capacity | Cummings and Mitchell 2008 |
| Injury crashes | 0.63 per million miles | Waymo safety hub, to September 2026 |
| Delivery bot | 697 × 569 × 571 mm, 35 kg, 10 kg load, 6 km/h | Starship, data sheets |
| Unitree G1 | 1.32 m, 35 kg, about 2 h battery | Unitree |
| Risk of death for a pedestrian | 1 / (1 + exp(6.9 − 0.090 v)), v in km/h | Rosén and Sander 2009 |

Everything that has no source is marked as an assumption in `src/ops-config.js` and can be changed.
Real requests for help are answered by the vehicle or by a pool, not by a fixed group. The study compares both.

## What was changed after the first measurements

The limits above were not touched. The way of measuring had faults, and these were repaired. All results from before were thrown away.

1. **Same amount of data for every size.** At first small groups were judged with fewer hours than big ones. Now every size gets 80 000 system hours.
2. **Bursts.** A heavy rain hit big fleets with more events for each system than small ones. Now the rate for one system is the same.
3. **Ways between the places** came from a small test grid. Now they are the real ways in TaniWorld, and the times come from the world mode.
4. **The start of the shift.** One check team signed one system every 1.5 minutes. In a fleet of 480 taxis only 189 were in service after five hours, so big groups looked easy to watch. Now the whole fleet is in service at the start and the daily checks are spread over the day.
5. **Wrong releases (L4)** are calculated from the exact probability of each release, not counted. Counting needed far more shifts.
6. **L1 and L5** are rare events. They are judged with one smooth curve over all sizes, with whole shifts drawn again for the 95 % range.
7. **Looking every 80 s** cannot keep L5 at any size. This result stays in the report. A second way with a look every 55 s was added.
8. **The storm.** The center took no new missions 30 minutes before a storm, but still started those that waited. So half of a busy fleet was on the road when the storm came, and all asked at once. In the row "twice as many missions" this looked like a limit of the operator (8 systems). It was a fault of the center. Now waiting missions are refused as well, and the whole study was measured again.
9. **Things that do not move (E3).** The first check compared the systems only with vehicles and people. A picture showed a customer half inside a shop front, so the check now also looks at houses, benches, bins, posts and trees. It found much: bots drove through benches, the path to the hall led through a corner house, two charging places had a roof column too close, some taxi stops had a bench at the door. All of this is repaired (see below), and every number that depends on the ways was measured again.
10. **The gate of a release (R1).** The gate tested at most 40 stored contacts and 24 near misses of each kind. In one of twelve fleets two older cases got worse and nobody saw it. Now the gate tests every stored case; a case that would get worse joins the search, and the search starts again. The library keeps the newest 900 cases (500 in the study with big fleets); when it is full, the oldest case without contact goes first.
11. **Robots that met in a narrow place (E4, E5).** In one hour of six the bots finished 9 missions instead of about 35. The robot with lower priority had to drive back, but a person stood behind it, so both waited. Now a robot that cannot drive back says so, and the other one does it. A person who stands between two robots turns round after a moment.
12. **Taxis in a full town (E3, E4).** In one hour a taxi that turned left and an oncoming car that turned right into the same street stood 59 cm inside each other. A harder test followed: 24 taxis among 40 cars, four towns, 40 minutes each. It showed four more faults. (a) A taxi left its stop beside a queue that started at the same moment, and both merged into each other. Now it moves both on in time and gives way (§ 10 StVO). (b) 24 taxis share 20 places in the town. A taxi without a place stood in the lane for ever. Now a taxi without a mission gives its place up and drives to the yard, and a taxi without a place keeps moving. (c) A new order in the curve into a parking bay, or half in a parking space, took the way away. Now the taxi ends the manoeuvre first. (d) Two taxis in the yard waited for each other, because one kept 1.5 m distance while it reversed. In the same four towns the taxis finished 271 missions before the last three repairs and 342 after them.
13. **The guests of a ride.** No number showed this, a still of the film did. (a) When all guests sat in the taxi, a second group of people appeared at the stop. Sometimes it stood there for the whole ride, and at the end other people got out. (b) After a normal ride the door opened again and the same guests got out a second time. (c) Rides from and to the operation center itself had no people at all, and the door stayed closed. (d) A taxi that moved to a parking space without an order was still at its old stop for the center. A new mission from that stop started at once: the taxi stood on the road, and its guests waited 149 m away. Now each mission has one group, who gets in gets out, and only once; visitors walk between the charging bay and the door of the hall; the center knows the new place, and the taxi drives back to the guest first. A test follows every group of every ride.
14. **Trip times of the fast mode.** Limit E5 was missed in the hours with the seeds 121 to 126: median of the taxi trips 0.88 of the fast mode (limit 0.9 to 1.1), total time 1.00. Cause: the table gave every trip the same speed and a spread of 10 %, real trips have a spread of 48 %. Now the table has the fixed part (38 s, 14 s more in the yard), the speed (10 m/s) and the spread of 500 measured trips. Checked with the fresh seeds 131 to 136; the operator study and the learning study were run again.
15. **Guests at the door.** Pictures of the film showed three faults. (a) The door is 1.44 m high and starts 0.30 m above the road. Guests walked through it upright, and their heads came out of the roof. Now they bend: hips down, trunk forward, feet stay on the ground, eyes ahead. (b) At the end of a ride all guests stood up at once from the same point. Now each one gets up from the own seat, one after the other. (c) The town takes people out of the picture who are more than 175 m from the own car. When the camera follows a taxi, the guests vanished one second after they got out. Now they stay for at least one minute and as long as somebody can see them. The six hours were run once more after this, with the seeds 141 to 146.

Rules that the world mode needed so that nobody gets stuck:

- Robots: at most two at a time in one street corner; the one with lower priority drives back, but never onto the crossing that it has left; people step aside or turn round.
- Taxis wait before a zebra crossing, never on it. They pass slowly beside somebody who stands still next to the lane.
- When all cars at a junction wait for each other, one after the other gets a sign and goes first, as real drivers do it.
- Guests who got out walk to places that belong to the street. The taxi keeps the door open until nobody stands at it.
- Walkers turn round shortly before the end of a blind pavement.
- Robots know a corridor: for every half metre of the way, how far left and right they may stand and still get past everything solid that comes (`src/ops-walls.js`). Beside a bench they may also use the rest of the pavement. Walkers of the fleet's town use the same corridor.
- A taxi stop moves along the kerb until its door opens to free ground. The two charging places beside a roof column stay empty.
- After a critical moment the system comes to rest softly before the center takes over. Somebody who runs across the road stops on the other pavement.
- A robot that is still stuck after four answers is brought back by a team.

## What it does not show

- The operators are a model. A real study needs real people.
- The event rates of a real fleet are secret. Ours are assumptions. So we give the result for different rates.
- For delivery bots on pavements Germany has no general rule at the end of 2026, only single permits. We treat a bot like a slow autonomous vehicle with the same duties.
- The legal view is a first sorting, not a judgement.

**Simplifications in the picture:**

- Guests appear at the stop when the mission is given. Visitors of the center disappear at the door of the hall. At most three persons of a group stand outside.
- A system with a defect, and the guests in it, are brought back by a service team that is not shown.
- Critical moments while turning, reversing, opening a door or at a red light are shown only as a replay in the incident room.
- No buses and trucks drive in the town while the fleet is on. A town car that stands very long and out of sight is removed.
- Taxis do not reach Little China in the world mode.
- Two charging places beside columns of the roof stay empty.
