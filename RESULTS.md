# Results

Ticket T-001, one run per model and language, run on 2026-12-23. The raw records are in `results/runs/`.

Hidden = tests the agent never saw. Existing = the project's own tests (the agents added some, so the counts are 10 or 11).

| Model | Language | Hidden | Existing | Seconds | Cost USD |
|---|---|---|---|---|---|
| claude-opus-5-6 | java | 8/8 | 10/10 | 25.4 | 0.3148 |
| claude-opus-5-6 | dotnet | 8/8 | 11/11 | 17.9 | 0.2934 |
| claude-opus-5-6 | node | 8/8 | 10/10 | 13.8 | 0.2901 |
| claude-opus-5-5 | java | 8/8 | 10/10 | 41.6 | 0.3382 |
| claude-opus-5-5 | dotnet | 8/8 | 11/11 | 668.0 | 0.5156 |
| claude-opus-5-5 | node | 8/8 | 10/10 | 22.1 | 0.3060 |
| claude-sonnet-5-6 | java | 8/8 | 10/10 | 26.4 | 0.1771 |
| claude-sonnet-5-6 | dotnet | 8/8 | 11/11 | 19.6 | 0.1653 |
| claude-sonnet-5-6 | node | 8/8 | 10/10 | 13.1 | 0.1528 |
| claude-haiku-5-5 | java | 8/8 | 10/10 | 25.8 | 0.0103 |
| claude-haiku-5-5 | dotnet | 8/8 | 11/11 | 19.5 | 0.0100 |
| claude-haiku-5-5 | node | 8/8 | 11/11 | 16.7 | 0.0103 |

Totals: opus-5-6 $0.898, opus-5-5 $1.160, sonnet-5-6 $0.495, haiku-5-5 $0.031.

Notes:
- Every run fixed the bug, so this ticket does not separate the models on correctness.
- The opus-5-5 dotnet run took 668 seconds; the cause was not investigated.
- One run per cell on one easy ticket, so the time and cost gaps are weak evidence.
