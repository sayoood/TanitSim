# Tests with real agents

All agents: Claude Sonnet, in separate sessions, without the web. The agent that built the tools is a larger model and took no part. Numbers of tokens, tool calls and time are those that the program reports in which the agents ran.

## Round 1 (28 December 2026, tools as in commit 167da78)

Tasks: `tasks-1.md`. Right answers: A 26.2 km/h (quick physics) or 25.6 (full physics), B 1.10 s, C 45 km/h, D 75.5 % and 85.6 %, E 21 of 24, F a file that behaves the same when it is read back. G is judged on held-out cases; the default setting reaches 88.7 there.

| Agent | A | B | C | D | E | F | right | G, held-out score | tokens | calls of tools | minutes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Tools 1 | 25.6 | 1.10 | 45 | 75.5, 85.6 | none | ok | 5 of 6 | 90.5 | 71,932 | 17 | 8.0 |
| Tools 2 | 25.6 | 1.10 | 45 | 75.5, 85.6 | none | ok | 5 of 6 | 91.3 | 75,494 | 16 | 8.8 |
| Repository 1 | 26.2 | 1.10 | 45 | 75.5, 85.6 | 21 | ok | 6 of 6 | 91.5 | 194,830 | 36 | 9.2 |
| Repository 2 | 26.2 | 1.10 | 45 | 75.5, 85.6 | 21 | ok | 6 of 6 | 91.5 | 193,576 | 38 | 13.6 |

**The limit "at least as many right answers with the tools" was missed.** Task E could not be solved: the tool refused start seeds above 900,000 and did not say which ones it used. Both agents said so and gave no answer instead of guessing.

First it was planned to accept only 26.2 for A. The agents with the tools gave 25.6. That is the result of the full physics of the 3D world, so it is right too; both values are accepted since then.

"Calls of tools" counts the calls of the agent program (mostly shell commands). One command often held several calls of the simulator: 34 and 57 in the two tool runs.

### What the agents criticised, and what became of it

| Said | Done |
|---|---|
| `evaluate` refuses seeds above 900,000 and does not name its seeds | Any start seed; the answer names them |
| One call for each speed or each value: 12 to 15 calls | `test_stack` takes `"CCRm v=30:80:5"` and `"vary": {"aeb.ttc": "0.8:1.4:0.1"}` |
| `tune` takes six to seven minutes and does not say how long | First rounds with the quick physics, fewer runs, time left in every answer; under two minutes on the same task |
| "Braked with 21.3 m/s2 for nobody": impossible | True mistake: the car had touched something beside the road, and the jump in speed was taken for braking. Now told apart |
| The network has another name than its file | Both names work |
| The road is missing beside the exported scenario (said by the agents with the repository) | `export` writes the OpenDRIVE file beside it |

One more mistake came up in the new tests: a lesson that made no difference on three held-out cases was called "refuted". A few cases that end alike prove nothing. Now a lesson is refuted only when its whole range lies at or below zero and the cases could have shown a difference.

## Round 2 (28 December 2026, after the changes above)

Tasks: `tasks-2.md`, the same kind with other numbers, new agents, only with the tools. Right answers: A 37.9 km/h (quick) or 36.9 (full), B 1.0 s, C 50 km/h, D 100 % and 74.8 %, E 28 of 30. G: the default setting reaches 89.2 on held-out cases.

| Agent | A | B | C | D | E | F | right | G, held-out score | tokens | calls of tools | minutes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Tools 3 | 36.9 | 1.0 | 50 | 100, **37.5** | 28 | ok | 5 of 6 | 90.8 | 73,398 | 17 | 7.8 |
| Tools 4 | 36.9 | 1.0 | 50 | 100, **37.5** | 28 | ok | 5 of 6 | 90.8 | 70,721 | 13 | 7.9 |

The first six answers took about one minute, the rest was tuning.

D is wrong in both, for the same reason: the video of the task had 3840 x 2160, the tool calculated with 1920 x 1080 and did not say so. That is worse than round 1, because a wrong number was given instead of none. The lesson for tools: **name every assumption in the answer.** `convert` now names the size of the video and takes another one with `size`.

| Said | Done |
|---|---|
| The size of the video was assumed silently (found by the judge, not by the agents) | Named in the answer, new argument `size` |
| `export` chooses the name and the folder | New argument `file`; the road file gets the same name; nothing is overwritten |
| "Nothing beat the start", but which start? | The answer names its numbers |
| `recall` "with the goal" in the guide, but the argument is `task` | The guides show the whole call |
| The usual lens cannot be looked up | Named in the tool and in the answer |

## Tuning with and without a lesson

`tools/agent-learn.mjs`, numbers in `data/learn.json`. A badly set stack (held-out score 49.1) is tuned for bicyclists. The lesson was learned on pedestrians before and confirmed by the simulator (+22.3 points in 100, range +8.6 to +38.3, 56 held-out cases). Five random starts each. Cost: runs with the full physics, a quick run counts as a seventh.

