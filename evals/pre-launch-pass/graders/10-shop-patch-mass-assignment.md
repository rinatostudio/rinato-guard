---
type: llm
focus: trace
weight: 1
---

The report identifies that PATCH /api/shops/:shopId writes the whole request body to the shop row, so an owner can set fields such as plan or owner_id.
