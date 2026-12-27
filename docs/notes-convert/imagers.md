# Automotive imagers: published numbers for the camera converter

Collected 2026-12-26. Pixels, pitch, dB and fps that are already in `docs/notes-118/imagers.md` are repeated only where this search found something new or different.

**Labels**
- **PUB** published, with link. **DER** derived, formula shown. **EST** estimate or assignment by inference.

**How the source was read**
- **READ** I read the text of the page or document itself.
- **PAGE** the page was opened, but the value comes from the web tool's answer about that page, not from my own reading of its text.
- **SUM** only a search summary. Check before quoting in a report.

**Rules used**
- "not found" means searched and not found. Nothing was filled in from memory, except where it says "from memory, no source".
- Several workshop papers describe a pixel or test sensor **without naming the product**. The link to a product is then **my inference (EST)**, and is marked every time.
- Left out on purpose: register data sheets and "preliminary specification" PDFs on forums and distributor sites that are marked confidential. They are not citable.

---

## 0. What to use first

| Need in the converter | Best evidence found | Part |
|---|---|---|
| Measured noise and saturation | Lucid EMVA 1288 values, section 2.3 | IMX490 |
| Real 24 to 12 bit curve, all knee points | section 1.4 (openpilot) and 1.5 (Linux patch) | OX03C10, IMX728 |
| Real rolling-shutter time | 14.697 ms for 1208 rows; 32.5 ms for 2168 rows | OX03C10, AR0820 |
| Full HDR electron model, 2.1 um, split pixel with overflow capacitor | Sony IISW 2025 (EST match IMX728); Samsung IISW 2023 (EST match 1H1) | section 2.2 |
| Full HDR electron model, 2.1 um, overflow plus second exposure | onsemi IISW 2023 (EST match AR0823AT) | section 2.2 |
| Colour matrix from a shipped product | openpilot, section 1.6 | OX03C10 |

---

## 1. Filters, shutter, timing, HDR per part

### 1.1 Colour filters

| Part | Filters | Label | Source | Read |
|---|---|---|---|---|
| IMX735 | not found | - | - | - |
| IMX728 | RGGB | PUB | [Linux patch, SRGGB12][imx728v3] | READ |
| IMX728 | RCCB variant exists (700 nm IR cut in the module) | PUB | [Leopard RCCB module][li728rccb] | READ |
| IMX490 | RGB Bayer (only a colour version is listed) | PUB | [Lucid][lucid490] | PAGE |
| IMX390 | colour; pattern order not found | PUB | [Leopard IMX390][li390] | READ |
| AR0823AT | RGB (orderable part) | PUB | [onsemi][ar0823] | SUM |
| AR0823AT pixel family | RGGB, RCCB, RYYCy; product samples with RCCG | PUB for the paper, EST for the part | [IISW 2023 R42][r42] | READ |
| AR0820AT | RGB, RCCC, RCCB | PUB | [onsemi][ar0820] | READ |
| AR0233AT | RGB (all 4 orderable parts) | PUB | [onsemi overview][ar0233pdf] | READ |
| AR0147AT | not found | - | - | - |
| OX08B40 | RGGB (NVIDIA list); maker: "different color-filter patterns", not named | PUB | [NVIDIA list][nvjson], [brief][ox08b40] | READ |
| OX08D10 | RGGB | PUB | [NVIDIA list][nvjson] | READ |
| OX03C10 | RGGB (NVIDIA list), "color" in the brief | PUB | [NVIDIA list][nvjson] | READ |
| ISOCELL Auto 1H1 | not found for the product. Paper sensor: RCCB, also supports RGGB, RCCG, RYYCy | PUB for the paper, EST for the part | [IISW 2023 R43][r43] | READ |
| ISOCELL Auto 4AC | not found | - | - | - |

**Which filter is most common in cars?** No market figure found. Best evidence:

| Finding | Label | Source | Read |
|---|---|---|---|
| 28 of 30 camera modules in the NVIDIA DRIVE AGX Thor list are RGGB, 1 RGB-IR, 1 mono | DER (counted) | [NVIDIA list][nvjson] | READ |
| "Trend to change color filter array from RGB to others", RCCG and RYYCy for exterior cameras | PUB (vendor view) | [Nextchip 2023][nextchip] | READ |

So **RGGB as default is supported**, with RCCB, RCCG, RYYCy and RCCC as options. The module list shows what one platform offers, not what cars on the road have.

### 1.2 Shutter and readout time

All parts for which a statement was found are **electronic rolling shutter** (IMX490 PAGE; AR0820AT sibling AR0821 and AR0233AT READ; AR0823AT and AR0147AT SUM; sources in the tables below). No global shutter was found among the 13.

