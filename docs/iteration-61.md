# TaniWorld 0.61 · Driving labels, audio and city detail

[Watch the 80 s review film](../evidence/TaniWorld-labels61.mp4) · [Read the label specification](driving-labels.md) · [Open the Q4 Parquet table](../evidence/labels61-q4.parquet) · [Listen to the rainy cabin](../evidence/audio61-pilot.wav)

![A recorded camera set aligned to the command, brake intervention and trajectory labels](../evidence/labels61-film.jpg)

## Driving result

The film uses the original [80-second Q4 run](iteration-59.md) with the A6 cabin and the optional camera brake. At 11 s the vehicle is stationary about 3.6 m before the line. It crosses on green, then fails the required right exit. The recorded centre error ends at 6.13 m. There were no contacts. The median response was 194.2 ms and the 95th percentile was 204.9 ms. **0 of 800** reached 100 ms. This film is an instrumented replay at simulation speed. No new checkpoint or latency claim is attached to it.

The [six-case controller test](iteration-54.md) reduced full-brake requests from 24 to zero and spurious right commands on ordinary roads from 364 to zero. None of the six cases passed. Use **Simulation settings → REFe control → Short horizon + DDC** and **Weather & time → Main signals → Near + far side** for those changes. The newer [road paint comparison](iteration-60.md) also missed both exits. Changing the appearance alone did not correct the behavior.

## How to try it

1. Open **Start TaniWorld.cmd** or reload the simulator. The speaker icon next to quality opens **Driving audio**. Choose **Enable driving audio** and select the listening position. Follow view applies the cabin mix to the Cabin camera. Radio and switches are cabin-only. Settings are per tab.
2. Before a trip, choose **Weather & time → Boulevard cycles → Bike sharing**. Original remains the default to preserve paired drives. The selected layout is locked while driving a route or recording.
3. In Replay, load one recording or all the parts from a session. Open Run analysis with **I**. Choose **Export driving labels · JSONL** or **Export driving audio · WAV**. Both pause playback and use the whole loaded timeline. The WAV uses the selected mixer levels and listening position even when live monitoring is muted. Exporting a WAV never turns on speakers.

[Rainy pilot ZIP with 132 images](../evidence/audio61-pilot.zip) · [Labels](../evidence/audio61-labels.jsonl) · [Rain Parquet](../evidence/labels61-rain.parquet) · [Replay controls](../evidence/labels61-panel.jpg)

## How sound works

![Mixer in the Q4 during a rainy pilot drive](../evidence/mixer61.jpg)

A state update sends compact parameters to an AudioWorklet. The same [stereo renderer](../src/road-synth.js) produces [offline PCM](../src/audio-export.js). No microphone, external radio stream, or system volume changes are involved.

| Layer | Simulation inputs and method |
|---|---|
| Electric motor | Speed tracks the fundamental. Throttle and deceleration change amplitude and harmonics. The regeneration tone is a braking proxy. |
| Road | A deterministic noise source feeds bands for low-frequency rumble, tread and high-frequency spray. Rain increases spray. Snow softens dry noise and adds intermittent crunch. Lateral acceleration and the optional grip limiter modulate slip noise. |
| Wind and rain | Air noise increases with vehicle speed and wind setting. Rain adds transient impacts. |
| Traffic | The four strongest audible motor vehicles within 75 m get persistent voices keyed by actor. Gain varies with range, vehicle class and bearing. Relative radial velocity drives a Doppler approximation. Equal-power stereo panning follows the ego car. |
| Interior | A low-pass filter and reduced external gains approximate a closed cabin. The turn relay follows the visible 43-tick phase. Wiper friction follows speed along the actual sweep. Two original electronic music loops are optional. |

These are synthetic relative levels. There are no measured Audi cabin impulse responses, motor measurements, per-wheel contact-force samples or calibrated sound-pressure levels. The effect uses rain and snow controls, not measured water depth. The listener remains at the ego car even in Drone view. Paused and hidden tabs silence the mix. A 450 ms stale-state timeout prevents a stopped frame from sustaining sound. The WAV uses the recorded simulation clock independently of the display or replay rate. It resynthesizes events from saved samples and the current mix. It cannot recover an event absent from every saved sample. Single WAV exports are capped at 30 minutes. Use individual parts for longer runs.

[Full Q4 cabin WAV](../evidence/audio61-q4.wav) · [Render measurement](../evidence/audio61-q4.json) · [Film verification](../evidence/label-film61.json)

The PC rendered 80 s of stereo at 48 kHz in 1.19 s after opening the archive. The film boosts this quiet track by 12 dB and encodes AAC. The WAV retains the original mix. The film uses every camera frame at ticks 0 through 4794. Tick 4800 is the terminal observation at 80.0 s and has no following time interval.

## Street detail and reconstruction status

[See the calibrated right camera without docks](../evidence/docks61-off.jpg) · [With docks](../evidence/docks61-on.jpg) · [Close inspection](../evidence/docks61-inspection.jpg)

![The physical rack, basket, front light and wheel channel](../evidence/docks61-inspection.jpg)

The Barcelona crossing in your reference at 00:33 guided eight stations with 48 positions and 34 bikes. Each occupied position uses a 4,044-triangle bicycle, 302-triangle seat and 684-triangle lock. Seats vary in height. Open spokes, slatted baskets, stalks, reflectors and locking forks have real geometry. The renderer reuses geometry, batches each station and stops drawing it outside 105 m. A placement test found a conflict with a lamp. Moving the first station to the opposite side cleared it. These are static props with occupancy labels. There is no rental behavior, rider animation or new collision primitive. Close inspection still shows simplified materials and repeated shop textures.

**SAM 3D status.** [The cached weights](../evidence/sam3d-cache.json) are present. [SAM 3 segmentation and reference fitting](iteration-51.md) supplied silhouette measurements. The [Q4](iteration-53.md) uses your supplied asset, and the new [bicycles](../src/bike-share.js) use modeled geometry. No production mesh was reconstructed with SAM 3D. A candidate from a learned reconstruction would still need scale and pose fitting, cleanup, occlusion and multi-view checks, a collision proxy and an on-device cost comparison before replacing a modeled object.

## Verification and limits

253 automated tests passed in the development copy. The 15 new checks also passed on G drive after the geometry test was switched to the browser's bundled Three.js. This includes a 35-second paired route with identical ego, pedestrian and traffic states. The [installed Chrome test](../evidence/browser61.json) exercised a Q4 recording on the RTX 4060. Its 3.2 s WAV matched the same offline renderer sample for sample, and its JSONL matched the independent Node export byte for byte. This verifies consistency, not acoustic realism. The new stereo tests also check directional energy, the four-source bound, pause decay, weather and clock integrity.

The [film builder](../tools/label-film61.mjs) verifies all original archive hashes and each tick, part and camera path. The four JPEG streams and 48 kHz track produce 800 frames at 10 Hz. The [audio builder](../tools/audio61.mjs) and [label builder](../tools/labels61.mjs) use the same eight source ZIPs. All new processing ran locally. No training process was changed and no simulated labels or audio were sent to Hugging Face.
