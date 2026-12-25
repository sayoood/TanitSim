# Hands that hold, a calm way out, and contact with the whole car

[Watch the film](../evidence/TaniWorld-0115-halls-film-1080p.mp4) · [Technical report (PDF)](../reports/TanitSim%20technical%20report.pdf) · [Notes for the next developer](notes-115/gym.md) · [Tests](../evidence/gym115/tests.txt)

**Build 0.115.0 corrects halls 2 and 3 of TanitRLGym.** Pictures from the user showed what our tests had missed: the right hand was not on the steering wheel, the robot swayed when it got out, and fingers went through the wheel and the door handle. The contact physics, the motion plan, the reward and the tests were changed, and all policies were trained again.

## What was wrong, and why

| What a person saw | Cause | What was changed |
|---|---|---|
| Right hand beside or inside the wheel while driving | The plan held the hand where the wheel comes down. The reward gave 93 % of its points for a hand 62 mm away. The left hand steered alone. No test looked at the hands | The arms follow the wheel (table for 125 wheel angles). Reward for both hands at their grip points and for force on the rim. A drive is lost when a hand is away for 0.6 s. Getting in only counts with both hands on the rim |
| Robot sways when it turns to get out | In the plan both feet were in the air at the same time, with the centre of mass 70 to 91 mm outside the support. Swaying cost nothing | One leg after the other, arms forward while standing up, centre of mass over the feet to within 8 mm. Swaying costs points |
| Fingers through the wheel | Hub, spokes, paddles and column did not exist in the physics | They are solid now and turn with the wheel |
| Fingers through the door handle | The drawn handle was 8 mm further out than the physical one, and its opening was narrower than the hand (75 mm against 88 mm) | Same place in picture and physics, opening of 104 mm |
| Arm through the chest at the door edge | The plan asked the fingers to point 57° to the side while the door edge was 26 cm in front of the chest. The check had reported it, and we had ignored it | The robot steps back, turns, and holds the edge with the elbow at its side. The plan tool now refuses overlaps of more than 25 mm |
| Calves, head and hands in sill, roof edge and rear body | Contact shapes up to 40 mm smaller than the drawn car, no contact balls on calves and upper arms | Shapes fitted to the drawn car, 94 balls instead of 78, 38 shapes instead of 22 |

## Results

**Success, with pushes, sensor noise and random friction.** The old build was tested again with the same counting rule (one try per robot) and the same settings.

| | 0.114 | 0.115 |
|---|---|---|
| Door expert: gets in / gets out | 99.5 % / 98.3 % | **98.9 % / 98.8 %** |
| One network: whole trip (in, good drive, out) | 83.2 and 83.0 % | **96.4 %** |
| One network: drives finished without losing the wheel | 96.5 and 96.6 % | **100.0 %** |
| One network: steering error | 5.8 and 6.3° | **0.5°** |
| Time for getting in / out / the whole trip | 19.0 / 21.2 / 62.4 s | 21.9 / 24.2 / 68.3 s |
| MuJoCo, 12 plans in and 12 out | 24 of 24 | 24 of 24 (hall 2) and 24 of 24 (hall 3) |

The share of robots that get in and out was already high and has hardly changed. What changed is **how** they do it. The two numbers of the old build are the tests with the seeds 11 and 12; the new one is seed 13, which had no part in any choice.

**Hands and calm motion** (browser engine, half of the sensor noise, no pushes)

| Measured | 0.114 | 0.115 |
|---|---|---|
| Middle of the right hand to the core of the rim, median | 61.5 mm | **11.2 mm** |
| Middle of the left hand to the core of the rim, median | 12.1 mm | **9.5 mm** |
| Right hand more than 40 mm away | 89.5 % of the time | **0 %** |
| Both hands on the rim when the drive begins | 0 of 99 | **96 of 96** |
| Tilting of the body: legs out | 86.7 °/s | **21.4 °/s** |
| Tilting of the body: stand up | 53.4 °/s | **23.8 °/s** |
| Tilting of the body: sit down | 37.3 °/s | **28.8 °/s** |
| Tilting of the body: legs in | 50.5 °/s | **16.3 °/s** |

**Drawn robot against drawn car** (3,600 postures, share with more than 5 mm of overlap, and the deepest case)

| Drawn parts | 0.114 | 0.115 |
|---|---|---|
| Fingers / rim | 36.3 %, up to 10 mm | 19.4 %, up to 7 mm |
| Palm / rim | 23.9 %, up to 21 mm | 0 %, up to 4 mm |
| Fingers / door | 16.6 %, up to 13 mm | under 0.1 %, up to 5 mm |
| Palm / spokes and hub | 15.2 %, up to 21 mm | never over 3 mm |
| Palm / door | 14.6 %, up to 21 mm | never over 3 mm |
| Fingers / spokes and hub | 11.4 %, up to 13 mm | 0.2 %, up to 8 mm |
| Fingers / outer handle | 7.4 %, up to 13 mm | under 0.1 %, up to 5 mm |
| Fingers / inner pull | 6.6 %, up to 10 mm | 0.1 %, up to 6 mm |
| Lower arm / rim | 5.6 %, up to 23 mm | never over 3 mm |
| Palm / outer handle | 3.3 %, up to 20 mm | never over 3 mm |
| Leg / body, sill, dashboard | 1.7 %, up to 47 mm | 3.1 %, up to 15 mm |
| Fingers / steering column | 1.9 %, up to 13 mm | never over 3 mm |
| Lower arm / spokes and hub | 1.8 %, up to 19 mm | never over 3 mm |
| Fingers / body, sill, dashboard | 1.6 %, up to 12 mm | never over 3 mm |
| Palm / body, sill, dashboard | 1.5 %, up to 21 mm | never over 3 mm |
| Palm / inner pull | 1.3 %, up to 20 mm | 0.1 %, up to 5 mm |
| Trunk and upper arm / body, sill, dashboard | 1.3 %, up to 52 mm | never over 3 mm |
| Lower arm / body, sill, dashboard | 1.3 %, up to 31 mm | never over 3 mm |
| Palm / steering column | 0.8 %, up to 20 mm | never over 3 mm |
| Lower arm / door | 0.2 %, up to 14 mm | never over 3 mm |

