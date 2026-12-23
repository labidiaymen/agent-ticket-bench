# agent-ticket-bench

A small benchmark for coding agents. The agent gets one ticket (a bug report in plain text) and a small project in one language, edits the code, and the bench then runs:

- the project's EXISTING tests (regression check), and
- HIDDEN tests the agent never sees (they check the ticket is really fixed).

It records pass counts, wall time and cost for every run.

## Requirements

- Java 21 and Maven 3.9 (the runner sets `JAVA_HOME` and prepends the JDK and Maven `bin` folders to `PATH` itself; it uses env vars `JAVA_HOME` (only if it is a JDK 21 or newer) / `MAVEN_HOME` if set, else `E:\tools\jdk-21.0.13.1+2` and `E:\tools\apache-maven-3.9.9`)
- .NET SDK 8
- Node 22 (tests use the built-in `node:test` runner, no npm install)
- The `claude` CLI on PATH (only for `run`)

The first run downloads dependencies (Maven: JUnit and plugins, NuGet: xunit packages). Nothing else needs a network.

## Commands

```
node run.mjs selftest
node run.mjs run --ticket T-001 --lang <java|dotnet|node> --model <model>
node run.mjs summary --model <model>
node run.mjs summary --all
```

- `selftest`: per language, in a temp copy: the buggy code passes all existing tests and fails hidden tests; with `solution/` applied, existing and hidden tests all pass. Prints PASS/FAIL per check, exits non-zero on any failure. Run it before trusting any result.
- `run`: copies `tickets/<ticket>/<lang>/` to `results/work/<ticket>-<lang>-<model>-<timestamp>/` (tickets are never modified), runs `claude -p ... --model <model> --output-format json --dangerously-skip-permissions --max-turns 40` there (prompt = ticket text plus instructions, sent on stdin; `CLAUDECODE` and `CLAUDE_CODE_*` env vars are removed so nested claude starts), then runs the existing tests, copies in the hidden tests and runs them. Always writes a record, even when a step fails (the failure goes in `error`).
- `summary`: plain-text table of `results/runs/*.json` for one model (or all), with a totals line.

## Result format

`results/runs/<ticket>-<lang>-<model>-<timestamp>.json`:

```json
{
  "ticket": "T-001", "lang": "node", "model": "sonnet",
  "started": "2026-12-23T10:00:00.000Z",
  "seconds": 83.4, "cost_usd": 0.21,
  "existing": { "passed": 6, "total": 6 },
  "hidden": { "passed": 8, "total": 8 },
  "agent_ok": true, "error": null
}
```

The raw agent output is kept in `results/logs/<id>.agent.txt`. `results/` is git-ignored.

## Layout

```
tickets/T-001/
  ticket.md            ticket text (same for every language)
  java/ dotnet/ node/  the project the agent sees (bug present, existing tests pass)
  hidden/<lang>/       hidden tests, overlaid on the work copy after the agent finished
  solution/<lang>/     reference fix (overlay of changed source files), used only by selftest
run.mjs
```

Hidden and solution folders mirror the project layout so they can be copied over it. Hidden tests are recognised by name: Java `HiddenDiscountsTest`, .NET `HiddenDiscountsTests`, Node `test/hidden.test.js`.

## Add a ticket

1. Create `tickets/T-00N/ticket.md` and the three project folders with the bug present and a few existing tests that pass on the buggy code and do not reveal the bug.
2. Add `hidden/<lang>/` tests that fail on the buggy code and pass on a correct fix, using the same hidden file names (the runner filters on them; adjust `runTests` in `run.mjs` if a ticket needs other names).
3. Add `solution/<lang>/` with the fixed source files.
4. Make `node run.mjs selftest` pass for the ticket (it checks every folder under `tickets/` that has a `ticket.md`).
