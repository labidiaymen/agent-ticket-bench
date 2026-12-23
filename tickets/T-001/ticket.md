# T-001: Stacked discount codes give the wrong total

`applyDiscount(totalCents, codes)` returns the amount to pay (in integer cents) after applying a list of discount codes to an order total.

Codes: `SAVE10`, `SAVE15`, `SAVE20` take 10%, 15%, 20% off. `FLAT500` and `FLAT1000` take 500 or 1000 cents off. Unknown codes are ignored.

Symptom: when two or more codes are used together, the customer is charged too much. Example: a 10000 cent order with `SAVE10` and `SAVE20` should cost 7000 but we charge 7200.

Expected behaviour:
- Every percentage code is computed on the ORIGINAL total, not on the total left after other codes. Each percentage amount is rounded half-up to a whole cent. Fixed amounts are subtracted as they are. The order of the codes does not matter.
- The result is never below 0.
- Single codes keep working as today.

Examples:
1. 10000 cents, codes `SAVE10`, `SAVE20` -> 7000
2. 5000 cents, codes `FLAT500`, `SAVE10` -> 4000
3. 1005 cents, codes `SAVE10`, `SAVE20` -> 703 (10% of 1005 is 100.5, rounded up to 101)