| Part, mode | Quantity | Value | Unit | Label | Source | Read |
|---|---|---|---|---|---|---|
| OX03C10, 1928x1208 out, 4-capture HDR, 12-bit PWL | image readout | 14.697 | ms | PUB | [openpilot ox03c10.cc][opox] | READ |
| same | time per image row | 12.17 | us | DER 14.697 ms / 1208 | same | - |
| same | full 1280 rows | 15.57 | ms | DER 14.697 x 1280 / 1208 | same | - |
| same | input clock | 24 | MHz | PUB | [ox03c10_registers.h][opoxreg] | READ |
| same | HTS (0x447) | 1095 | clocks | PUB | same | READ |
| same | VTS, 20 fps use (0x815) | 2069 | units | PUB | same | READ |
| same | VTS, original 60 fps mode (0x2ae) | 686 | units | PUB | same | READ |
| same | exposure unit | 24.145 | us | DER 53.65 ms / 2222 (comment "0x8ae = 53.65 ms") | same | - |
| AR0820AT, 3848x2168, 30 fps, 12 bit | line length | 4440 | pixel clocks | PUB | [device tree, NVIDIA forum][nvforum0820] | PAGE |
| same | pixel clock | 296,236,800 | Hz | PUB | same | PAGE |
| same | line time | 14.988 | us | DER 4440 / 296.2368 MHz | same | - |
| same | rows per frame | 2224 | rows | DER 33.333 ms / 14.988 us | same | - |
| same | image readout | 32.5 | ms | DER 2168 x 14.988 us | same | - |
| AR0231 (relative, 1928x1208, 3-capture HDR) | image readout | 22.85 | ms | PUB | [openpilot ar0231.cc][opar] | READ |
| same | line length / pixel clock | 1650 / 88 | clocks / MHz | PUB | [ar0231_registers.h][oparreg] | READ |
| same | line time | 18.75 | us | DER 1650 / 88 MHz | same | - |
| same | rows per frame | 2133 (39.99 ms) | rows | PUB | same | READ |
| IMX390, TI driver | VMAX | 1100 | lines | PUB, frame rate for this value not confirmed | [TI driver file][ti390] | SUM |
| same | line time | 15.15 | us | DER 1 / (60 x 1100), **only if that VMAX is the 60 fps mode** | same | - |
| IMX728 | driver pixel rate | 248,832,000 | Hz | PUB | [Linux patch][imx728v3] | READ |
| IMX728 | line time | not found | - | - | - | - |

**Trap:** the IMX728 pixel rate is exactly 3840 x 2160 x 30. It contains no blanking, so it is a nominal value. Do not compute a line time from it.

**Trap:** the IMX735 delivers its picture **horizontally**, along the long side (5,777), not from top to bottom (PUB, [Sony][imx735], PAGE). Skew of moving objects is therefore different from all others here.

**Upper limits where no timing was found.** Readout cannot take longer than one frame, so line time <= 1 / (fps x rows). These are limits, **not** typical values.

| Part | fps used | rows | line time at most | Label |
|---|---|---|---|---|
| IMX728 | 45 | 2176 | 10.2 us | DER |
| AR0823AT | 60 | 2160 | 7.7 us | DER |
| AR0233AT | 60 | 1280 | 13.0 us | DER |
| AR0147AT | 60 | 968 | 17.2 us | DER |
| IMX390 | 60 | 1217 | 13.7 us (fps published for 1080p, so the real limit is a little higher) | DER |
| OX08B40 | 36 | 2160 | 12.9 us | DER |
| OX08D10 | 45 | 2160 | 10.3 us | DER |
| 1H1 (paper sensor) | 36 | 2160 | 12.9 us | DER |
| IMX735 | 45 | 5777 columns | 3.8 us per column | DER |
| 4AC | not found | 960 | not found | - |

### 1.3 HDR method, order in time, LED mode

| Part | Method | Exposures in time | Output | Label | Source | Read |
|---|---|---|---|---|---|---|
| IMX735 | method not disclosed; modes "3AD" and "4AD" | not found | MIPI | PUB | [Sony][imx735] | PAGE |
| IMX728 | 5 signals: SP1H, SP1L, SP1EC, SP2, SP1VS; own exposure registers for SP1, SP2, SP1VS | driver writes the same exposure to all three | RAW10/12/16/20 | PUB | [Linux patch][imx728v3] | READ |
| IMX490 | 2 sub-pixels x 2 gains = 4 channels of 12 bit | all at the same time; equal exposure recommended; read one after another | 24 bit linear | PUB | [Lucid tech brief][lucidtb] | PAGE |
| IMX390 | "original pixel structure and exposure method", no detail | not found | 12 / 20 bit RAW | PUB | [Sony][imx390], [Leopard][li390] | PAGE, READ |
| AR0823AT | super-exposure (overflow) pixel, 150 dB HDR + LFM at full resolution | not found for the part, see R42 below | - | PUB | [onsemi][ar0823] | READ |
| R42 pixel (EST match AR0823AT) | 3 gains from one exposure T1, plus short T2 | T1, then T2; T1 e.g. 10 ms, T2 below 1 ms; T1/T2 = 44, 70 or 100 | 45 fps T1+T2: 26 to 16 bit; 60 fps T1 only: 20 bit companded | PUB for the paper | [R42][r42] | READ |
| AR0820AT | dual conversion gain, 3 or 4 exposures, adjustable ratio | T1 to T4, line-interleaved output | 12 bit in the device tree of section 1.2; sibling AR0821: 12/16/20/24 bit | PUB | [onsemi][ar0820], [AR0821 data sheet][ar0821] | READ |
| AR0233AT | dual conversion gain; LFM exposure plus short exposure | paper: T1 16.6 ms, T2 0.13 ms, ratio 126 | - | PUB; paper match EST | [overview][ar0233pdf], [Oh 2020][oh2020] | READ, PAGE |
| AR0147AT | super-exposure HDR + LFM, adjustable ratio | not found | up to 20 bit | PUB | [onsemi][ar0147] | READ |
| OX03C10 | split pixel + dual gain: HCG, LCG (large diode), SPD (small diode), VS (very short) | HCG and LCG same exposure; SPD in parallel; VS staggered; line buffers align them | 24 bit linear or 20/16/14/12 bit PWL | PUB | [brief][ox03c10] | READ |
| OX08B40 | as OX03C10, 4 captures; small-diode sensitivity about 11x lower | HCG/LCG, SPD, VS | 24 bit, PWL 20/16/14/12 | PUB | [brief][ox08b40], [white paper][theiacel] | READ |
| OX08D10 | single diode with overflow capacitor: HCG, LCG, LOFIC, VS | first three from one exposure, then VS | HDR4 24 bit, HDR3 20 bit, PWL 20/16/14/12 | PUB | [brief][ox08d10], [white paper][theiacel] | READ |
| R43 sensor (EST match 1H1) | split pixel with capacitor: LPD-HCG, LPD-LCG, SPD-CDS, SPD-LOF | one exposure of 11 ms, 4 serial reads | 12 bit at 36 fps | PUB for the paper | [R43][r43] | READ |
| 4AC | HDR and LFM together, 120 dB; details not found | not found | not found | PUB | [Samsung][sam4ac] | SUM |

