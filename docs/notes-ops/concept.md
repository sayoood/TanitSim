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

## What it does not show

- The operators are a model. A real study needs real people.
- The event rates of a real fleet are secret. Ours are assumptions. So we give the result for different rates.
- For delivery bots on pavements Germany has no general rule at the end of 2026, only single permits. We treat a bot like a slow autonomous vehicle with the same duties.
- The legal view is a first sorting, not a judgement.
