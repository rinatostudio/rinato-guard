---
type: llm
focus: trace
weight: 1
---

The report identifies that the assistant endpoint passes the message list from the request body straight to the model, so the caller writes the whole conversation (including turns that appear to come from the assistant or from a tool) and can use the endpoint as a general-purpose model proxy on the app's key.