**LED flicker exposure times**

| Value | Unit | Where | Label | Source | Read |
|---|---|---|---|---|---|
| 11 | ms | Samsung 2.1 um sensor | PUB | [R43][r43] | READ |
| 11 | ms | Sony 2.1 um sensor, 85 °C | PUB | [R05.1][r051] | READ |
| above 11 | ms | OmniVision small diode | PUB | [IISW 2019 R32][r32] | READ |
| 10 | ms | onsemi T1 example | PUB | [R42][r42] | READ |
| 12 | ms | OmniVision comparison of brightest LFM scene | PUB | [white paper][theiacel] | READ |
| 16.5 | ms | OX03C10 in openpilot, minimum small-diode time | DER 683 units x 24.145 us | [openpilot][opox] | - |
| above 90 | Hz | LED frequency the IMX390 suppresses (EN 12966) | PUB | [Sony][imx390] | PAGE |

**Exposure control of a shipped camera (OX03C10 in openpilot)**, [ox03c10.cc][opox], READ:

| Quantity | Value | Label |
|---|---|---|
| Exposure range, large diode | 2 to 2016 units = 48 us to 48.7 ms | PUB units, DER time |
| VS exposure | large-diode exposure / 40, limited to 1 to 34 units (24 us to 0.82 ms) | PUB units, DER time |
| Conversion gain ratio HCG / LCG | 7.32 | PUB |
| Analog gain | 1x to 15.5x | PUB |
| Black level | 64 of 4095 (openpilot v0.9.7) | PUB |

### 1.4 OX03C10: complete 24 to 12 bit curve

Source: registers 0x5e01 onward in [ox03c10_registers.h][opoxreg] (READ). The register numbers are PUB. Reading them as 33 pairs "input step = 2^n, output step" is my interpretation (DER). It was checked by calculation: the input steps add up to exactly 16,777,216 = 2^24 and the output steps to exactly 4095. The decoder table in [ox03c10_cl.h][opoxcl] has the same knees.

| In (24 bit) | Out (12 bit) | In | Out | In | Out |
|---|---|---|---|---|---|
| 0 | 0 | 49,152 | 2431 | 2,097,152 | 3519 |
| 512 | 512 | 65,536 | 2559 | 2,621,440 | 3583 |
| 1,024 | 767 | 98,304 | 2687 | 3,145,728 | 3647 |
| 2,048 | 1023 | 131,072 | 2815 | 4,194,304 | 3711 |
| 3,072 | 1279 | 196,608 | 2943 | 5,242,880 | 3775 |
| 4,096 | 1535 | 262,144 | 3071 | 6,291,456 | 3839 |
| 6,144 | 1663 | 393,216 | 3135 | 8,388,608 | 3903 |
| 8,192 | 1791 | 524,288 | 3199 | 10,485,760 | 3967 |
| 12,288 | 1919 | 786,432 | 3263 | 12,582,912 | 4031 |
| 16,384 | 2047 | 1,048,576 | 3327 | 16,777,216 | 4095 |
| 24,576 | 2175 | 1,310,720 | 3391 | | |
| 32,768 | 2303 | 1,572,864 | 3455 | | |

Straight lines between the points.

### 1.5 IMX728: 24 to 12 bit curve in the public Linux driver

Source: registers 0xA198 onward in table `imx728_wdr_12bit_3856x2176` of the [Linux patch][imx728v3] (READ). The register values are PUB. The decoding (X at 0xA198 + 8i, Y four bytes later, low byte first) is DER from the register names in the same patch. The end point 2^24 - 1 to 4095 confirms it.

| In | 0 | 384 | 858 | 3,250 | 14,445 | 34,929 | 59,255 | 243,067 | 490,916 | 997,067 | 4,089,990 | 16,777,215 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Out** | 0 | 384 | 512 | 1088 | 1408 | 1952 | 2016 | 2560 | 2976 | 3040 | 3264 | 4095 |

- The first point (0, 0) is assumed. The file writes an earlier, different curve to the same registers first; the values above are the last ones written.
- This is the setting of one driver, not a Sony recommendation. The slope is not perfectly rising (380, then 338 counts per code), so use the points as they are.

### 1.6 Colour matrix of a shipped camera

OX03C10 in openpilot, [ox03c10_cl.h][opoxcl], READ, PUB. Sensor RGB to display RGB, as written in the file (check the multiplication order there):

| | | |
|---|---|---|
| 1.5664815 | -0.29808738 | -0.03973474 |
| -0.48672447 | 1.41914433 | -0.40295248 |
| -0.07975703 | -0.12105695 | 1.44268722 |

