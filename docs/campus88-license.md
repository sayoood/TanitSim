# Campus crossing scan

The static environment in [campus88.glb](../public/campus88.glb) derives from [UCLA-VAIL's SidewalkBench GS Assets](https://huggingface.co/datasets/UCLA-VAIL/SidewalkBench-GS-Assets). The [pinned repository](https://huggingface.co/datasets/UCLA-VAIL/SidewalkBench-GS-Assets/tree/5754b469ee4c5ccd4bb6452cede5a7b007ed5392) identifies the license as MIT. Credit goes to UCLA-VAIL and the SidewalkBench contributors. The dataset card does not provide a separate dated copyright line.

The input was the ucla_crosswalk scene's gs.ply. Its SHA-256 is `50531bc5c9a9a94598a162b2e934564d1265086088bdbbf797130408c67b25b7`.

TaniWorld crops a single block, aligns and levels the scan, adjusts the shoulders, removes the original traffic controls and drive surface, filters floating kernels, selects representative Gaussians and packs the oriented covariance, opacity and base colour into a custom GLB. The result uses a separate simulated road. The adaptation has SHA-256 `366d53e7872aa26509411b3db891c5b3c772f637b1298f4c5582ddfe3056d397`. To reproduce, use Python 3.11 or newer with NumPy and run `python tools/pack88.py path/to/ucla_crosswalk/gs.ply` at the project root. Keep this notice with copies of the scan.

## The MIT License

Copyright (c) UCLA-VAIL and SidewalkBench contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

