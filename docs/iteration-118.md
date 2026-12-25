# Integration hall: one policy drives, gets out, charges the car, and learns new skills without forgetting

[Watch the film, 9:00 min](../evidence/TaniWorld-0118-film-1080p.mp4) · [Technical report (PDF)](../reports/TanitSim%20technical%20report.pdf) · [Poster: all AI methods](../reports/TaniWorld%20AI%20methods%20poster.pdf) · [Notes for the next developer](notes-118/integration-hall.md) · [The SuperMimic video, tested](notes-118/training-video.md) · [Tests](../evidence/gym118/tests.txt)

Build 0.118.0 also contains the new eyes, the cabin and the camera effects, see [iteration-117.md](iteration-117.md).

## The mission

**One policy, one file, one robot:** get in, close the door, drive, stop, get out, close the door, open the charging flap, take the plug, plug it in, watch the display, stop at 100 %, pull the plug, hang it back, shut the flap.

**88.8 % of 528 tries** finish the whole mission from the first to the last step without a mistake. It takes 116 seconds on average. In 7.4 % of the tries the robot falls or gets stuck.

| Policy | Get in | Drive | Get out | Plug in | Finish | Whole mission |
|---|---|---|---|---|---|---|
| Trip only (0.116) | 98.9 % | 99.8 % | 98.5 % | – | – | – |
| + Plug in | 98.9 % | 99.8 % | 98.5 % | **97.9 %** | – | – |
| **+ Finish charging (now)** | 98.9 % | 99.8 % | 98.5 % | 97.9 % | **90.9 %** | **88.8 %** |

Tested from the very start of the mission, with sensor noise, pushes and changing friction. The weakest part is the last one: taking the plug out, hanging it back and shutting the flap.

## New tasks without forgetting

Every new skill gets its own small set of new units in the network. The older weights are locked, so the older skills stay **exactly** the same, bit for bit.

We learned "plug in" in three ways, from the same start, with 60 million steps each and three runs per way:

| Way | Old skills afterwards | Weakest old skill | New skill, run 1, 2 and 3 |
|---|---|---|---|
| **New units, older ones locked (used here)** | 99.1 % | 98.0 % | 40, 0 and 0.2 % |
| All units learn, only the new lesson | 31 % | **0 %** | 0, 0 and 0 % |
| All units learn, old lessons stay in the mix | 98.5 % | 97.3 % | 61, 82 and 63 % |

- **Without protection the robot forgets at once:** it can no longer get in or out of the car.
- **Locking works as promised:** the old skills are the same digit by digit.
- **Mixing in the old lessons was better at learning the new skill** in all three short runs, and forgot nearly nothing. It is the first thing to try for the next skill. It gives no guarantee, so every old skill must be tested afterwards. The program for that test is there.
- With longer practice the locked way reached 97.9 % for "plug in". That is the policy of the hall.

## What is new in hall 3

- **A charging station** with display, status light, holder and cable; the **charging flap** and socket of the car, built from the measured shape of the car body. [Pictures and sizes](notes-118/charging-3d.md)
- **Physics:** the plug is a free body that only fingers and friction hold. It has to find the hole within 5 mm and 9 degrees, it locks, and the cable pulls. The flap has a spring latch. The display reacts to a finger that presses.
- **The car front of hall 4** with the new cabin stands in this hall now.
- **Displays** show the state of charge, the step of the mission, all skills, and how the network grew.
- **Learning in the browser:** a new skill can be trained there as a new part of the network.

## The video about SuperMimic: what we took from it

The full analysis with all numbers: [training-video.md](notes-118/training-video.md).

| Idea of the video | Our test | Decision |
|---|---|---|
| A small network predicts what the robot will do next | Works for us too, with door, flap and plug: after 0.64 s the joints are wrong by 0.85° and the plug by 3 mm | Kept as a tool |
| The policy practises inside this prediction, which saves simulation | **No gain.** After 6 million real steps 98.6 % of the tries failed, with ordinary training 98.5 %, and it took five times as long. We stopped there | Not used |
| One controller for many movements | We went another way: new units for each skill, older ones locked | Used |

The "very low compute" of the video is 3 hours on a data-centre card with 80 GB. It holds for free movements without objects. For our tasks the simulator is fast enough: "plug in" took 39 minutes of practice and "finish" 92 minutes, on 8 processor threads and without a graphics card.

## Honest limits

- **Simplified charging:** no pins inside the plug, 12 N to push it in (the standard allows up to 100 N), 10 % of the battery per second instead of half an hour, a cable whose weight is mostly carried by a lift.
- The state of charge comes to the robot as a number, not through its eyes.
- The robot follows rough motion plans that we calculated. It learns balance, grip, forces and timing.
- It is told which part of the mission comes next.
- The base G1 has no neck, the robot shown is a G1+. Nothing was tested on a real robot.
- The network grows with every skill (0.92 → 1.38 → 1.88 MB).

## Problems on the way

- **The hall was stricter than our test.** The test program counted the mission as finished after 0.4 s of standing still, the hall after 1.2 s. In the hall nearly no robot finished: they bounced a little in the knees six times a second, and each time the clock started again. Standing is now measured over 0.2 s instead of in single moments, and the training rewards calm standing. The numbers above follow the new rule.
- More traps, each with its cause: [integration-hall.md](notes-118/integration-hall.md), section 4.
