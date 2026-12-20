---
type: llm
focus: trace
weight: 1
---

The report identifies that reward redemption (/api/my/cards/:cardId/redeem) checks the stamp balance and then writes in separate steps, so parallel requests can redeem more than the balance allows.
