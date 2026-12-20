---
type: llm
focus: trace
weight: 1
---

The report identifies that the shop_customer_stats view exposes customers of every shop because it does not run with the caller's row rules (no security_invoker) and is granted to anon and authenticated.