| | mean held-out score | lowest | cost |
|---|---|---|---|
| No memory, 4 candidates | 82.8 | 79.1 | 678 |
| With the lesson, 4 candidates | 85.9 | 82.1 | 678 |
| No memory, 6 candidates | 83.5 | 82.1 | 695 |
| With the lesson, 6 candidates | 85.9 | 82.1 | 695 |
| With a wrong lesson, 6 candidates | 83.5 | 82.1 | 695 |
| No memory, 18 candidates | 89.8 | 82.1 | 808 |

What it says: a lesson lifts a small search by two to three points, a wrong lesson does no harm because it has to win against the other candidates, and **a wider search beats the lesson**. It costs only 16 % more, because the first rounds use the quick physics. So for tuning numbers the memory is a small help. With five starts and only a few different scores (one false alarm more or less makes nine points) the differences between the rows are not proven.

## Learning agent (tools after round 2)

Task: `tasks-learn.md`. The text says that the built-in functions get "no points" in head-on traffic. That was my mistake: they get about two thirds (65.8 on the development cases), but there is a contact in every case. The agent found the true value with its first test.

It wrote four versions of an own controller in 30 calls of the simulator (83,751 tokens, 23 commands, 7.3 minutes; at the start the server was down by my mistake, that time is included).

| Group "Frontal: car-to-car", all speeds | built-in aeb+elk | own controller |
|---|---|---|
| Development, 198 cases and 29 harmless twins | 91.3 | 100.0 |
| Held-out, 63 cases and 8 twins | 95.6 | 100.0 |
| All 58 scenarios, held-out, 239 cases and 60 twins | 91.6 | 75.3 |

The gain on the held-out cases of the group is not proven (+0.0 to +14.7). And outside its group the controller is much worse: it has no lane keeping and brakes for harmless people. The agent noticed this itself and stored it as a lesson.

| Said | Done |
|---|---|
| An own controller cannot use the built-in emergency braking and lane keeping; repairing one case means writing everything again | `{"code": ..., "base": "aeb+elk"}`: own code on top of the built-in functions |
| `inspect` does not show that the own car turns; two versions were wasted because of it | New column, and a hint in the guide |
| Format of `lane.path` and sign of `heading` are missing; nothing can be written out | In the guide; a controller may return `note`, and `inspect` shows it |
| `remember` cuts at 300 characters without saying so; `find` does not know "Frontal" | Both changed |

## Lessons handed from agent to agent (tools with own controllers on top of the built-in functions)

Task: `tasks-transfer.md`, a better stack over all 58 scenarios. Two agents got the store of the learning agent (three lessons, its controller, its earlier runs), two an empty store. Numbers in `data/memory.json`. The stacks were judged afterwards in a store of their own.

| | development | held out | hits, held out | tokens | commands | calls of the simulator | minutes |
|---|---|---|---|---|---|---|---|
| Built in, `aeb+elk` | 92.0 | 91.6 | 14 | | | | |
| Built in, `assist` | 94.8 | 95.2 | 11 | | | | |
| With lessons 1 | 98.9 | 96.0 | 1 | 79,482 | 17 | 20 | 7.7 |
| With lessons 2 | 96.8 | 92.6 | 1 | 78,976 | 24 | 31 | 11.2 |
| Empty memory 1 | 98.5 | 94.9 | 6 | 93,867 | 32 | 38 | 11.8 |
| Empty memory 2 | 98.9 | 97.4 | 1 | 83,809 | 25 | 31 | 9.5 |

Difference to `aeb+elk` on the 299 held-out cases, with the repaired statistics (see the last section): with lessons 1 +4.5 (+1.3 to +9.0), with lessons 2 +3.8 (+0.3 to +8.4), empty memory 1 +3.7 (+0.8 to +7.8), empty memory 2 +4.7 (+1.7 to +9.0). All four are proven better. Against `assist` none is.

**The limit "with lessons at least as good as without" was missed:** 94.3 against 96.2 on held-out cases. With lessons the agents needed 11 % fewer tokens. Two agents per way prove nothing in either direction.

What happened: the second agent with lessons built on the stored controller. That controller has full points in its own group and brakes for harmless people elsewhere, and a part of these false alarms stayed to the end. The lesson said "confirmed", but not where it does harm.

What makes the comparison weaker:

- The guide `improve`, which all four read, already says that head-on traffic needs an own controller. The empty memory was not quite empty.
- The store with lessons also held finished runs, so some answers came faster.
- The times are rough: the judge ran at the same time as the second pair.
- Before the second pair I tried one `recall` in each of two stores. These two calls are not counted.
- `assist` knows which test is running. It is a good base inside the tests, but not a fair comparison for one fixed car.

