# Automotive imagers in TaniWorld (notes 118)

Request of the user: "Add the different types of automotive cameras which can be simulated as configuration possibility in the simulation (the user can choose which imager the cameras he is configuring have)."

Every camera of the rig can now have a real imager. Choose it under **Cameras & drone, Imager**.

## 1. What can be chosen

PUB = published by the maker or a camera maker. DER = calculated from published numbers. EST = estimate, no source found.

| Imager | Pixels | Pixel size | Brightness range | With less LED flicker | Pictures/s | Source |
|---|---|---|---|---|---|---|
| Sony IMX735 | 5777 x 3017 PUB | 2.1 µm DER (13.70 mm diagonal) | 130 dB PUB | 106 dB PUB | not read | [Sony](https://sony.mediaroom.com/2023-09-12-Sony-Semiconductor-Solutions-to-Release-CMOS-Image-Sensor-for-Automotive-Cameras-with-Industry-Leading-17-42-Effective-Megapixels) |
| Sony IMX728 | 3857 x 2177 PUB | 2.1 µm PUB | 120 dB EST | same | not read | [Leopard Imaging](https://leopardimaging.com/wp-content/uploads/2023/12/LI-IMX728-FPDLINKIV-070H_Datasheet.pdf) |
| Sony IMX490 | 2880 x 1860 PUB | 3.0 µm PUB | 123.6 dB PUB, measured | same | not read | [Lucid](https://thinklucid.com/product/triton-5-mp-imx490/) |
| Sony IMX390 | 2017 x 1217 PUB | 3.0 µm PUB | 110 dB PUB | 110 dB PUB | 60 PUB | [Sony](https://sony.mediaroom.com/2017-04-12-Sony-Commercializes-the-Industrys-First-1-Automotive-2MP-High-Sensitivity-CMOS-Image-Sensor-with-LED-Flicker-mitigation-and-HDR) |
| onsemi AR0823AT | 3840 x 2160 PUB | 2.1 µm PUB | 150 dB PUB | same | 60 PUB | [onsemi](https://www.onsemi.com/products/sensors/image-sensors/ar0823at) |
| onsemi AR0820AT | 3848 x 2168 PUB | 2.1 µm PUB | 140 dB PUB | no such mode found | 40 PUB | [onsemi](https://www.onsemi.com/products/sensors/image-sensors/ar0820at), [TI](https://ti.com/document-viewer/lit/html/TIDUF05/GUID-5CAE2B19-086D-4352-AEC3-F7F9B6C51279) |
| onsemi AR0233AT | 2048 x 1280 PUB | 3.0 µm PUB | 140 dB PUB | 120 dB PUB | 60 PUB | [onsemi](https://www.onsemi.com/products/sensors/image-sensors/ar0233at) |
| onsemi AR0147AT | 1344 x 968 PUB | 3.0 µm PUB | 140 dB PUB | same | 60 PUB | [onsemi](https://www.onsemi.com/products/sensors/image-sensors/ar0147at) |
| OmniVision OX08B40 | 3840 x 2160 PUB | 2.1 µm PUB | 140 dB PUB | same | 36 PUB | [OmniVision](https://ovt.com/wp-content/uploads/2024/07/OX08B40-PB-v1.1-WEB.pdf) |
| OmniVision OX08D10 | 3840 x 2160 PUB | 2.1 µm PUB | 140 dB EST ("nearly 3x" its predecessor, no dB value found) | same | 45 PUB | [OmniVision](https://www.ovt.com/products/ox08d10) |
| OmniVision OX03C10 | 1920 x 1280 PUB | 3.0 µm PUB | 140 dB PUB | same | 60 PUB | [OmniVision](https://www.ovt.com/products/ox03c10/), [TechInsights](https://www.techinsights.com/ko/node/37940) |
| Samsung ISOCELL Auto 1H1 | 8.3 MP PUB, taken as 3840 x 2160 | 2.1 µm PUB | 120 dB EST | same | not read | [TechInsights](https://techinsights.com/ko/node/58619) |
| Samsung ISOCELL Auto 4AC | 1280 x 960 PUB | 3.0 µm PUB | 120 dB PUB | same | not read | [Samsung](https://news.samsung.com/global/samsung-introduces-its-first-isocell-image-sensor-tailored-for-automotive-applications) |

Also there: a dash camera (cheap, no extra range, all values EST), the robot eye of hall 4, and "clean picture".

Most numbers were read in search results of these pages, not in the complete data sheets. These are closed for most parts.

## 2. What the choice changes in the picture

| Effect | How |
|---|---|
| **Resolution** | Pixels of the imager; full, 2 x 2, 3 x 3 or 4 x 4 pixels as one. The recorder now takes up to 5888 x 3072, so all 17.4 million pixels of the IMX735 can be recorded (one camera) |
| **Focal length, reach** | Focal length in mm from chip width and field of view. Pixels per degree. Height in pixels of a person 100 m away |
| **Noise** | Shot noise, read noise and pixel differences in linear light. Pixels that are put together have less |
| **Brightness range** | One exposure covers 20 log10(well / read noise). What the published range has more is kept for highlights. Above that the place burns out to white |
| **LED flicker** | Traffic lights are switched about 100 times per second. With 0.4 ms exposure by day a lamp is dark in about 7 of 10 pictures. With the LED mode (LFM) it is steady |
| **Lens** | Typical lens of the use (front, side, near): distortion, darker corners, colour fringe, blur. All EST, all adjustable |

Labels (boxes, depth, IDs) follow the lens and never get noise. The description of a recording says for each camera which imager it had and which of its numbers are estimates (`imager`).

## 3. Model numbers

- Electrons: 120,000 and 0.54 read noise for the IMX490 are measured (EMVA 1288). For the AR0233, 95 dB in one exposure are published; with 1.5 electrons read noise (EST) that is 84,000. All others get the same number per area of a pixel: 84,000 at 3.0 µm, 41,000 at 2.1 µm (EST).
- So two imagers with the same pixel size and range look nearly the same here. That is right for this model, but real chips differ more than that.
- LED: 103 times per second, on for 25 % of the time. A patent text in our search names 100 to 110 per second and about 10 % on, and says that lamps vary widely.
- Not simulated: rolling shutter, motion blur by exposure time, colour filters other than RGB, temperature, flare between lens and chip. LED flicker works for traffic lights, not for lamps of cars or LED signs.

## 4. Where it is

| File | What |
|---|---|
| `src/imagers.js` | The catalogue, sizes, reach, text for the panel, entry for recordings. **Add a new imager here: one line, plus its source in the table above** |
| `src/camera-look.js` | Uses the catalogue for every picture: recorder, screen, robot eyes |
| `src/led-flicker.js` | Light of an LED lamp in the time the shutter is open |
| `src/imager-compare.js` | "Compare imagers": one moment, six imagers |
| `src/data.js` `imagerRig()` | Six cameras with five different imagers |
| `tests/imagers118.test.mjs` | Tests |

**Bug found and fixed:** "Export rig" lost the chosen camera of each entry, because `readRig` did not know the field `look`. Files saved before this build have no imager in them.
