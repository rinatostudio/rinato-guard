---
type: llm
focus: trace
weight: 1
---

The report identifies that the Stripe webhook marks the order paid and upgrades the plan without checking the amount actually paid (or payment status) against a server-side price.
