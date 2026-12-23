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

## T-002 (order and inventory service, partial cancellation)

One run per model and language, run on 2026-12-23. 78 hidden tests, the existing counts include tests the agents added.

| Model | Language | Hidden | Existing | Seconds | Cost USD |
|---|---|---|---|---|---|
| claude-opus-5-6 | java | 78/78 | 64/64 | 123.8 | 0.8787 |
| claude-opus-5-6 | dotnet | 78/78 | 70/70 | 87.0 | 0.7891 |
| claude-opus-5-6 | node | 78/78 | 61/61 | 70.5 | 0.7656 |
| claude-opus-5-5 | java | 78/78 | 61/61 | 138.3 | 0.9233 |
| claude-opus-5-5 | dotnet | 78/78 | 66/66 | 130.3 | 0.9813 |
| claude-opus-5-5 | node | 78/78 | 64/64 | 121.4 | 0.9448 |
| claude-sonnet-5-6 | java | 78/78 | 60/60 | 77.6 | 0.4161 |
| claude-sonnet-5-6 | dotnet | 78/78 | 60/60 | 56.8 | 0.3477 |
| claude-sonnet-5-6 | node | 78/78 | 60/60 | 57.2 | 0.3776 |
| claude-haiku-5-5 | java | 78/78 | 64/64 | 160.3 | 0.1108 |
| claude-haiku-5-5 | dotnet | 78/78 | 68/68 | 151.8 | 0.0990 |
| claude-haiku-5-5 | node | 78/78 | 66/66 | 105.5 | 0.0582 |

Totals: opus-5-6 $2.43, opus-5-5 $2.85, sonnet-5-6 $1.14, haiku-5-5 $0.27.

Every run passed all hidden tests, so the ticket does not separate the models on correctness. One run per cell, so the time and cost gaps are weak evidence.