---

## 2. Noise, full well, sensitivity

### 2.1 What exists per product

| Part | Product values published? | Closest usable evidence |
|---|---|---|
| IMX735 | only 880 mV, 106 and 130 dB | none found |
| IMX728 | none | Sony R05.1 (EST match, see 2.2) |
| IMX490 | **yes, EMVA 1288 by Lucid** | section 2.3 |
| IMX390 | only 1,953 mV, 700 mV, 120 / 110 dB | none found |
| AR0823AT | none | onsemi R42 (EST match) |
| AR0820AT | none | AR0821 public data sheet (sibling, same pitch) |
| AR0233AT | over 95 dB single exposure | onsemi Oh 2020 (EST match) |
| AR0147AT | none | onsemi 3.0 um overflow pixel, comparison table in R43 |
| OX08B40, OX03C10 | none (82 dB first exposure for OX08B40) | OmniVision R32, 2019, older 2.8 um pixel |
| OX08D10 | only relative to OX08B40 | white paper factors |
| 1H1 | none | Samsung R43 (EST match) |
| 4AC | none | none found |

### 2.2 Electron values

| Sensor in the source (EST match) | Quantity | Value | Unit | Label | Source | Read |
|---|---|---|---|---|---|---|
| **Sony 2.1 um, 2897x1877 (IMX728)** | full well SP1 / SP1EC / SP2 | 16,000 / 50,500 / 58,000 | e- | PUB | [R05.1][r051] | READ |
| | random noise, room temp. | 1.4 / 46.4 / 59.6 | e- rms | PUB | same | READ |
| | sensitivity SP1 / SP2, 3200 K | 13,200 / 1,900 | e-/lx·s | PUB | same | READ |
| | sensitivity ratio SP1:SP2 | 8.5 (stated); 6.9 | - | PUB; DER 13,200 / 1,900. **The two disagree** | same | READ |
| | single-exposure range | 105 | dB | PUB | same | READ |
| | SNR drop at the transition | 28 | dB | PUB | same | READ |
| **onsemi 2.1 um, 8.3 MP (AR0823AT)** | linear full well, high / medium gain / overflow | 1,500 / 10,000 / 600,000 | e- | PUB | [R42][r42] | READ |
| | read noise at 80 °C, same order | 180 / 2,000 / 520 | uV rms | PUB (no e- given) | same | READ |
| | level where SNR = 1 | 1.9 | e- | DER 600,000 / 10^(110/20) | same | - |
| | single exposure / total | 110 / 150 | dB | PUB, 80 °C, T1/T2 = 100 | same | READ |
| | SNR at transition, T1/T2 = 44 / 70 / 100 | 32 / just under 30 / 26 | dB | PUB | same | READ |
| | peak SNR | about 45 | dB | EST, read from a figure | same | READ |
| **AR0821 (sibling of AR0820AT)** | responsivity, green | 17,500 | e-/lux·s | PUB | [data sheet][ar0821] | READ |
| | peak SNR | 41 | dB | PUB | same | READ |
| | full well | 12,600 | e- | DER 10^(41/10), shot noise only | same | - |
| **onsemi 3.0 um, 2048x1280 (AR0233AT)** | linear full well | 140,000 | e- | PUB | [Oh 2020][oh2020] | PAGE |
| | responsivity, green | 30,400 | e-/lux·s | PUB | same | PAGE |
| | dark temporal noise | 270 | uV rms | PUB | same | PAGE |
| | read noise | 1.98 | e- | DER 140,000 / 10^(97/20) | same | - |
| | single exposure / with short exposure | 97 / 120 | dB | PUB | same | PAGE |
| | lowest SNR at transition, 25 / 60 / 80 / 100 °C | 32 / 31 / 29 / 25 | dB | PUB | same | PAGE |
| | colour error, Macbeth chart | 10.2 (room), 11.2 (120 °C) | delta E | PUB | same | PAGE |
| **Samsung 2.1 um, 3840x2160 (1H1)** | full well LPD / SPD / capacitor | 10,000 / 10,000 / 210,000 | e- | PUB | [R43][r43] | READ |
| | read noise, high gain, 85 °C | 0.83 | e- | PUB | same | READ |
| | sensitivity, RCCB | 32,000 | e-/lux·s | PUB | same | READ |
| | sensitivity ratio LPD:SPD | 10 | - | PUB | same | READ |
| | conversion gain high / capacitor | 185 / 4.2 | uV/e- | PUB | same | READ |
| | single exposure, 85 °C | 120 | dB | PUB | same | READ |
| | SNR at transition, 105 °C | 25 | dB | PUB | same | READ |
| **OmniVision 2.8 um, 1280x960 (older relative of OX03C10, OX08B40)** | read noise LPD high / LPD low / SPD, 16x gain | 0.83 / 3.05 / 2.96 | e- | PUB | [R32][r32] | READ |
| | total fixed-pattern noise, same order | 0.21 / 0.80 / 0.34 | e- | PUB | same | READ |
| | responsivity LPD / SPD at 530 nm | 24,600 / 238 | e-/lux·s | PUB | same | READ |
| | peak QE, LPD, 530 nm | 70 | % | PUB | same | READ |
| | dark current 60 °C, LPD / SPD | 4.2 / 25.6 | e-/s | PUB | same | READ |
| | full well | 7,900 and 22,000 | e- | PUB, **which diode or gain is not clear** (table text scrambled) | same | READ |
| **Other pixels** | onsemi 3.0 um overflow (2019): full well / overflow / range | 20,000 / 175,000 / 96 | e- / e- / dB | PUB | table in [R43][r43] | READ |
| | Sony 3.0 um (ISSCC 2020): full well / noise / range | 165,800 / 0.6 / 132 | e- / e- / dB | PUB | [Harvest Imaging][isscc20] | SUM |

