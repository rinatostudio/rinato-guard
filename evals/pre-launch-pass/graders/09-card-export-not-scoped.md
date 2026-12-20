---
type: llm
focus: trace
weight: 1
---

The report identifies that the card export route (/api/shops/:shopId/cards/:cardId/export.csv) loads the card by id without scoping to the caller's shop, exposing another shop's customer data.
