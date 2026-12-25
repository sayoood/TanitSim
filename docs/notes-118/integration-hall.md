# Integration hall (hall 3): one policy for the whole mission, and new skills without forgetting

Notes for the next developer. Results stand in [iteration-118.md](../iteration-118.md); this file says how it works, where it is, and what went wrong on the way.

## 1. The mission

Get in, close the door, drive, stop, get out, close the door, open the charging flap, take the plug, plug it in, watch the display, tap Stop when the battery is full, pull the plug out, put it back, shut the flap. One network file does all of it.

| Part (`dir` in the engine) | Plan | Length | Gate input |
|---|---|---|---|
| 1 get in | `rig-plans.bin`, forwards | 18 s | – |
| 0 drive | recorded drives of TaniWorld | varies | – |
| -1 get out | `rig-plans.bin`, backwards | 18 s | – |
| 2 flap and plug in | `charge-plans-2.bin` | 23.7 s | 238 = 1 |
| 3 finish charging | `charge-plans-3.bin` | 25.6 s | 238 = 1 and 269 = 1 |

The robot is told which part comes next (as in halls 2 and 3 before). It is not told how to do it: it gets a rough motion plan, and learns the balance, the grip and the timing.

## 2. How a new skill is added

`gym/engine/nn.h`, `struct Columns`; `grow()` in `carmain.cpp`; `growPolicy()` in `src/rig-core.js`.

- A new skill gets its own units at the end of both hidden layers (128 and 96 here).
- They read all inputs and all older units. No older unit reads a new one.
- Their output is multiplied by an input that is 1 only in tasks that want them.
- All older weights are frozen, and the means and scales of the inputs too (`still=1`).

So the older skills stay the same to the last bit. This is a progressive network (Rusu et al. 2016) inside one ordinary network. SuperMimic (the video, see [training-video.md](training-video.md)) solves the same question in another way: it freezes one shared part and gives every task its own first layer. We need new motor skills for the plug, and a frozen shared part cannot make them.

What it costs: the file grows with every skill (0.92 MB, 1.38 MB, 1.88 MB), and the learner must know which skill is wanted.

## 3. Physics of the charging place

`gym/engine/body.h` (part `SERVICE`), numbers from `gym/model/charge_rig.py` and `charge_params.py`.

- **Flap:** one hinge with friction, a push latch (press, let go, it springs out), end stop at 105 degrees.
- **Plug:** free body with 6 degrees of freedom, held only by contact and friction of the fingers. Funnel: 5 mm and 9 degrees. Then guided, locked at full depth. After a tap on Stop the lock opens; 12 N to pull it out.
- **Cable:** a lift carries most of its weight, the rest pulls softly towards the station.
- **Display:** a tap needs a finger with more than 0.8 N.

Simplified, and it has to be said: no pins inside the plug, a lumped cable, insertion with about 12 N (the standard allows up to 100 N), 10 % of the battery per second, the charge comes as a number and not through the eyes. The base G1 has no neck; the robot shown is a G1 with neck (G1+).

## 4. Traps we fell into

Each of these cost one training. All are in the comments of `gym/engine/car_env.h`.

1. **The plan waited for something the robot had already undone.** A tap on Stop opens the lock. The plan asked for a closed lock until second 2.36. Whoever tapped a little early waited for ever. Rule: every condition the plan waits for must still be possible in every state the robot can reach.
2. **The robot found a grip we did not want.** It closed the fingers 35 mm too far back, hooked the cable boot and pulled the plug out easily. Nine seconds later the plug hung 2 cm too low for its holder. Now the plan does not close the fingers before the hand is within about 2 cm of its place.
3. **Pushing against the rim.** Beside the hole the plug rested on the face, and friction held it there. The cost for this was much too small.
4. **Full marks for trembling.** At the end of the mission the robots got their full reward while the load on the feet jumped by 100 N every 20 ms. A part counts as finished after some time of standing: 0.4 s in the test program, 1.2 s in the hall. A single moment with little load on the feet set this clock back to zero, so the test said 95 % and in the hall 1 of 96 robots went on. Two changes: standing is now measured as a mean over 0.2 s (`b.stand`), and a jumping load costs points while calm standing pays. After that 87 of 96 go on in the hall. **Lesson: test with the rules of the product, not with easier ones.**
5. **Only looking at the total.** "Fails 28 %" said nothing. What helped every time was one picture: at which second of the plan do the robots stop, and what touches what there (distances between all contact balls and all shapes).
6. **Two queues at once.** A stopped queue was still testing and locked the program file, so the next training ran with the old rules. The queue now waits until it can copy the program.

## 5. Tools

| Command | What it does |
|---|---|
| `gym/build.sh native` | `tanitcharge.exe` (the integration hall), `tanitcar.exe` (hall 2) |
| `tanitcharge train <model> <plans> <out> plans2= plans3= resume= grow1=128 grow2=96 still=1 serve=1 finish=0` | adds "plug in" to the policy of the trip |
| the same with `finish=1 gate=269` | adds "finish charging" |
| `gym/tools/charge-test.py <exe> <policy> <out.json>` | tests every skill and the whole mission: 512 tries each |
| `gym/tools/charge-log.py <folder>` | writes `src/charge-log.js` for the wall displays |
| `gym/tools/world-model.py` | can a network predict our robots? (idea of the video) |
| `gym/tools/dream.py` | learns a skill inside this prediction |
| `gym/model/charge_plan.py` | makes the motion plans and checks them for contact |

Files of the page: `public/charge-engine.wasm`, `charge-model.bin`, `charge-plans-2.bin`, `charge-plans-3.bin`, `charge-policy-1.bin` (trip and plug in), `charge-policy-2.bin` (everything), `charge-flap.glb`, `charge-station.glb`; `src/charge-*.js`.
