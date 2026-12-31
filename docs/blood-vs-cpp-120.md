# Blood 0.0.28 against C++, measured on TaniWorld tasks

31 December 2026. Programs: `tools/blood-test/`. Raw numbers: `result-wasm.json`, `result-windows.json` there.

## Answer

- **Speed:** Blood reaches C++ on most tasks (at most 5 % slower), although it checks every index and every sum.
  Exceptions: plain terrain is 19 to 29 % slower, contacts in WebAssembly 13 % slower, and after hand tuning the C++ terrain stays 1.5 times (noise alone 1.9 times) faster as a Windows library. In WebAssembly the tuned versions are equal.
- **Quality:** Blood is clearly better at stopping mistakes. C++ can find the same mistakes, but only with several extra tools switched on.
- **Decision:** TaniWorld stays with JavaScript and C++. Blood is three weeks old in public (repository of 12 December 2026), calls itself pre-alpha and promises no stable language before 1.0.
  Look again at version 1.0, or earlier for one small new part that reads foreign data.

## How it was measured

- Five tasks, the same steps in both languages: sort 600,000 points by distance, terrain noise 768 x 768 with 10 rounds of smoothing, 1,500 cars for 300 steps, the 48-128-128-8 control network for 1,024 robots, contacts between 6,000 boxes.
- Both compilers use the same Clang 22 inside. Strict numbers. **All strict versions give the same result, bit for bit.**
- Times in turns, 15 rounds (WebAssembly in Node 24) and 21 rounds (Windows library called from Python). The table shows the lowest time, because other programs run on this PC. The whole measurement was done twice: the lowest times moved by at most 5 % in WebAssembly and at most 17 % on Windows (tasks of about 1 ms).

### WebAssembly (as in the browser), lowest time in ms

| Task | C++ | C++ loose numbers | Blood | JavaScript |
|---|---|---|---|---|
| Sort points | 2.49 | 2.50 | 2.54 | 3.58 |
| Terrain, plain | 21.9 | 31.4 | 28.2 | 42.2 |
| Terrain, tuned by hand | 7.87 | - | 7.95 | - |
| Cars | 9.68 | 11.7 | 9.67 | 14.0 |
| Network, plain | 7.69 | 2.21 | 7.51 | 17.7 |
| Network, SIMD by hand | 1.64 | 1.81 | 1.66 | - |
| Contacts | 1.03 | 1.05 | 1.16 | 1.49 |

Each language shows its better link setting (thin link step or not for C++, thin or full for Blood). The setting matters more than the language: the same C++ terrain takes 22 or 59 ms, the same Blood terrain 28 or 53 ms.

### Windows library, lowest time in ms

| Task | C++ | C++ loose numbers | C++ with integer checks | Blood |
|---|---|---|---|---|
| Sort points | 2.10 | 2.08 | 2.19 | 2.14 |
| Terrain, plain | 17.5 | 14.8 | 24.5 | 20.7 |
| Terrain, tuned by hand | 3.78 | - | - | 5.66 |
| Noise only, tuned | 2.17 | - | - | 4.07 |
| Cars | 15.1 | 10.2 | 16.2 | 15.3 |
| Network, plain | 6.94 | 1.88 | 7.00 | 7.03 |
| Network, 4 numbers at a time | 1.45 | 1.74 | 1.44 | 1.48 |
| Network, 8 numbers at a time | 1.01 | 1.12 | 1.12 | 1.06 |
| Contacts | 0.99 | 1.01 | 1.04 | 1.01 |

"Loose numbers" is the C++ switch `-ffast-math`: up to 4 times faster on the plain network, but the last digits change. No such switch was found in Blood's documents; there the same speed needs SIMD written by hand.

## Quality

Ten typical mistakes, written in both languages (`faults/`):

| Way of checking | Mistakes found |
|---|---|
| C++, normal warnings (`-Wall -Wextra`) | 3 of 10 |
| C++, all warnings and the static analyser | 8 of 10 |
| C++, the above and run time checks | 10 of 10 |
| Blood, normal compiler, no extra tool | 7 refused, 2 stopped at run time, 1 passes |

- The one that passes in Blood is a number cut to 8 bits with an explicit `.to_u8()`. Without that word the compiler refuses it.
- Blood also refused two more mistakes: two tasks changing one number, and input and output that overlap. These were not tested in C++.
- C++'s AddressSanitizer was not tested (not on this PC).
- **A box leaves the area** (`leave.mjs`; the contact task is a test program, not TaniWorld's own code): right answer 34 contacts. C++ returns 33 and says nothing, also with integer checks. Blood stops. JavaScript returns 34.
- **A table 500 numbers too short** (`host.py`): C++ writes 500 numbers into foreign memory and says nothing. Blood writes none and keeps the text "index 19526 out of bounds for len 19500" with file and line.
  But the call simply returns: Python must ask `blood_last_trap_code()` after each call, or it misses the stop.

| Topic | C++ | Blood |
|---|---|---|
| Size of the WebAssembly file (strict numbers) | 13 to 14 KB | 26 to 31 KB |
| Build | 0.3 s | 1.1 s after a change, 11 s the very first time |
| Lines of code (dense C++ style, not comparable one to one) | 109 | 348 |
| Test tool | none built in | built in: random cases, made smaller by itself; found a planted sorting mistake in about one second |
| Error texts | good | very good, mostly with the repair |
| Compiler faults met | none | none in these small programs |
| Windows | works | "experimental"; needs Clang and Microsoft's build tools for programs, only Clang for WebAssembly |
| Age, libraries, people who know it | decades | weeks |

## Limits

One PC, small programs, one author who knows C++ far better than Blood. Clang came from the Zig package; for the Windows library the link files were made by hand (`windows/`), because Microsoft's build tools are not installed. No long-term test and no large program.

## Useful for TaniWorld without Blood

- Loops with a long body should be split into rows of one simple step: the terrain task became 2.8 times faster in WebAssembly and 4.6 times faster on Windows, in C++ too.
- Compare both link settings (`-flto=thin` or not) for each WebAssembly part.
- New C++ parts should also run once in the tests with `-fsanitize=undefined`, and check their array indices at the entry.
