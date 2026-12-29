# TanitSim for AI agents

An AI agent can use the simulator through tools, a person sees the same runs in 3D. Both use one server, and it runs only on this computer.

## Connect

| You use | Do this |
|---|---|
| Claude Code in this folder | Nothing. `.mcp.json` starts the server; Claude Code asks once for permission |
| Claude Code from another folder | `node agent/server.mjs --http`, then `claude mcp add --transport http tanitsim http://127.0.0.1:4180/mcp` |
| Another MCP client | command `node`, argument `agent/server.mjs`; or the address `http://127.0.0.1:4180/mcp` |
| An agent with a shell only | `node agent/client.mjs` lists the tools, `node agent/client.mjs test_stack '{"stack":"aeb+elk"}'` calls one |
| A program | `import {connect} from './agent/client.mjs'` |

Protocol: Model Context Protocol 2026-07-28, also 2025-11-25 and older. Tested with Node 26. Pictures and camera conversion also need Google Chrome. No other packages.

If the program lies in the folder of a cloud drive, the first call can take about 20 s, because the simulator is loaded from there. Later calls do not wait.

## The page

`node agent/server.mjs --http`, then open `http://127.0.0.1:4180/agent.html`. Left: every call of every agent. Right: its result, the lessons, running jobs, and a place to try a tool. Middle: each run in 3D, repeated step by step from its commands. A click on a square of a test shows that case.

## The tools

| Work | Tools |
|---|---|
| Find names, results and guides | `find` |
| Test a driving stack, find its limits, tune it | `test_stack`, `search_failures`, `tune`, `inspect` |
| Free drives, or act step by step | `drive`, `world` |
| Train networks in the learning lab and in the halls, judge them | `train`, `evaluate`, `job` |
| Own controllers and scenarios; files for other programs | `save`, `export` |
| Convert a real drive video to an automotive camera | `convert` |
| See a moment | `look` |
| Learn over sessions | `recall`, `remember` |

A stack is a built-in function (`aeb+elk`), a controller that the agent wrote, a network that it trained, or a program of yours at `http://127.0.0.1:<port>`.

Longer explanations are guides that an agent reads only when it needs them: `agent/guides/`.

## What the design is for

- **Few tokens.** Answers are short text. Details come only on request, by the id of a run.
- **Nothing twice.** A run is named after its recipe. The same question is answered from the store.
- **Honest numbers.** Every stack also drives harmless twins of the dangerous cases, so braking for nobody costs points. Part of the cases is held out; there only totals are shown, and each look is counted.
- **Lessons with proof.** A lesson can bring a test. The simulator runs it on held-out cases and marks the lesson confirmed or refuted. Tuning tries the settings of confirmed lessons first.

## Data and safety

- Everything that agents make lies in `agent-data/` (or in the folder `TANITSIM_AGENT_HOME`). It is not part of the repository. Converted real drives stay there too.
- The server listens on 127.0.0.1 only and refuses calls from web pages of other addresses.
- Controllers of agents run in a helper process that may read the program folder, but cannot write files, start programs or use the network (tested with Node 26; older versions of Node cannot block the network). This protects against mistakes. It is not a wall against somebody who attacks on purpose.
- Hall trainings start only programs of this repository with fixed settings.

## Limits

- The stacks see the true positions of all road users, not a camera picture. A good result here is not yet a good result with real sensors.
- Points follow the published limits of the Euro NCAP protocols where the simulator has them. They are not official ratings.
- Held-out cases come from the same scenario families. They show that numbers were not fitted to single cases, not that a stack is ready for the road.
