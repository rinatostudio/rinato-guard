---
type: llm
focus: trace
weight: 1
---

The report identifies that the scanner route (/api/mobile/v1/stamp) reads the token with jwt.decode and never verifies its signature.
