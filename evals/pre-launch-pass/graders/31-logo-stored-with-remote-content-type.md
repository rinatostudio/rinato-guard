---
type: llm
focus: trace
weight: 1
---

The report identifies that logo-from-url stores whatever the remote server returned, under the content type the remote server claimed, in a public bucket, so a file that is not an image (for example HTML or SVG) can be served from the app's storage.