"Leg / sill" became more frequent and less deep. "Fingers / rim" is what remains of real gripping: the fingers now close around the rim all the time.

**Pictures and films:** [before and after, video](../evidence/gym115/before-after-0114-0115.mp4) · [before and after, picture](../evidence/gym115/before-after.jpg) · [contact shapes at the wheel](../evidence/gym115/contact-shapes-wheel.jpg) · [at the door edge](../evidence/gym115/contact-shapes-door-edge.jpg) · [the corrected arm](../evidence/gym115/door-edge-plan-before-after.jpg)

## Faults found on the way

- **The latch did not lock while a hand pulled the door shut.** The door was closed, the robot pulled, and both waited for ever. A real door locks. Corrected.
- **A forearm could work the latch.** It leaned on the inner handle and kept the door unlocked. Our own engine hid this; MuJoCo showed it in 5 of 12 plans. Now only a hand works the latch, in both simulators.
- **Some tries began with a hand inside the rim.** The random start moved a closed hand into the wheel, and the contact held it there with up to 1,870 N. A hand that already holds something now starts almost without noise.
- **The test counted unfairly.** After a finished try it began a second one, and that was only counted when it failed early. Every robot now has exactly one try. The old policy gets 99.5 and 98.3 % with this rule instead of 99.2 and 97.2 %.
- **The test of the whole trip did not look at the drive.** It said 98 % for the new network, and also 98 % for a robot that never learned to drive and only held the wheel. A trip now only counts when the steering error stays below 5° and the pedal error below 5 %. The limits were fixed before the results. The published number of 0.114 (92.8 %) had the same fault; with the strict rule it is 83 %.
- **The first comparison of the learning methods was unfair.** Films were rendered while the trainings ran, and two methods got 15 % less practice. It was repeated on a quiet PC.
- **An image is a test, too.** The steering error of 0.114 was small, none of 690 tests failed, and the picture was wrong. `tests/rig-contact115.test.mjs` now measures the hands, their force, the swaying and the latch.

## For the next developer

| Topic | Where |
|---|---|
| Hands on the rim, swaying | `gym/tools/rig-contact.mjs` |
| Drawn robot against drawn car | `gym/model/look_through.py` |
| Picture of all contact shapes | `gym/model/car_shapes.py` |
| Everything about the halls, commands, traps | [notes-115/gym.md](notes-115/gym.md) |
| Technical report | `tools/report.mjs`, `docs/report-115/`. `TEMML=<temml.cjs> TANI_MODULES=<folder with playwright-core> node tools/report.mjs docs/report-115/data.json docs/report-115/pictures docs/technical-report-115.html <out.pdf>` |
| Tools that are not in the project | Python with `mujoco`, `numpy`, `scipy`, `pillow`, `ziglang`, `trimesh`, `embreex`; npm `playwright-core`, `temml`; the folder `unitree_ros/robots` |

## Open points

- **The physics is about 28 % slower** (103,000 instead of 144,000 decisions per second on one thread), because more shapes can touch.
- **The robots are about 3 s slower.** Getting in takes 21.9 s instead of 19.0 s, getting out 24.2 s instead of 21.2 s, a whole trip 68.3 s instead of 62.4 s. The plan now waits until a hand really is at the handle or the rim.
- **Finger tips still sink a few millimetres into soft parts.** The balls are a little smaller than the drawn fingers. In the drawn picture up to 7 mm at the rim. The shin touches the sill, up to 15 mm.
- **The hands do not change their place on the wheel.** Up to 131° of wheel angle occur in the recorded drives; the arms can follow to 150°.
- **Positions of door, handle and seat are known to the robot.** One car, one seat height, order of the steps given by the plan.
- **Most trainings ran once.** Two equal runs can differ.
- **No test with a real robot.**
- **The Q4 model has no licence on record.** For a publication or sale it must be replaced or licensed. This was parked on request.

## Deleted after this build

41 items of temporary data, 5,500 MB, all in the work folder of the session or replaced by newer files: test copies of the page (`site`, `siteold`), comparison clips and stills (`clip-*`, `was-*`, `look0`, `look2`, `look3`, `fst`), raw film scenes (`film4`), trial trainings (`car/n`, `car/n2`, `car/n2old`, `car/one`, `car/old114`), old posture files, and `docs/technical-report-114.html` (its chapters are in `evidence/source-0.114.0.zip`, the new report replaces it).

Kept for hall 4: the Python and Node tools in `F:/tmp/tanitsim`, the robot files, and the training folder with the logs. Not deletable for the session: `F:/r`, `F:/tmp/tanitsim/ros`, `F:/tanitsim112_tmp` (15.4 GB).
