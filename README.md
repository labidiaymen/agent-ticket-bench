# agent-ticket-bench

A small benchmark for coding agents. The agent gets one ticket (a bug report in plain text) and a small project in one language, edits the code, and the bench then runs:

- the project's EXISTING tests (regression check), and
- HIDDEN tests the agent never sees (they check the ticket is really fixed).

It records pass counts, wall time and cost for every run.

## Requirements

- Java 21 and Maven 3.9. The runner sets `JAVA_HOME` and puts the JDK and Maven `bin` folders first on `PATH`. It uses `JAVA_HOME` (only if it is a JDK 21 or newer) and `MAVEN_HOME` when they are set. On Windows it falls back to `E:\tools\jdk-21.0.13.1+2` and `E:\tools\apache-maven-3.9.9`. On Linux and macOS it falls back to the `java` and `mvn` on `PATH`.
- .NET SDK 8 (`dotnet` on `PATH`)
- Node 22 (tests use the built-in `node:test` runner, no npm install)
- The `claude` CLI on PATH (only for `run`)
- `git` on PATH (only for `run`)

The first run downloads dependencies (Maven: JUnit and plugins, NuGet: xunit packages). Nothing else needs a network.

## Tickets

T-001: stacked discount codes give the wrong total. One function in one file, a short bug report with worked examples, 8 hidden tests. It is a warm-up. Every model fixed it.

T-002: let customers cancel part of an order. A feature in an order and inventory service of 24 to 38 source files per language (catalog, inventory, orders, payments, pricing, events). It is harder than T-001 in four ways:

- There is a codebase to find one's way in. The ticket names the operation, not the files. The agent has to read how orders, stock reservations, pricing and refunds fit together.
- The change spans modules. A correct fix changes orders, inventory and the error codes, adds a request type and an event, and has to reprice and refund through the existing pricing and payment services. The reference solution changes six or seven files per language.
- There are conventions to follow. The code has its own money type and rounding, domain errors with codes, events on a bus, and a naming style per language. The ticket's contract fixes the public names and the hidden tests call them.
- The hidden tests re-run the existing suite. Before the hidden run the test folder is reset to the original one, then 25 acceptance tests are added. The hidden count is those 25 plus the 53 existing tests, so 78. Breaking old behaviour fails the hidden run, and so does editing or deleting the old tests.

Every model solved T-001 and T-002 in full. Both tickets spell out every rule, and the hidden tests check exactly those rules.

T-003: a bug report from customer support. It uses the same service as T-002, before the T-002 feature. Finding the problem is part of the work. It is harder than T-002 in three ways:

- The ticket gives only the symptom. It tells what support and finance saw, with reproductions and the figures they expected. It does not name a module, a function or a cause.
- The cause is in a different module from the symptom. The agent has to trace the figures back through the code to where they go wrong.
- There is a tempting wrong fix. A patch where the symptom shows makes the ticket's reproductions pass. The same faulty code is also reached through other paths, and the hidden tests go through those too. Only a fix at the cause passes them all.

The existing tests pass with the bug present. The hidden run is the 53 existing tests plus 12 acceptance tests, so 65.

## Commands

```
node run.mjs selftest
node run.mjs run --ticket T-001 --lang <java|dotnet|node> --model <model> [--agent-cmd "<command>"] [--results-dir <dir>]
node run.mjs summary --model <model> [--results-dir <dir>]
node run.mjs summary --all [--results-dir <dir>]
```

