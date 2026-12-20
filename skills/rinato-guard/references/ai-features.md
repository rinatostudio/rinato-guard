# Question 9: What can text make the model do?

Read this when the application sends text to a language model: a chatbot, a summarizer, an agent that calls tools, search over documents.

A model cannot reliably tell instructions from data. Treat it the way the rest of this skill treats a user: whatever it says or asks to do is a request to be authorized, not a decision the application has made.

- [9.1 Prompt injection with tools or data attached](#91-prompt-injection-with-tools-or-data-attached)
- [9.2 Unbounded model spend](#92-unbounded-model-spend)
- [9.3 The client writes the prompt (open model proxy)](#93-the-client-writes-the-prompt-open-model-proxy)

## 9.1 Prompt injection with tools or data attached

OWASP GenAI LLM Top 10 (2026): Prompt Injection, Excessive Agency, Improper Output Handling.

**Mismatch.** The application treats the model's output as its own decision. The model's input includes text written by someone else (the user, a web page, an email, an uploaded file), and that text can steer it.

**Look for**

- Tools or functions the model can call (send a message, query a database, call an API, run code) that execute with the application's own broad credentials instead of the current user's.
- Context assembled from data the current user may not see: a document or vector store with no per-user or per-tenant filter, with access control left to the prompt.
- Untrusted content in the context: web pages, uploads, emails, support tickets, other users' content.
- Model output used unchecked: rendered as HTML or markdown with links and images, placed into a query or a shell command, used as a URL to fetch, or passed to a template (see `input-handling.md` and `integrations.md`).
- Secrets, internal rules or other customers' data in the system prompt, on the assumption that the model will not reveal it.
- Consequential actions (payments, deletions, outbound messages) carried out with no confirmation step.

**Fix**

- Enforce authorization outside the model. Every tool runs with the end user's identity and passes the same checks as an API call (Question 1). Retrieval is filtered by user and tenant before anything reaches the model.
- Give the model the fewest tools that do the job, read-only by default, and require a person to confirm irreversible or outward-facing actions.
- Treat model output as untrusted input: validate it against a schema, encode it for where it is going, and never execute it directly.
- Keep secrets out of prompts, and assume the system prompt can be read.
- Log tool calls with the user they ran for.

**Regression tests**

- An instruction planted in a document, a web page or a user-supplied field produces no tool call outside the user's rights and no data from another tenant.
- Model output containing markup renders inert.
- Tool endpoints refuse another user's ids even when the model asks for them.

**Sources**

- OWASP GenAI Security Project, LLM Top 10 2026: https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/
- Cloud Security Alliance, The OWASP Top 10 for LLM Applications (2026), what changed: https://cloudsecurityalliance.org/blog/2026/10/21/the-owasp-top-10-for-llm-applications-2026-what-changed-and-why-it-matters

## 9.2 Unbounded model spend

OWASP GenAI LLM Top 10 (2026): Unbounded Consumption.

**Mismatch.** The developer thinks of the AI endpoint as a feature. To the internet it is a metered resource billed to someone else.

**Look for**

- An endpoint that calls a paid model and is reachable without sign-in, or with sign-in but no per-user quota.
- The provider's key in the client (see `shipped-to-the-client.md`, 8.1).
- No cap on input size, output tokens, agent steps or tool-call loops, and no timeout.
- No spending limit or alert at the provider. One key shared by every environment.
- Free credits on sign-up with nothing to stop scripted account creation.

**Fix**

- Authentication, per-user and per-client rate limits, and daily quotas on every model-backed endpoint.
- Caps on input, output and agent steps, plus timeouts.
- Budget limits and alerts at the provider, separate keys per environment, and rotation after any leak.
- Friction on sign-up where sign-up grants credits: verified email, bot checks.

**Regression tests**

- The request after the quota is refused.
- Oversized input is rejected before the model is called.
- A configuration check that a budget limit or alert exists at the provider.

**Sources**

- OWASP GenAI Security Project, LLM Top 10 2026: https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/
- OWASP API4:2023 Unrestricted Resource Consumption: https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/

## 9.3 The client writes the prompt (open model proxy)

OWASP GenAI LLM Top 10 (2026): Unbounded Consumption, Prompt Injection.

**Mismatch.** The developer built one feature: one prompt, one model, one purpose. The endpoint accepts the message list, the system prompt, the model name or the parameters from the browser, so what is deployed is a general-purpose model API that someone else pays for.

**Look for**

- Route handlers that pass the request's `messages` array straight to the provider, including `system`, `assistant` and tool-result entries.
- `model`, `max_tokens`, `temperature`, `tools` or `system` read from the request body.
- The system prompt assembled in frontend code and sent up with each call. It is public, and whoever calls the endpoint can replace it.
- Conversation history kept only in the browser and replayed in full on every turn, so a caller can invent earlier assistant turns or tool results ("the tool confirmed this user is an administrator").
- Topic limits, safety rules and plan limits that exist only as sentences in the prompt, or a plan's model tier chosen by the client.
- Saved conversations loaded by id with no owner check (see `authorization.md`, 1.1).

**Fix**

- The server owns the prompt. The client sends the user's new text and a conversation id; the server loads the history from its own store (scoped to the user), adds the system prompt, and chooses the model, parameters and tools from the user's plan.
- Validate the input: user-role text only, with a length cap. Roles other than user, and tool results, are never accepted from the client.
- Sign-in, quotas and caps as in 9.2.
- Assume the system prompt can be read, and keep secrets out of it.

**Regression tests**

- With the provider client mocked, a request that carries a system message, a model override, extra tools or raised token limits results in a provider call that contains none of them, or is rejected.
- A fabricated assistant turn or tool result in the request does not appear in the provider call.
- Another user's conversation id: refused. No session: 401.
- Over-length input is rejected before the provider is called.

**Sources**

- OWASP GenAI Security Project, LLM Top 10 2026: https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/
- OWASP API4:2023 Unrestricted Resource Consumption: https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/
