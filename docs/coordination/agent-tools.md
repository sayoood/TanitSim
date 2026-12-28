# TanitSim for AI agents

Order of the owner, 28 December 2026: TanitSim must be usable by people (page, 3D) **and** by AI agents (tools, MCP server): simulation runs, tests of driving stacks, trainings in the halls, conversion of real drives. With research on context, memory, tokens, fast convergence and learning, a film, a test with real agents and a report. This work comes before hall 6.

Branch: `agent-tools`, from `main` at `2bfedae`. Author: laptop agent.

## Plan

| Part | Files (all new, all mine) |
|---|---|
| MCP server, no new packages. Speaks the revision 2026-07-28 (no session) and the older ones with `initialize`. stdio and HTTP on 127.0.0.1 | `agent/` |
| Tools: find, test a stack, search failures, tune, drive, act in a world, train, evaluate, convert, look, inspect, compare, export, recall, remember | `agent/tools/` |
| Memory: every run stays as a recipe that can be repeated; a lesson counts only after the simulator has tested it on cases that were not used to find it | `agent/store.mjs`, `agent/lessons.mjs` |
| Page for people: what the agents do, live, with runs in 3D | `agent.html`, `src/agent-*.js`, `src/agent.css` |
| Tests, guide, report, film | `tests/agent*.test.mjs`, `docs/notes-agent/`, `docs/report-agent/`, `tools/agent-*` |

The core of the simulator is not changed. Data of the agents (runs, lessons, models) lies in `agent-data/` or in the folder of `TANITSIM_AGENT_HOME`, never in the repository.

## Limits fixed before the first measurement

| What | Limit |
|---|---|
| All tool definitions together | at most 5,000 tokens (counted as characters / 4) |
| One normal answer of a tool | at most 1,500 tokens, never more than 6,000 |
| Same call twice | same numbers, second one from the store |
| Real agents: right answers with the tools | at least as many as with the repository and a shell alone, with fewer tokens |
| Memory | with lessons better or equal than without; if not, it is written down |

## Requests to the main agent

None yet.

## Log

- 28 Dec 2026: branch made, plan written.