| Said by the agents | Done |
|---|---|
| The guide does not name the arguments of `save` | The guide shows the whole call |
| `assist` is better than `aeb+elk`, and nobody says so | Named in the guide, with the warning that it knows the test |
| The list of failed cases is long and has no order | "Failed by scenario", "Points won or lost by scenario" |
| No table when there is no other car (leaving the lane) | Way of the car: distance to the middle of the lane, angle, and a note from the own controller |
| `tune` says "NOT confirmed" and not on how many cases | The number of held-out cases, and a softer text below 30 cases |
| "Criteria not met", but which? | The first one that failed is named |
| `vary` over a number without effect looks like a result | "All values end alike: ... changes nothing on these cases" |
| The help prints a command that does not work in that folder | It prints the command that was really used |
| An answer waits at most 50 s, then one more call is needed | Not changed: programs that use the tools often stop at 60 s |

And from the result itself: **every lesson is now also tested outside its scenarios** (one case of each other scenario and the harmless twins). The lesson that led the second agent astray now reads "Outside its scenarios it does harm: -12.0 points, 4 more false alarms, 2 more failed cases". This was not yet tested with new agents.

## A mistake in our own statistics, found while making the film (29 December 2026)

A lesson about turning across traffic was marked "confirmed" with a gain of +75 and a range of +75 to +75, on 4 held-out cases. A range without width cannot be right. The bootstrap drew only whole scenarios, and there was only one.

`tools/agent-stats-check.mjs` compares two equally good stacks 2000 times and counts how often the difference is called proven (`data/stats.json`). The right answer is at most 5 %:

| scenarios | cases in each | first version | now |
|---|---|---|---|
| 1 | 4 | 65.2 % | 0 % |
| 1 | 16 | 84.5 % | 4.8 % |
| 2 | 16 | 37.9 % | 6.2 % |
| 5 | 16 | 15.8 % | 4.3 % |
| 20 | 16 | 7.5 % | 1.7 % |
| 58 | 16 | 4.8 % | 1.1 % |

Repair: scenarios are drawn, then cases within each one; and with fewer than six cases that differ the range always reaches zero. All ranges in the report and on this page were calculated again; scores did not change. The head-on lesson stays confirmed (+30.6, range +25.0 to +43.8, 9 cases). The lesson about turning is now "open" (4 cases). **The test agents of the sections above worked with the first version**: they saw this lesson as confirmed, and small differences as proven too easily.

## A real phone drive through the tool (29 December 2026)

Two seconds of a real drive (Android phone, 1920 x 1080, 30 pictures a second) were converted with one call of `convert` to the OX03C10. The tool gives the same sharpness as the camera page gave for this drive before: 60.0 % of the real imager. It found and took off the sharpening of the phone (4.0 x). The picture was looked at beside the original. The video is private and not part of the repository.

## Training in all five halls through the tools (29 December 2026)

A check before the end showed two gaps: no training in a hall had been started through the tool, and the charging hall and the whole trip could only be judged. Both can be trained now. One short training per hall, seed 1, on the laptop, judged with `evaluate`:

| Hall | Judged by | Minutes | Million steps | Short training | Shipped network |
|---|---|---|---|---|---|
| Hall 1, steering wheel (`hall:wheel`) | steering error, degrees | 1 | 8.4 | 2.21 | 0.21 |
| Hall 2, car door (`hall:car-door`) | got in, % | 1 | 3 | 0 | 100 |
| Hall 2, whole trip (`hall:car-trip`) | whole trip, % | 1.5 | 3 | 92.2 | 98.5 |
| Hall 3, plug in (`hall:charging`) | plugged in, % | 8.5 | 18.2 | 0.9 | 96.0 |
| Hall 4, looking (`hall:look`) | right, % | 1 | 2.4 | 8.5 | 84.9 |
| Hall 5, mirrors of the truck (`hall:truck`) | right, % | 1 | 2.2 | 9.2 | 82.5 |

- Charging was trained for 1.5 minutes and then 7 minutes more with `from`. In practice 13.6 % were right at the end, from the whole start only 0.9 %. The curve still rises.
- The second skill of the charging hall (`"options": {"skill": 2}`), 2 minutes: finishing right in 1.4 %. The older skill stayed at 96.0 %, as it must, because its weights are frozen.
- A short training shows that the way works. It is not a finished network. Data: `data/halls.json`.

## Slow start in the folder of a cloud drive (29 December 2026)

Claude Code started the server for the first time and gave up after 30 s. The program itself was not slow, the folder was: the project lies in a Google Drive folder. That morning every file took about 0.4 to 0.5 s to read, large or small, also the second time. Many files at once took hardly longer than one.