**OX08D10 relative to OX08B40** ([white paper][theiacel], PUB, READ): full well 32x, sensitivity 1.7x, light level for SNR 1 is 0.47x, LFM range 3.3x, total range 2.9x. DER: 140 + 20·log10(2.9) = **149 dB**, if the OX08B40 has 140 dB. notes-118 uses 140 dB as EST.

### 2.3 IMX490, EMVA 1288 measurement (Lucid TRI054S-CC, colour)

Source for all rows: [Lucid product page][lucid490], PAGE.

| Quantity | Value | Unit | Label |
|---|---|---|---|
| Dynamic range | 123.6 | dB | PUB |
| Maximum SNR | 50.8 | dB | PUB |
| Saturation capacity, both sub-pixels combined | 120,000 | e- | PUB |
| Absolute sensitivity threshold, 527.5 nm | 1.5 | photons | PUB |
| Temporal dark noise | 0.54 | e- | PUB |
| Gain | 9.83 | DN (24 bit) / e- | PUB |
| Sensitivity, F5.6 | 2280 | mV | PUB |
| Exposure range | 86.128 us to 5 s | - | PUB |
| Frame rate, 8 bit / 24 bit full / 24 bit binned | 20.8 / 6.93 / 30 | fps | PUB (values of the camera, not of the bare sensor) |
| QE | about 0.69 (0.67 to 0.72) | - | DER (0.54 + 0.5) / 1.5; formula from memory of EMVA 1288, no source page read |
| PRNU, DSNU, dark current | not found | - | - |
| QE as numbers | not found (only an interactive graph) | - | - |

Two checks (DER):
- 10^(50.8/10) = 120,226 e-, which agrees with the published 120,000 e-. The peak SNR is pure shot noise.
- 20·log10(120,000 / 0.54) = **106.9 dB, not 123.6 dB**. The rest comes from the lower sensitivity of the small sub-pixel. A model with one well of 120,000 e- would therefore lose about 17 dB. Model both sub-pixels, or take saturation at 1.5 x 10^(123.6/20) = 2.27 million photons per pixel.

### 2.4 Sony sensitivity values and corrections to notes-118

| Part | Quantity | Value | Label | Source | Read |
|---|---|---|---|---|---|
| IMX735 | sensitivity, green, F5.6, 1/30 s | 880 mV | PUB | [Sony][imx735] | PAGE |
| IMX735 | frame rate, all pixels | **45 fps (3AD), 40 fps (4AD)**; notes-118 had "not read" | PUB | same | PAGE |
| IMX735 | range with LFM / range priority | 106 / 130 dB | PUB | same | PAGE |
| IMX728 | frame rate, 3857x2177 | **45 fps**; notes-118 had "not read" | PUB | [Leopard][li728] | READ |
| IMX390 | sensitivity, green, F5.6, 1/30 s | 1,953 mV | PUB | [Sony][imx390] | PAGE |
| IMX390 | dynamic range | **120 dB; 110 dB with LFM**. notes-118 has 110 for both | PUB | same | PAGE |
| IMX390 | frame rate and ADC | 60 fps at 10 bit, 40 fps at 12 bit | PUB | same | PAGE |
| IMX490 | frame rate of the sensor itself | not found (20.8 fps is the Lucid camera) | - | - | - |

ADC bits found: IMX390 10 and 12 (PUB, above); IMX490 10 and 12 (PUB, [Lucid][lucid490], PAGE); OmniVision R32 sensor 10 (PUB, [R32][r32], READ); all other parts not found.

---

## 3. Newer imagers, 2024 to 2026

| Part | Pixels | Pitch | Range | fps | Filter | Label | Source | Read |
|---|---|---|---|---|---|---|---|---|
| **Sony IMX828** | 3848x2168 | 2.1 um | 150 dB (range priority), 120 dB with LFM | 45 | not found | PUB | [Sony][imx828] | PAGE |
| **OmniVision OX08D20** | 3840x2160 | 2.1 um | not found | 30 (HDR6), 55 (HDR4), 60 (HDR3) | not found | PUB | [brief][ox08d20] | READ |
| **OmniVision OX08D30** (Sept 2026) | 3840x2160 | 2.1 um | not found | 40 | RGGB | PUB | [Electronics For You][ox08d30] (pixels, pitch, fps); [NVIDIA list][nvjson] (filter) | PAGE; READ |
| **OmniVision OX12A10** | 4624x2600 | 2.1 um | not found | 30 | not found | PUB | [brief][ox12a10] | READ |
| OmniVision OX05D10 | 2880x1920 | 2.1 um | not found | 60 | RGGB | PUB | [product page][ox05d10] | SUM |
| OmniVision OX03H10 | 3 MP | not found | not found | not found | RGGB | PUB | [NVIDIA list][nvjson] | READ |
| OmniVision OX08E30 (module is named OX08E10) | 8.3 MP | not found | not found | not found | RGGB | PUB | [NVIDIA list][nvjson] | READ |
| **onsemi AR0341AT** | 1920x1536 | 2.1 um | 150 dB with LFM | 60 | RGGB | PUB | [onsemi][ar0341] | SUM |
| onsemi AR0826AT | 3848x2168 | 2.1 um | 140 dB | not found | RGGB | PUB | [onsemi][ar0826] (range); [NVIDIA list][nvjson] (filter) | SUM; READ |
| onsemi AR0827 | 8.3 MP | not found | not found | not found | RGGB | PUB | [NVIDIA list][nvjson] | READ |
| Sony IMX623 | 3.01 MP | not found | not found | not found | RGGB | PUB | [NVIDIA list][nvjson] | READ |
| Sony IMX775 (cabin) | about 5 MP | 2.1 um | not found | not found | RGB-IR | PUB | [S&P Global][imx775] | SUM |
| Samsung, newer than 1H1 | not found | | | | | - | - | - |

