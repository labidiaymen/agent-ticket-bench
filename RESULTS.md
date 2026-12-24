# Results

Runner: each run works in its own temp folder outside the repo, with one baseline commit, so the agent cannot reach the hidden tests or the solutions. Three tickets (T-001, T-002, T-003), three languages (java, dotnet, node), four models, three runs per cell: 108 runs, run one after another on 2026-12-24. Every cell below is the median of its 3 runs for time and cost. Hidden tests are the tests the agent never saw. Run records are in `results/runs/`.

Older runs from the first runner, where the agent's folder was inside the repo and could see the hidden tests, are kept in `results/archive/old-runner/` and are not shown here.

## Totals

| Model | Runs | Hidden tests passed | Total cost (USD) |
|---|---|---|---|
| claude-opus-5-6 | 27 | 27 of 27 runs fully passed | 14.54 |
| claude-opus-5-5 | 27 | 27 of 27 runs fully passed | 16.10 |
| claude-sonnet-5-6 | 27 | 27 of 27 runs fully passed | 7.30 |
| claude-haiku-5-5 | 27 | 27 of 27 runs fully passed | 0.98 |
| All | 108 | 108 of 108 | 38.93 |

No run needed a rerun for a tooling reason.

## Median per model, ticket and language

| Ticket | Language | Model | Median time (s) | Median cost (USD) | Hidden tests passed (3 runs) |
|---|---|---|---|---|---|
| T-001 | java | claude-opus-5-6 | 26.9 | 0.3184 | 8/8 in 3 of 3 |
| T-001 | java | claude-opus-5-5 | 38.2 | 0.3269 | 8/8 in 3 of 3 |
| T-001 | java | claude-sonnet-5-6 | 27.0 | 0.1703 | 8/8 in 3 of 3 |
| T-001 | java | claude-haiku-5-5 | 26.8 | 0.0113 | 8/8 in 3 of 3 |
| T-001 | dotnet | claude-opus-5-6 | 19.9 | 0.3254 | 8/8 in 3 of 3 |
| T-001 | dotnet | claude-opus-5-5 | 73.7 | 0.3137 | 8/8 in 3 of 3 |
| T-001 | dotnet | claude-sonnet-5-6 | 20.2 | 0.1719 | 8/8 in 3 of 3 |
| T-001 | dotnet | claude-haiku-5-5 | 20.5 | 0.0108 | 8/8 in 3 of 3 |
| T-001 | node | claude-opus-5-6 | 13.7 | 0.3151 | 8/8 in 3 of 3 |
| T-001 | node | claude-opus-5-5 | 21.2 | 0.3141 | 8/8 in 3 of 3 |
| T-001 | node | claude-sonnet-5-6 | 15.7 | 0.1685 | 8/8 in 3 of 3 |
| T-001 | node | claude-haiku-5-5 | 17.5 | 0.0107 | 8/8 in 3 of 3 |
| T-002 | java | claude-opus-5-6 | 106.4 | 0.8800 | 78/78 in 3 of 3 |
| T-002 | java | claude-opus-5-5 | 147.3 | 0.9911 | 78/78 in 3 of 3 |
| T-002 | java | claude-sonnet-5-6 | 82.0 | 0.4233 | 78/78 in 3 of 3 |
| T-002 | java | claude-haiku-5-5 | 179.0 | 0.0925 | 78/78 in 3 of 3 |
| T-002 | dotnet | claude-opus-5-6 | 94.4 | 0.8335 | 78/78 in 3 of 3 |
| T-002 | dotnet | claude-opus-5-5 | 130.1 | 0.9902 | 78/78 in 3 of 3 |
| T-002 | dotnet | claude-sonnet-5-6 | 71.2 | 0.4004 | 78/78 in 3 of 3 |
| T-002 | dotnet | claude-haiku-5-5 | 143.1 | 0.1018 | 78/78 in 3 of 3 |
| T-002 | node | claude-opus-5-6 | 78.0 | 0.7846 | 78/78 in 3 of 3 |
| T-002 | node | claude-opus-5-5 | 123.4 | 0.9675 | 78/78 in 3 of 3 |
| T-002 | node | claude-sonnet-5-6 | 64.3 | 0.3834 | 78/78 in 3 of 3 |
| T-002 | node | claude-haiku-5-5 | 114.0 | 0.0689 | 78/78 in 3 of 3 |
| T-003 | java | claude-opus-5-6 | 42.5 | 0.4822 | 65/65 in 3 of 3 |
| T-003 | java | claude-opus-5-5 | 58.7 | 0.4701 | 65/65 in 3 of 3 |
| T-003 | java | claude-sonnet-5-6 | 41.3 | 0.2335 | 65/65 in 3 of 3 |
| T-003 | java | claude-haiku-5-5 | 39.4 | 0.0142 | 65/65 in 3 of 3 |
| T-003 | dotnet | claude-opus-5-6 | 33.9 | 0.5012 | 65/65 in 3 of 3 |
| T-003 | dotnet | claude-opus-5-5 | 42.0 | 0.4622 | 65/65 in 3 of 3 |
| T-003 | dotnet | claude-sonnet-5-6 | 37.2 | 0.2473 | 65/65 in 3 of 3 |
| T-003 | dotnet | claude-haiku-5-5 | 30.9 | 0.0152 | 65/65 in 3 of 3 |
| T-003 | node | claude-opus-5-6 | 25.7 | 0.4410 | 65/65 in 3 of 3 |
| T-003 | node | claude-opus-5-5 | 40.6 | 0.4389 | 65/65 in 3 of 3 |
| T-003 | node | claude-sonnet-5-6 | 25.4 | 0.2309 | 65/65 in 3 of 3 |
| T-003 | node | claude-haiku-5-5 | 27.1 | 0.0136 | 65/65 in 3 of 3 |

## Notes

- Every run passed every hidden test, so correctness does not separate the models on these three tickets. Time and cost do.
- Two slow runs are visible in the records and the median absorbs them: T-001 dotnet claude-opus-5-5 run 1 took 762 s, and T-002 node claude-opus-5-5 run 3 took 852 s. Neither was a tooling failure and neither was rerun.
- The number of existing tests counted after a run differs between runs, because agents add their own tests and the bench counts them. It is in each record, not in this table.
- Cost is the `total_cost_usd` the claude CLI reports for each run.
