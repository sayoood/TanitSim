# Convert a real drive to an automotive imager
What to choose, and how to read the numbers.

1. Predict first, it costs nothing: `convert {"source": "phone", "imager": "all", "lens": "main60"}`. "Field covered" below 100 % means black borders: take a narrower lens.
2. `source` is the camera that filmed. If its field of view is known, give `hfov`.
3. `scene` is the light on the street in the video. It decides exposure and noise.
4. Trial: `"file": "...", "seconds": 1, "picture": true`. Then without `seconds`. Long videos run as a job.

How to read: "sharpness reached" compares with a real imager; the converter cannot invent detail that the video does not have. A colour difference below 2 is hardly visible. Burnt sky stays burnt. Areas "as good as this imager" are measured in the video itself: there its error is not larger than 1.5 times the noise of the imager.

What it does not do: move the camera, change the weather, or add objects.
Real drives show people and number plates. The files stay on this computer; do not publish them.