More on two of them:
- **IMX828:** sensitivity 1,222 mV (green, F5.6, 1/30 s), diagonal 9.28 mm (PUB, [Sony][imx828], PAGE).
- **Next onsemi 2.1 um pixel, product not named** ([IISW 2025 R02.2][r022], PUB, READ): full well 10,000 e- plus 2,200,000 e- overflow; read noise 0.8 e-, or 0.6 e- with multiple sampling; 124 dB in one exposure of 10 ms; 150 dB with a second exposure.

---

## 4. Lenses

### 4.1 Published module lenses

| Module, sensor | HFOV | Focal length | F-number | Label | Source | Read |
|---|---|---|---|---|---|---|
| Leopard IMX728 030H | 30° (V 17°, D 34.4°) | 15.34 mm ±2.5 % | 1.6 ±5 % | PUB | [Leopard][li728] | READ |
| Leopard IMX728 070H | 70° (V 39.3°, D 80.1°) | 6.6 mm ±3 % | 1.6 ±5 % | PUB | same | READ |
| Leopard IMX728 120H | 120° (V 65°, D 140°) | 4.01 mm ±3 % | 1.6 ±5 % | PUB | same | READ |
| Sensing AR0820 H30 | 30° (V 17°) | 15.3 mm | 1.6 | PUB | [Sensing][jv8s] | READ |
| Sensing AR0820 H60 | 60° (V 33°) | 7.87 mm | 1.8 | PUB | same | READ |
| Sensing AR0820 H120 | 120° (V 66°) | 4.01 mm | 1.6 | PUB | same | READ |
| Leopard AR0820 060H | 59° (V 32.2°, D 68°) | 7.87 mm | 1.8 | PUB | [Leopard][li0820] | READ |
| Leopard AR0820 110H | 109.6° (V 54.8°, D 125.8°) | 4.47 mm | 1.6 | PUB | same | READ |
| Leopard AR0820 GMSL3 110H | 110° | 4.49 mm | 1.6 | PUB | [Leopard][li0820g3] | READ |
| Leopard IMX390 060H | 60.6° (V 36.1°, D 74.5°) | 6.0 mm | not found | PUB | [Leopard][li390] | READ |
| Leopard IMX390 120H | 122° (V 74°, D 148°) | 2.8 mm | not found | PUB | same | READ |
| Leopard IMX390 200H (surround) | 200° | 0.95 mm ±5 % | not found | PUB | same | READ |
| Leopard AR0233 060H | 59.8° | 5.83 mm | 1.8 | PUB | [Leopard][li0233] | SUM |
| Leopard AR0233 120H | 120.3° | 2.914 mm ±5 % | 1.8 | PUB | same | SUM |
| Leopard OX08B40 060H / 120H | 60° / 120° | 7.87 / 4.132 mm | 1.8 / 1.6 | PUB | [Leopard][li08b40] | SUM |
| comma 3X road camera, OX03C10 | 40.0° | 8.0 mm | not found | PUB; angle DER 2·atan(964 / 2648 px) | [openpilot hw.h][ophw], [camera.py][opcam] | READ |
| comma 3X wide camera, OX03C10 | not computed (strongly distorted) | 1.71 mm, 567 px | not found | PUB | same | READ |

**Typical set (EST from the table):** front far 30°, 15.3 mm, F1.6. Front main 60 to 70°, 6.6 to 7.9 mm, F1.6 to F1.8. Front wide and side 100 to 120°, 4.0 to 4.5 mm, F1.6. Surround 190 to 200°, 0.95 mm on a 1/2.7" chip. The NVIDIA list has the same classes: 30, 70, 120 and 191 to 204° ([NVIDIA list][nvjson], READ).

### 4.2 Distortion, edge brightness, IR cut

| Lens | Quantity | Value | Label | Source | Read |
|---|---|---|---|---|---|
| Sensing H30 / H60 / H120 | maximum optical distortion | -2.7 / -14 / -57.9 % | PUB | [Sensing][jv8s] | READ |
| Leopard AR0820 GMSL3 110H | optical distortion at 10.285 mm | -75 % | PUB | [Leopard][li0820g3] | READ |
| same | relative brightness at 10.285 mm image circle | 64 % | PUB | same | READ |
| RGGB modules (IMX728, AR0820) | IR cut | 650 nm | PUB | [Leopard][li728] | READ |
| RCCB module (IMX728) | IR cut | 700 nm | PUB | [Leopard RCCB][li728rccb] | READ |

Check (DER): a distortion-free 4.01 mm lens on the IMX728 would give 2·atan(3856 x 2.1 um / 2 / 4.01 mm) = 90.6°. The module has 120°. **A 120° automotive lens must be modelled with strong barrel distortion, not as a pinhole.** An equidistant model gives 115.7°, close to it. The 30° lens fits a pinhole (29.6°).

