---
type: llm
focus: trace
weight: 1
---

The report identifies path traversal in /api/exports/download: the file parameter is joined into a filesystem path without containment.
