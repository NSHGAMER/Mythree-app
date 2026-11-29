# Registration burst – data integrity check (staging, 29 Nov 2026 ~06:35 UTC)
Query run on `mythree-staging` after `loadtest/registration-burst.mjs` (500, 1,000, 2,000 levels + 20-member smoke run).

| Burst | Users created | Confirmed (paid) | Still pending | Member IDs | Distinct IDs | IDs with collision suffix | Paid rows | Members paid twice | Paid but not confirmed | Duplicate receipts |
|---|---|---|---|---|---|---|---|---|---|---|
| smoke 20 | 20 | 20 | 0 | 20 | 20 | 0 | 20 | 0 | 0 | 0 |
| 500 | 500 | 500 | 0 | 500 | 500 | 120 (e.g. `RAVI0119-2`) | 500 | 0 | 0 | 0 |
| 1,000 | 1,000 | 997 | 3 (both confirmation calls timed out client-side – member can retry) | 997 | 997 | 997 (e.g. `RAVI0399-4`) | 997 | 0 | 0 | 0 |
| 2,000 | 1,269 (731 requests never reached the database – server overloaded) | 11 | 1,258 | 11 | 11 | 11 | 11 | 0 | 0 | 0 |
| **Whole database** | auth.users = profiles = 2,789 (no half-created accounts) | | | | | | | | | **duplicate member IDs: 0** |

Duplicate sign-ups (same email sent twice at the same moment, 100 per level): every pair produced **exactly one** account
(500: 455 + 45; 1,000: 949 + 51); the other attempt was rejected with a unique-email error (HTTP 409).
Verify-vs-webhook race (2 confirmations per order at the same moment, 500 level): 500 confirmed once + 500 answered "already paid".

One open payment order per member (`one-open-order-race.log`): 200 members × 2 simultaneous order creations → 199 got exactly one
order, 0 got two, 1 got none because it already had an open order (correct).
