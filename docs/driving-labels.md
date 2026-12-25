# Extracting offline driving targets from TaniWorld

[Q4 Parquet](../evidence/labels61-q4.parquet) · [Q4 JSON Lines](../evidence/labels61.jsonl) · [Measured coverage](../evidence/labels61-summary.json) · [Review video](../evidence/TaniWorld-labels61.mp4)

The question at each timestamp is threefold. Where is the vehicle meant to go? What maneuver or interaction occurs next? What motion and controls actually follow? The requested right turn, a slowly rotating car and a successful exit are three different facts. Store them separately.

## Relationship to TanitAD

I checked the private [context card](https://huggingface.co/datasets/Sayood/tanitad-context-labels-v1/blob/100f03da5c068e841b6eb7b6fc768f0f39714b27/README.md), [strategic geometry](https://huggingface.co/datasets/Sayood/tanitad-band-labels-v10/blob/211730b47bce9492932a3d6cf6daec2026b50d5e/strategic_geom_eval.manifest.json), [strategic tokens](https://huggingface.co/datasets/Sayood/tanitad-band-labels-v10/blob/211730b47bce9492932a3d6cf6daec2026b50d5e/strategic_tok_eval.manifest.json) and [v10 tactical manifest](https://huggingface.co/datasets/Sayood/tanitad-band-labels-v10/blob/211730b47bce9492932a3d6cf6daec2026b50d5e/v10/v10_labels_eval139.manifest.json). The [training corpus card](https://huggingface.co/datasets/Sayood/tanitad-v7-training-corpus/blob/355f4adf6f17fbbafcd20b967295e37fa82c1d9e/DATACARD.md) gives the relationship between goals, actions and tactical supervision. Access requires your existing account. Only field definitions and conventions inform the implementation. No private evaluation examples are distributed.

TaniWorld borrows the time bands, selected token names and context categories. It has its own schema, **taniworld.av/1**. It does not duplicate the original VLM probabilities, country table, alignment offsets, learned lane-change labels or full 22-goal supervision. Use a separate data-source tag when training.

## Keys and coordinates

* One row per available 10 Hz grid sample. Join on session `sid` and integer `tick`. Within one session `k` counts six-tick steps from the recording schedule origin. `t_us` is simulation time. `context_5hz` selects alternate samples for the 0.2 s context cadence. The underlying timeline may have additional camera exposures and 20 Hz dynamics.
* Use `part` and the per-camera `paths` to resolve a JPEG inside the source ZIP. Never carry the previous frame forward for a missing camera. The export only references images present at the exact tick. For asynchronous rigs the original recording remains authoritative for exposures between grid points. The end row can have images without another planner response.
* World positions are metres east and south. Heading is clockwise from north. Actor `x,y,h` are forward, left and relative yaw left in radians, relative to the current ego body centre. Actor `vx,vy` are world velocities projected into those axes, in m/s. Tracks cover the vehicles and people in the recorded mobile-actor lists within 100 m, independent of camera occlusion. Parked objects can affect clearance. A track is not proof of visibility.
* Future `xyh` poses use the rear axle at both endpoints. For world heading h and body centre (x,z), subtract the vehicle-specific rear offset times (sin h, −cos h). Project the resulting displacement onto the current forward and left axes, then wrap the difference in yaw. Positive future yaw is left. Operative yaw and steering explicitly use right-positive simulator signs.

## Three levels

| Level | Horizon | Target and provenance |
|---|---|---|
| Strategic | +6 through +30 s at 3 s increments | Route start, destination, via, remaining distance and status. Observed rear-axle checkpoints, validity mask and net rotation to the last available checkpoint. |
| Tactical | Current context and +2 through +6 s | Actual navigation instruction, intended turn, signal approach, stop-line gap, speed limit, yield ID, lead, oncoming and crossing candidates, signed margin, nearest clearance, projected threat, tracks, cycle rack occupancy and guard events. The observed maneuver is a separate future-derived estimate. |
| Operational | Current state and 0 through +2 s at 0.2 s increments | Pose, speed, acceleration, jerk, yaw, lateral acceleration estimate, steering, gear, throttle, brake, indicators, blade phase, friction setting, grip limiter, contacts, impact events and observed rear-axle path. |
| Planner diagnostics | At a recorded reply | Response tick, proposal, score, driving direction score, inference and response times, requested controls and camera brake state. Retain the reply tick when matching a delayed result. |

**Context.** Weather, surface, visibility, illumination and period use rules in [labels.js](../src/labels.js). They are simulation estimates, separate from the continuous weather controls. Unknown country and month remain null. Weather prioritizes snow, rain, then fog. A 0.035 threshold indicates precipitation. Surface is a weather proxy. Visibility bins use reference fog density at 300 m with cutoffs of 0.009 and 0.016. Illumination follows renderer sun altitude and an approximate urban lighting region. The sun estimate is a renderer elevation, independent of geographical latitude. These values cannot stand in for per-pixel optical visibility or measured traction.

**Interactions.** A lead candidate needs at least 2 m of forward separation, lateral displacement within 1.75 m and heading cosine over 0.7. Its signed gap accounts for projected body extents. Time headway is gap divided by ego speed. Closing time uses relative speed and is null when no closing estimate exists. The other TTC field uses [four-axis constant-velocity box overlap](../src/analysis.js) within four seconds. The lead corridor is straight and can miss a car on a bend. Crossing and oncoming flags describe candidates, with no causal claim about which actor prompted braking.

**Action labels.** The 41 samples include both boundaries of the 2–6 s band. Compare the first and last five-sample speed averages. HOLD stays below 0.5 m/s, STOP ends below that speed, CREEP ends below 2 m/s. FOLLOW requires the same lead ID for at least 21 samples with lead speed at least 2 m/s and headway at most 3 s. Remaining changes of at least 1.5 m/s receive ACCELERATE or DECELERATE, otherwise KEEP. A 30° net rotation gives a turn candidate. Curves can trigger this rule. Subthreshold heading changes above 10°, commanded turns, cumulative rotation and negative centre margins suppress ambiguous lane-keeping labels. Do not map a null class to lane keeping. Reverse motion is masked. Lane changes are unverified. A valid band can still have an invalid lateral label.

**Truncation.** Missing endpoints and gaps longer than one second invalidate affected checkpoints. Tactical windows require every 10 Hz sample. Operative validity requires all 11 poses. A terminal impact between recorded frames must be checked in the source ZIP's route end metadata. Keep it separate from per-frame contacts.

## Quality review on the 80 s Q4 drive

| Checked quantity | Count |
|---|---:|
| Grid rows / camera references | 801 / 3,204 |
| Planner results / 5 Hz context rows | 800 / 401 |
| Complete operational paths | 781 |
| Valid tactical windows | 741 |
| Ambiguous lateral windows explicitly masked | 417 |
| Complete 30 s checkpoints | 501 |
| Red / amber / green approach rows | 100 / 30 / 155 |
| Lead candidate / crossing candidate rows | 87 / 224 |

The largest four-second net yaw change was only 18.8° in this slow turn. Assigning lane keeping to every subthreshold window would teach the wrong behavior. The remaining data contain 191 lane-keeping candidates, 133 stationary windows with null lateral classes and 60 truncated windows. There are no positive four-second turn labels here. A full drive is one correlated episode, even when it supplies hundreds of windows. Keep its forks, weather variants and overlapping clips in the same split. Exclude unsuccessful drives from expert imitation unless explicitly using recovery or negative supervision.

## Export and use

In **Replay → Run analysis** press **Export driving labels · JSONL**. For batch runs, use the commands below from the project directory with actual ZIP paths. The optional converter needs PyArrow and a new output file.

```powershell
node tools/labels61.mjs sample.jsonl evidence/audio61-pilot.zip
python tools/labels61.py sample.jsonl sample.parquet
```

[The Node exporter](../tools/labels61.mjs) validates the archive index and reads one independent actor page at a time. [The Python converter](../tools/labels61.py) materializes a session in memory and checks every field after a Parquet round trip. Missing struct properties may materialize as null. Variable dictionaries and events use JSON strings named `paths_json`, `planner_json`, `impacts_json`, `event_json` and `guard_events_json`.

**Keep the entire file offline.** The exporter runs on replay state only. Feed the deployed planner the original permitted camera, ego and navigation packet. Future checkpoints, actor geometry, visibility estimates, ground-truth signals, simulator identity, timing metadata and error labels are training targets or review information. They must stay outside the model observation path.