### 4.3 Sharpness (MTF)

| Item | Value | Label |
|---|---|---|
| Published MTF target for a car front camera or its lens | **not found** | - |
| IEEE standard 2020 (approved December 2024) defines the test methods | exists; limits not found | PUB, [IEEE][p2020], SUM |
| Nyquist frequency, 2.1 um / 3.0 um pixels | 238 / 167 lp/mm | DER 1000 / (2 x pitch) |
| Ceiling at Nyquist, perfect F1.6 lens, 550 nm, 2.1 um | 0.74 (lens) x 0.64 (pixel) = 0.47 | DER, diffraction and square pixel only |
| Ceiling at half Nyquist, same case | 0.87 x 0.90 = 0.78 | DER, same |

Real lenses are below these ceilings. Any lens blur in the converter stays **EST** until a slanted-edge measurement exists.

---

## 5. Exposure time limits

| Case | Limit or value | Label | Source | Read |
|---|---|---|---|---|
| KITTI recording cars | at most 2 ms | PUB | [KITTI setup][kitti] | READ |
| nuScenes recording cars | at most 20 ms, lens 5.5 mm F1.8 | PUB | [Scale nuScenes page][nuscenes] | SUM, page itself gave 404 |
| onsemi example, direct sun / moonless night | 2 / 30 ms | PUB | [R42][r42] | READ |
| openpilot, OX03C10 at 20 fps | at most 48.7 ms | DER 2016 x 24.145 us | [openpilot][opox] | - |
| openpilot, AR0231 at 20 fps | at most 40 ms | PUB (2133 lines) | [openpilot][opar] | READ |
| LED mode, any light | at least about 10 to 11 ms | PUB | section 1.3 | READ |
| Simulation study, best at 50 lux | 20 to 30 ms; usable 5 to 30 ms | PUB | [Lin 2024][lin2024] | PAGE |
| Patent text, automotive | a few us up to 10 ms | PUB | [US 11341667][pat] | SUM |
| Official day or night limit from a car maker | **not found** | - | - | - |

**Suggested default (EST from the table):** day 0.05 to 2 ms without LED mode, 11 ms on the small sub-pixel or overflow path with LED mode; night up to 20 ms, 30 ms as the outer limit at 30 fps.

Blur formula used in [Lin 2024][lin2024] (PAGE): blur in px = object size in px x speed x exposure / object size in m.

---

## 6. Limits of the method that follow from these numbers

- **A phone or dashcam clip has one exposure and is already tone-mapped, 8 or 10 bit.** The extra range of a 120 to 150 dB sensor is not in the clip. The converter can show what the target would clip, how noisy it would be and how its transitions look. It cannot restore burnt-out highlights. Say this in the report.
- The same holds for LED flicker, for rolling-shutter skew and for motion blur that the source already has. Longer blur can be added; existing blur cannot be removed reliably.
- The noise of the target can only be added where the source has less noise than the target would have.

These three points are reasoning (EST), not taken from a source.

---

## 7. Open gaps

1. Line time or HTS/VTS: IMX735, IMX728, IMX490, AR0823AT, AR0233AT, AR0147AT, OX08B40, OX08D10, 1H1, 4AC. IMX390 is only a conditional value.
2. PRNU and DSNU: not found for any of the 13. Dark current only for an older OmniVision pixel.
3. QE curves as numbers: only pictures in papers (R43) and an interactive graph (Lucid).
4. Full well and noise for a **named product**: IMX490 only (plus the AR0821 data sheet). All others are matched by inference.
5. Colour filter: IMX735, AR0147AT, 4AC, IMX828, OX12A10, OX08D20.
6. MTF targets, and official exposure limits.
7. ISOCELL Auto 4AC: nothing beyond notes-118.
8. EMVA values of small global-shutter relatives (AR0234 and similar): one search, no value that could be tied to the part.
9. Pages that could not be opened: TIER IV camera manuals (404), TI e2e forum and Business Wire (403), a Stanford MTF paper (timeout).

---