- `selftest`: per ticket and language, in a temp copy: the buggy code passes all existing tests and fails hidden tests. With `solution/` applied, existing and hidden tests all pass. Prints PASS/FAIL per check, exits non-zero on any failure. Run it before trusting any result.
- `run`: copies `tickets/<ticket>/<lang>/` to `results/work/<ticket>-<lang>-<model>-<timestamp>/` (tickets are never modified) and makes the copy a git repository with one baseline commit, so git in the work copy shows no other history. It then runs `claude -p ... --model <model> --output-format json --dangerously-skip-permissions --max-turns <n>` there, then runs the existing tests, copies in the hidden tests and runs them. Always writes a record, even when a step fails (the failure goes in `error`). The prompt is the ticket text plus instructions, sent on stdin. `n` is `maxTurns` from the ticket's `ticket.json`. The `CLAUDECODE` and `CLAUDE_CODE_*` env vars are removed so nested claude starts.
- `--agent-cmd "<command>"`: run this command instead of `claude`, for testing the pipeline without a model. It runs through the shell in the work copy and gets the same prompt on stdin. The env vars `ATB_TICKET_DIR`, `ATB_LANG` and `ATB_WORK` point at the ticket folder, the language and the work copy. If it prints a JSON object like `claude --output-format json` does (`total_cost_usd`, `is_error`), that is used. The record gets an `agent_cmd` field. Use it with `--results-dir` so stand-in runs do not land in `results/`.
- `--results-dir <dir>`: write work copies, logs and records under this folder instead of `results/`.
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
tickets/T-00N/
  ticket.md            ticket text (same for every language)
  ticket.json          what the runner needs to know about the ticket (see below)
  java/ dotnet/ node/  the project the agent sees (bug present, existing tests pass)
  hidden/<lang>/       hidden tests, overlaid on the work copy after the agent finished
  solution/<lang>/     reference fix (overlay of changed source files), used only by selftest
run.mjs
```

Hidden and solution folders mirror the project layout so they can be copied over it.

## ticket.json

```json
{
  "id": "T-001",
  "title": "Stacked discount codes give the wrong total",
  "task": "Fix the bug described in this ticket in the project in the current folder.",
  "maxTurns": 40,
  "timeoutMinutes": 45,
  "langs": {
    "java":   { "testCommand": "mvn test", "hidden": { "mavenTest": "HiddenDiscountsTest" } },
    "dotnet": { "testCommand": "dotnet test Shop.Tests", "testProject": "Shop.Tests/Shop.Tests.csproj",
                "hidden": { "filter": "FullyQualifiedName~HiddenDiscountsTests" } },
    "node":   { "testCommand": "node --test", "testDir": "test", "testFiles": "\\.(test\\.)?[mc]?js$", "recursive": false,
                "hidden": { "files": ["hidden.test.js"] } }
  }
}
```

- `task`: the sentence after the ticket text in the prompt. Default: fix the bug described in this ticket.
- `maxTurns`, `timeoutMinutes`: limits for the agent. Defaults 40 and 45.
- `testCommand`: the test command the prompt tells the agent to run.
- Java: `hidden.mavenTest` is the `-Dtest=` pattern for the hidden run.
- .NET: `testProject` is the test project to run, with `/` as separator. `hidden.filter` is the `--filter` for the hidden run.
- Node: `testDir` is where test files are. `testFiles` is a regex for test file names. `recursive` says whether to look in subfolders. `hidden.files` are the hidden test files, relative to `testDir`. They are left out of the existing run.
- `hidden.withExisting` with `hidden.testRoot` (any language): reset the test folder `testRoot` to the ticket's original before adding the hidden tests, and run the whole suite as the hidden run. The selectors above are then not used for the hidden run.

This is T-001's file. It runs only its hidden tests, as it always did. T-002 sets `withExisting` for every language.

## Add a ticket

1. Create `tickets/T-00N/ticket.md` and the three project folders with the bug present and a few existing tests that pass on the buggy code and do not reveal the bug.
2. Add `hidden/<lang>/` tests that fail on the buggy code and pass on a correct fix.
3. Add `solution/<lang>/` with the fixed source files.
4. Add `ticket.json` with the test command and the hidden test selection for each language.
5. Make `node run.mjs selftest` pass for the ticket (it checks every folder under `tickets/` that has a `ticket.md`).
