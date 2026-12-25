# Automotive camera numbers and a shared camera look (notes 117)

Labels: **PUB** = published, with link. **DER** = derived, formula shown. **EST** = estimate, no source. "Not found" is a real answer here: most datasheets are closed, and several PDFs could not be read by the tools (only search summaries). Companion file: `camera-presets.json`.

## 1. Sensors

| Sensor | Pixels | Pitch | Saturation / full well | Read noise | Dynamic range | HDR method | Bits | Filter | Source |
|---|---|---|---|---|---|---|---|---|---|
| Sony IMX490 | 2880x1860 (Lucid), 5.4 MP | 3.0 um | 120,000 e- (EMVA 1288) PUB | 0.54 e- (temporal dark noise) PUB | 123.6 dB (EMVA) PUB; Sony: 120 dB, 140 dB mode | two sub-pixels per pixel, high and low conversion gain, 4 channels merged to 24 bit | 12 ADC, 24 combined | RGB (Sony list) | [Lucid Triton IMX490](https://thinklucid.com/product/triton-5-mp-imx490/), [Sony automotive list](https://www.sony-semicon.com/en/products/is/automotive/automotive.html) |
| Sony IMX728 | 8.39 MP | 2.1 um | not found | not found | not found | Split-Pix HDR + LFM | not found | RGB | [Sony list](https://www.sony-semicon.com/en/products/is/automotive/automotive.html), [TechInsights](https://www.techinsights.com/ko/node/51258) |
| Sony IMX390 | 2.45 MP | 3.0 um | not found (no EMVA report found) | not found | not found | not found | 10/12 | RGB | [Sony list](https://www.sony-semicon.com/en/products/is/automotive/automotive.html) |
| onsemi AR0233 | 2048x1280 active, 1080p60 | 3.0 um | not found | not found | >95 dB single exposure, >140 dB multi-exposure, 120 dB with LFM PUB | dual conversion gain, multi-exposure | not found | RGB/RCCB options | [onsemi](https://www.onsemi.com/products/sensors/image-sensors/ar0233at), [Vision Systems](https://www.vision-systems.com/embedded/article/16750680/scalable-line-of-cmos-image-sensors-for-automotive-applications-introduced) |
| onsemi AR0820 | 3840x2160, 40 fps | 2.1 um | not found | not found | 140 dB HDR PUB | multi-exposure, linear mode too | 12 ADC, RAW12 to RAW24 | not found | [onsemi](https://www.onsemi.com/products/sensors/image-sensors/ar0820at), [TI](https://ti.com/document-viewer/lit/html/TIDUF05/GUID-5CAE2B19-086D-4352-AEC3-F7F9B6C51279) |
| onsemi AR0823 | 8.3 MP, 1/1.8" | 2.1 um | not found | not found | LFM part (value not read) | Hyperlux | not found | not found | [onsemi](https://www.onsemi.com/products/sensors/image-sensors/AR0823AT) |
| OmniVision OX08B40 | 3840x2160, 36 fps | 2.1 um | not found | not found | 140 dB, 82 dB on first DCG exposure PUB | DCG + 4 captures, LFM | not found | RGB (RCCB variants exist, not confirmed) | [OmniVision brief](https://ovt.com/wp-content/uploads/2024/07/OX08B40-PB-v1.1-WEB.pdf) (PDF unreadable, summary only) |
| onsemi AR0231 | 1928x1208 | 3.0 um | not found | not found | not found | not found | not found | not found | [Leopard datasheet](https://leopardimaging.com/wp-content/uploads/pdf/LI-AR0231-GMSL2-CFM-xxxH-010_datasheet.pdf) |
| OV2778, comma OX03C10 | OX03C10: 2.5 MP | not found | not found | not found | not found | not found | not found | not found | [OX03C10 brief](https://ovt.com/wp-content/uploads/2024/07/OX03C10-PB-v1.3-WEB.pdf) (not read) |

Only one sensor has measured electron numbers (IMX490). SNR1 and dark current were not found for any part. RCCB/RCCG/RYYCy: not found with numbers; the sim should stay RGB.
Rule of thumb used for estimates (EST): single-exposure well scales with pixel area, so 2.1 um is about 0.49 of 3.0 um. DER: for AR0233, fullWell = read noise x 10^(95/20) = 1.5 x 56,234 = 84,000 e- (95 dB is PUB, 1.5 e- is EST). Check on IMX490: 120,000 / 0.54 = 222,000 = 107 dB; EMVA says 123.6 dB, so the EMVA figure counts the merged HDR range. Treat "well / read noise" as a single-mode estimate only.

## 2. Lenses and calibrations

| Dataset / camera | Resolution | Focal length (px) | Field of view | Distortion | Source |
|---|---|---|---|---|---|
| nuScenes CAM_FRONT | 1600x900 | fx = fy = 1266.42, c = (816.27, 491.51) PUB | 64.6 deg horizontal (DER: 2 atan(800/1266.4); paper also 64.56) | no coefficients in the intrinsics found | [arXiv 2306.10988](https://arxiv.org/pdf/2306.10988) |
| KITTI cam 2 (rectified) | 1242x375 | 721.54, c = (609.56, 172.85) PUB (search text) | 81.4 deg horizontal, 29.1 deg vertical (DER) | rectified, so 0 | [KITTI calib copy](https://www.github.com/motrom/kittitracking-pdeft/blob/v2/calibs.py) |
| Waymo front | 1920x1280 | not found | +-25.2 deg, 50.4 total PUB | OpenCV style (Brown-Conrady, k1 k2 k3 p1 p2); values not found | [Waymo paper](https://arxiv.org/pdf/1912.04838), [NCore](https://nvidia.github.io/ncore/conversions/waymo/waymo.html) |
| Argoverse 2 ring_front_center | 1550 x 2048 (portrait, width x height) | 1773.5, cx = 775.8 | 47.2 deg horizontal (DER: 2 atan(775/1773.5)) | k1 about -0.21, k2 about 0.33, labels unconfirmed | [AV2 guide](https://argoverse.github.io/user-guide/datasets/sensor.html) |
| WoodScape fisheye | not confirmed | 4th order polynomial angle to radius (KB4 type): r = k1 t + k2 t^2 + k3 t^3 + k4 t^4 | about 190 deg class (not confirmed) | coefficients not found | [arXiv 1905.01489](https://ar5iv.arxiv.org/html/1905.01489) |
| comma / openpilot, ZOD | not found | not found | not found | not found | no source reached |
| Leopard AR0231 wide module | 1928x1208 | f 2.16 mm = 720 px (DER: 2.16 mm / 3 um) | 176 deg listed | fisheye | [Leopard 176H](https://leopardimaging.com/wp-content/uploads/2024/07/LI-AR0231-GMSL2-CFM-176H-000_Datasheet.pdf) |

Vignetting and fringe (all weak evidence): a DXOMARK sample report of one robotics camera lists 26 percent maximum vignetting, chromatic aberration below 1 px, corner acutance 0.62 vs centre 0.72 ([DXOMARK sample](https://corp.dxomark.com/wp-content/uploads/2024/03/DXOMARK_Report_Sample_robotics_stereovision_rgb.pdf)); one lens patent has lateral CA within 1.6 um and relative illumination above 42 percent at the largest field angle ([patent 11112583](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11112583)). DER: caPx = 1.6 um / pitch (0.53 px at 3.0 um, 0.76 px at 2.1 um). DXOMARK measures LCA with +-0.5 px accuracy, so tiny fringes are below what is measured. ISP leftovers (sharpening, denoise, JPEG/H.264 traces): no numbers found; sharpen and blur values are EST.

Haze (Koschmieder, [WMO guide](https://old.wmo.int/extranet/pages/prog/www/IMOP/publications/CIMO-Guide/Prelim_2018_ed/8_I_9_en_MR_tc.pdf), contrast threshold 0.02): extinction beta = 3.912 / V. Transmission at distance d: exp(-beta d). V = 5000 m: beta 0.00078 /m; 1000 m: 0.0039; 200 m: 0.0196; 50 m: 0.078. Classes (international, [Wikipedia](https://en.wikipedia.com/wiki/Visibility)): fog under 1 km, mist 1 to 2 km, haze 2 to 5 km. Pilots use 0.05 threshold (constant 3.0). Rain-intensity to visibility: not found.

## 3. Presets (full values in the JSON)

| Preset | Size | hfov | k1 / k2 | fullWell e- | readNoise e- | night gain dB | bits | corner light | caPx | blurPx | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|
| off | 1920x1080 | 60 | 0 | 0 (no noise) | 0 | 0 | none | 1 | 0 | 0 | none needed |
| clean reference | 1920x1080 | 60 | 0 | 0 | 0 | 0 | 8 | 1 | 0 | 0 | none needed |
| front camera 5 MP IMX490 | 2880x1860 | 60 EST | -0.05 / 0 | 120000 PUB | 0.54 PUB | 12 EST | 12 PUB | 0.75 | 0.5 DER | 0.6 | sensor measured, lens EST |
| front camera 8 MP HDR | 3840x2160 | 60 EST | -0.04 / 0 | 30000 EST | 2.0 EST | 18 | 12 | 0.75 | 0.76 DER | 0.7 | mostly EST |
| front camera 2 MP | 1920x1080 | 100 EST | -0.22 / 0.05 | 84000 DER | 1.5 EST | 18 | 12 | 0.6 | 0.53 DER | 0.8 | 95 dB PUB |
| surround fisheye | 1280x960 | 190 | KB4 all 0 | 40000 EST | 2.5 EST | 18 | 10 | 0.45 | 1.0 | 1.0 | model type PUB, rest EST |
| dash cam | 1920x1080 | 110 | -0.25 / 0.08 | 9000 EST | 3.5 EST | 24 | 8 | 0.5 | 1.2 | 1.1 | all EST |
| robot eye 512x320 | 512x320 | 90 | -0.08 / 0 | 12000 EST | 3.0 EST | 18 | 8 | 0.65 | 0.4 | 0.6 | design choice |

Pinhole focal length in px: fx = (width/2) / tan(hfov/2). Brown-Conrady on normalised x/z: x_d = x (1 + k1 r^2 + k2 r^4 + k3 r^6), r^2 = x^2 + y^2 (negative k1 = barrel). Fisheye: r = fx (t + k1 t^3 + k2 t^5 + k3 t^7 + k4 t^9), t = angle to the axis.

## 4. Noise formula for a shader (linear light, 1.0 = white)

Meaning of the inputs: white (1.0) just fills the well at gain 0 dB. G = 10^(gainDb/20). Electrons per unit light N = fullWell / G.

```
// L: linear light after exposure, before tone curve. z1,z2,z3: independent N(0,1) per pixel and channel.
float N    = fullWell / G;                       // electrons at L = 1
float varS = L / N;                              // shot noise variance (Poisson: var = electrons)
float varR = (readNoise / N) * (readNoise / N);  // read noise variance (electrons -> light)
float sig  = sqrt(varS + varR);                  // total sigma in light units
L += sig * z1 + prnu * L * z2;                   // prnu: fixed pattern, use a hash of the pixel only, not of the frame
float q = 1.0 / (pow(2.0, bits) - 1.0);          // quantising: round after the tone curve, add dither of +-q/2
```
Use the Gaussian only above about 10 electrons; below that clamp L at 0. Mid grey L = 0.18 with fullWell 84000, G = 1: sigma = sqrt(0.18/84000) = 0.0015 (0.37 of an 8 bit step). Same scene at +18 dB (G = 7.9): sigma = 0.0135 (3.4 steps).
Link to existing code: `optics.js` adds `n*grain*.008*sqrt(c)`, with n a sum of three uniforms of std 0.5, so sigma = 0.004 * grain * sqrt(c). Equal shot noise needs grain = 250 * sqrt(G / fullWell): fullWell 84000 gives 0.86, 12000 gives 2.5. The current `lensPreset.noise = .28` is equivalent to a well of 800,000 e-, i.e. practically noiseless. The existing grain has no read-noise floor except the `max(c,.018)` clamp, no per-channel independence, and its hash is frame-seeded only through `seed` (fine).

## 5. What the simulator has today (file, function)

| Path | File / function | What exists | Noise now | Notes |
|---|---|---|---|---|
| Sensor cameras, optical mode | `src/optics.js` `cameraPipeline().render`, `imageShader` | HDR half-float target, auto-exposure meter, blur sigma (`c.sigma`, 3x3 tent), `evFalloff` vignette (EV at corner), `glare` veil, radial `kc` distortion in `inverse` chunk, tone map via `#include <tonemapping_fragment>` | grain at line ~93 (`c.noise`) | best place for the shared look |
| Sensor cameras, pinhole | `src/view.js` `drawSensor` (line ~502) | direct framebuffer, ACES, `toneMappingExposure` | none | must route to optics for noise |
| Preview of sensor | `src/view.js` `show` (~line 534) | same optics call | same | |
| Main view and cabin | `src/view.js` line 77, 145 | `ACESFilmicToneMapping` (CustomToneMapping in photo mode) | none | leave untouched or opt-in post pass |
| Camera panel | `src/main.js` ~line 520 to 534 | fields `cornerK`, `sigma`, `vignette`, `veil`, `noise` | | add preset menu here |
| Dataset defaults | `src/data.js` line 30 `lensPreset` | `{cornerK:-.047,sigma:1.04,vignette:.39,veil:.011,noise:.28}`; line 36 writes `distortion`, `K` | | manifest should store the preset name and full numbers |
| Post-hoc export noise | `src/augment-run.js` ~lines 36 to 90, `augment.js` line 902 | seeded Gaussian in 8 bit after JPEG-free canvas read, kelvin gain | yes | second noise path: must not stack with the camera look (double noise) |
| Labels (depth, class, instance) | `src/pixels.js` `render` (~98 to 133) | `raw` target in codes, warped with the same `inverse` chunk imported from `optics.js`, nearest sampling | none, correct | |
| Training hall eye | `src/look-hall.js` `eye()` lines 41 to 48 | `eyeRaw` -> `eyeFilm` shader: vignette `1-.35 d^2`, ACES fit, gamma 1/2.2 -> `eyePic`; `overlay()` | none | |
| Hall renderer | `src/gym-hall.js` line 9 | `NoToneMapping` | none | |

Shared function plan: new file `src/camera-look.js` (pure, no scene access) exporting
- `export const cameraLookGLSL` : GLSL chunk with `vec3 camVignette(vec3 c, vec2 q)`, `vec3 camNoise(vec3 lin, vec2 pix, float seed)`, `vec3 camFringe(sampler2D t, vec2 uv)` (radial R/B shift, caPx), `vec3 camSharpen(...)`, `vec3 camQuantize(vec3 c)`, and one entry `vec3 cameraLook(...)`; uniforms `fullWell, readNoise, gainLin, prnu, bits, vignette, caPx, sharpen`.
- `export function lookUniforms(preset, state)` and `export function presetFromName(name)` reading `camera-presets.json`.
Include the chunk in: `optics.js` `imageShader` (replace the grain block and the `evFalloff` term; keep `sigma` blur there), `look-hall.js` `eyeFilm` (before the ACES line; replace the fixed `.35` vignette), and optionally a final pass for the main view in `view.js` `show`. Order everywhere: lens (distortion, fringe, blur) -> exposure -> noise in linear light -> tone curve -> quantise. Extend `inverse` in `optics.js` (and `lensModel` in `src/projection.js`) with k2, k3 and a fisheye branch in this one place, so the picture and the labels get the same warp.
Must stay untouched: `pixels.js` colour-free code targets (no noise, no blur, no fringe, no sharpen, no quantise; nearest sampling; geometry warp only, from the same `inverse`); depth maps (`maps` in `data.js`); lidar and surround reference renders. Lens distortion must reach labels and `distortion`/`K` in the manifest (`data.js` line 36); noise, fringe, blur must not.
Not tested: nothing was run; all file facts above come from reading the sources only.