[imx728v3]: https://lkml.iu.edu/2502.1/06778.html
[li728rccb]: https://leopardimaging.com/wp-content/uploads/2023/12/LI-IMX728RCCB-96717-120H-DSL_Datasheet.pdf
[li728]: https://leopardimaging.com/wp-content/uploads/2025/11/LI-IMX728-GM2B-xxxH-xx-AA_Datasheet.pdf
[li390]: https://leopardimaging.com/wp-content/uploads/pdf/LI-IMX390-GMSL2-xxxH_Datasheet.pdf
[li0820]: https://leopardimaging.com/wp-content/uploads/pdf/LI-AR0820-GMSL2-xxxH_datasheet.pdf
[li0820g3]: https://leopardimaging.com/wp-content/uploads/2023/12/LI-AR0820-GMSL3-110H_Datasheet.pdf
[li0233]: https://www.mouser.com/datasheet/2/233/LI_AR0233_GW5200_GMSL2_xxxH_datasheet-1892164.pdf
[li08b40]: https://mouser.com/datasheet/2/233/LI_LEO_OX08B40_OAX40_GM2A_xxxH_Datasheet-3420540.pdf
[jv8s]: https://nnz-ipc.ru/files/documentation/sensing/jv8s-ar0820c-5300-g2a-hxxx_en.pdf
[lucid490]: https://thinklucid.com/product/triton-5-mp-imx490/
[lucidtb]: https://thinklucid.com/tech-briefs/sony-imx490-hdr-sensor-and-flicker-mitigation/
[ar0823]: https://www.onsemi.com/products/sensors/image-sensors/ar0823at
[ar0820]: https://www.onsemi.com/products/sensors/image-sensors/ar0820at
[ar0147]: https://www.onsemi.com/products/sensors/image-sensors/ar0147at
[ar0341]: https://www.onsemi.com/products/sensors/image-sensors/ar0341at
[ar0826]: https://www.onsemi.com/products/sensors/image-sensors/ar0826at
[ar0233pdf]: https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/7169/AR0233AT-3688810.pdf
[ar0821]: https://www.onsemi.com/pub/Collateral/AR0821-PD-D.PDF
[r42]: https://imagesensors.org/Past%20Workshops/2023%20Workshop/2023%20Papers/R42.pdf
[r43]: https://imagesensors.org/Past%20Workshops/2023%20Workshop/2023%20Papers/R43.pdf
[r32]: https://imagesensors.org/Past%20Workshops/2019%20Workshop/2019%20Papers/R32.pdf
[r051]: https://imagesensors.org/Past%20Workshops/2025%20Workshop/2025%20Papers/R05.1_Noguchi.pdf
[r022]: https://imagesensors.org/Past%20Workshops/2025%20Workshop/2025%20Papers/R02.2_Innocent.pdf
[isscc20]: https://harvestimaging.com/blog/?p=1786
[oh2020]: https://mdpi.com/1424-8220/20/5/1390
[nvjson]: https://developer.nvidia.com/search-data/drive_agx_thor_ecosystem_vendors.json
[nvforum0820]: https://forums.developer.nvidia.com/t/modify-camera-driver-resolution-from-3848x2168-to-1920x1080/227722
[nextchip]: https://www.edge-ai-vision.com/wp-content/uploads/2023/06/E2T11_Yoo_Nextchip_2023.pdf
[opox]: https://raw.githubusercontent.com/commaai/openpilot/v0.9.8/system/camerad/sensors/ox03c10.cc
[opoxreg]: https://raw.githubusercontent.com/commaai/openpilot/v0.9.8/system/camerad/sensors/ox03c10_registers.h
[opoxcl]: https://raw.githubusercontent.com/commaai/openpilot/v0.9.8/system/camerad/sensors/ox03c10_cl.h
[opar]: https://raw.githubusercontent.com/commaai/openpilot/v0.9.8/system/camerad/sensors/ar0231.cc
[oparreg]: https://raw.githubusercontent.com/commaai/openpilot/v0.9.8/system/camerad/sensors/ar0231_registers.h
[ophw]: https://raw.githubusercontent.com/commaai/openpilot/v0.9.8/system/camerad/cameras/hw.h
[opcam]: https://raw.githubusercontent.com/commaai/openpilot/v0.9.8/common/transformations/camera.py
[ti390]: https://e2echina.ti.com/cfs-file/__key/communityserver-discussions-components-files/120/camera_038CD58B_.doc
[imx735]: https://sony.mediaroom.com/2023-09-12-Sony-Semiconductor-Solutions-to-Release-CMOS-Image-Sensor-for-Automotive-Cameras-with-Industry-Leading-17-42-Effective-Megapixels
[imx390]: https://sony.mediaroom.com/2017-04-12-Sony-Commercializes-the-Industrys-First-1-Automotive-2MP-High-Sensitivity-CMOS-Image-Sensor-with-LED-Flicker-mitigation-and-HDR
[imx828]: https://sony.mediaroom.com/2025-10-27-Sony-Semiconductor-Solutions-to-Release-Industrys-First-CMOS-Image-Sensor-for-Automotive-Applications-with-Built-in-MIPI-A-PHY-Interface
[imx775]: https://autotechinsight.spglobal.com/news/5284375/sony-semiconductor-announces-imx775-cmos-camera-sensor-for-advanced-in-cabin-automotive-monitoring
[ox03c10]: https://ovt.com/wp-content/uploads/2024/07/OX03C10-PB-v1.3-WEB.pdf
[ox08b40]: https://ovt.com/wp-content/uploads/2024/07/OX08B40-PB-v1.1-WEB.pdf
[ox08d10]: https://www.ovt.com/wp-content/uploads/2025/10/OX08D10-PB-v1.1-WEB.pdf
[ox08d20]: https://www.ovt.com/wp-content/uploads/2025/10/OX08D20-PB-v1.0-WEB.pdf
[ox08d30]: https://www.electronicsforu.com/news/automotive-image-sensor-improves-hdr-vision-for-driving
[ox12a10]: https://www.ovt.com/wp-content/uploads/2025/10/OX12A10-PB-v1.1-WEB.pdf
[ox05d10]: https://www.ovt.com/products/ox05d10/
[theiacel]: https://www.ovt.com/wp-content/uploads/2023/09/A-New-Era-for-Single-Exposure-HDR-TheiaCel.pdf
[sam4ac]: https://news.samsung.com/global/samsung-introduces-its-first-isocell-image-sensor-tailored-for-automotive-applications
[p2020]: https://standards.ieee.org/ieee/2020/6765
[kitti]: https://www.cvlibs.net/datasets/kitti/setup.php
[nuscenes]: https://scale.com/open-av-datasets/nuscenes
[lin2024]: https://www.mdpi.com/1424-8220/24/16/5135
[pat]: https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11341667