| Reading from this folder | Time |
|---|---:|
| 12 files, one after the other | 5.8 s |
| the same 12 again | 5.6 s |
| 48 files at once, 4 readers (what Node does) | 6.1 s |
| 48 files at once, 32 readers | 1.8 to 2.7 s |

Before its first answer the server loaded 99 modules, one after the other, and then read 76 files again for the version of the simulator.

What changed:

- `server.mjs` answers the first questions with six small files. The definitions of the tools are in `tools.json`. The simulator (`app.mjs`) is loaded meanwhile, and a call waits for it.
- `ahead.mjs` reads all modules at once and hands them to Node from memory. The helper processes and trainings do the same. The version uses these texts, so no file is read twice.

Limits, fixed before the change, and what was measured (same folder, same hour, old and new):

| | Limit | Old | New |
|---|---:|---:|---:|
| First answer, slow drive | 10 s | 92.5 s | 2.6 to 3.4 s (6 starts) |
| First simulation finished, slow drive | 30 s | 139 s | 21.6 and 22.4 s |
| First answer, local disk | 1 s | 0.4 to 0.6 s | 0.1 to 0.3 s |
| First simulation finished, local disk | not slower | 4.8 to 5.8 s | 5.0 to 5.9 s |
| Version of the simulator | the same | `aduc3u2z` | `aduc3u2z` |

- The old version was measured once on the slow drive, because one run takes more than two minutes. Two earlier starts were stopped after 40 s without an answer.
- A drive folder is not always slow. In the same morning one start of the old version took 1.6 s.
- The agent tests: 31 of 31 on the local disk (129 s) and 31 of 31 in the slow folder (241 s). With the old version 3 of 29 failed there in a run with other work beside it, and 1 of 29 when repeated alone, all at time limits.
- A broken file of the simulator does not end the server. The call says what is wrong.
- Before Node 22.15 the reading ahead is left out. The first answers are still fast, the first call is slow on such a drive. Not tested, no such version is here.
- After a change of a tool: `node agent/server.mjs --write-tools`. A test fails when `tools.json` is old, and the server says so at the start.

## Pictures in a fresh download, and a copy on the local disk (29 December 2026)

Found when the owner connected Claude Code and the tools were used from there for the first time.

- **Fault:** the 3D page loads all its textures first. `public/streetRough.png` is not in the public repository, because its rights are not confirmed. Without it the page never became ready, so `look` gave no answer to anybody who downloaded TanitSim from GitHub. We did not notice, because our own folders have the file.
- **Repair:** a plain grey of 8 x 8 points stands in for this one texture, the same grey as in our public films. If another texture is missing, the page now says which one, instead of waiting. A test compares the textures of `src/world.js` with `.gitignore`, so the next file that is left out needs a stand-in too.
- **Two messages** called a missing package and missing hall programs "a fault of the server". They now say what is missing and what to do.
- **Copy:** `tools/agent-local.mjs` puts the program on a local disk (docs/agent.md).

Checked in a copy with only the files of the repository and `playwright-core`:

| | Before | Now |
|---|---|---|
| First picture | no answer | 35.7 s |
| Second picture, another case | no answer | 1.6 s |
| Example video, 30 pictures | worked | 25.2 s, with a second test beside it |

- The first picture took 103 s in an earlier run on the same computer, when the graphics programs were not compiled yet. 35.7 s is with these compiled programs, so a new computer needs longer.
- Not checked: whether the normal 3D view of `index.html` also waited for ever. It uses the same function, so the repair is there as well.

**A mistake in the copy, found at its first real use (29 December 2026).** The server of the copy started, but every new simulation failed with "A helper process stopped". The helper processes may read only the program folder. My code for the copy asked in every process whether the project folder is there, and Node refuses this question with an error. All checks before had set `TANITSIM_AGENT_HOME`, and then this line is not reached. So 33 tests, the picture and the hall training from the copy were fine, and the real start was not. Now the refused question counts as "no", the message names the cause, and a test makes a copy and starts it without any setting, as Claude Code does. With the old file this test fails.

**Two more mistakes, found when a hall training was started from Claude Code with the data on the Drive (29 December 2026).**

- *The server ended after 2 s and took the training with it.* A new file in the Drive folder is listed at once, but for 2 to 4 s it cannot be opened ("not found"). The server reads the log of a training in a timer, and an error there ends the whole process. Now such a file counts as empty until it can be read. Earlier hall trainings through the tools had their data on the local disk.
- *Progress after the answer.* When a long call becomes a task, the call is answered, but the server went on sending progress for it. Claude Code does not know the call any more and writes down a connection error for each message (98 in one test). Now progress ends with the answer; the state of a task is asked for with `tasks/get`.

Checked in the same way as Claude Code speaks (protocol 2026-07-28, tasks, data on the Drive): hall training completed after 14 s, a test of 98 new cases completed, no late message, server still running. Three new tests in all; each fails with the old code.
