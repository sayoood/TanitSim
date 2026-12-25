# Road signs · review 94

At Orchard Circle a driver on the previous quadrant could see the back of the exit plate. The diagram also left the wrong side of the entry open. The sign poses now use the incoming driver's line of sight. A separate assertion projects the arrow onto the exit road, as facing the driver alone cannot tell whether an arrow is reversed. The diagram follows the French [directional signing reference, part 5](https://www.sdnsd.developpement-durable.gouv.fr/IMG/pdf/iisr_5epartie_vc_20220613.pdf#page=95). The first image review caught a post crossing the text on an angled diagram. Both posts now sit behind the plate in its local frame.

| Approach index | Diagram | Entry | Exit |
| --- | --- | --- | --- |
| 0 | [plan](../evidence/sign94-installed-plan0.jpg) | [enter](../evidence/sign94-installed-enter0.jpg) | [exit](../evidence/sign94-installed-exit0.jpg) |
| 1 | [plan](../evidence/sign94-installed-plan1.jpg) | [enter](../evidence/sign94-installed-enter1.jpg) | [exit](../evidence/sign94-installed-exit1.jpg) |
| 2 | [plan](../evidence/sign94-installed-plan2.jpg) | [enter](../evidence/sign94-installed-enter2.jpg) | [exit](../evidence/sign94-installed-exit2.jpg) |
| 3 | [plan](../evidence/sign94-installed-plan3.jpg) | [enter](../evidence/sign94-installed-enter3.jpg) | [exit](../evidence/sign94-installed-exit3.jpg) |

[After dark](../evidence/sign94-installed-night.jpg) · [Roadworks](../evidence/sign94-installed-work.jpg) · [Expressway](../evidence/sign94-installed-highway.jpg) · [Speed limit](../evidence/sign94-installed-speed.jpg) · [Ice warning](../evidence/sign94-installed-ice.jpg)

The board shader models a directional return from the headlamps with angle and range falloff and a nonuniform surface. This approximation is uncalibrated. Expressway faces are single-sided. Normalization of in-range road stations used to push exact speed-change boundaries across a floating-point threshold. The regression test exercises each boundary directly.

Run `node --test tests/wayfinding94.test.mjs` for line of sight, arrow projection, destinations and thresholds. Run `node tools/signs94.mjs --disk` for 17 browser images. The camera checks passed without browser errors on the RTX 4060. These samples cover the approaches shown. No regulatory certification or exhaustive review of every placement is implied.
