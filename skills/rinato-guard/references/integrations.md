# Question 5: Who is really on the other end?

Read this when the server fetches a URL it was given, or exposes an endpoint for another service, a scheduler or a queue to call.

- [5.1 SSRF (server-side request forgery)](#51-ssrf-server-side-request-forgery)
- [5.2 Unsigned or replayable webhooks](#52-unsigned-or-replayable-webhooks)
- [5.3 Scheduled jobs, queues and internal endpoints left public](#53-scheduled-jobs-queues-and-internal-endpoints-left-public)

## 5.1 SSRF (server-side request forgery)

OWASP API7:2023. In the OWASP Top 10:2025 it is part of A01 Broken Access Control.

**Mismatch.** The server fetches a URL "for the user", from inside the network, with the network's trust. The user picked the URL.

The classic outcome: a "profile picture from URL" field pointed at the cloud metadata address, which the public internet cannot reach but the server can, returning the server's cloud credentials.

**Look for**

- Features that fetch by URL: avatar and image import, link previews, "import from URL", user-configured webhook targets, PDF, screenshot and HTML renderers, feed readers, SSO metadata and JWKS URLs, file converters, XML parsers with external entities enabled.
- Validation by string matching on the URL (a blocklist containing `localhost`, a prefix check) instead of on where the name resolves.
- Redirects followed automatically, schemes other than HTTP(S) allowed, raw response bodies or error text returned to the user.
- What the server can reach that the user cannot: the cloud metadata service, admin ports on loopback, internal APIs, databases.

**Fix**

- Where the destinations are known, allowlist them by scheme, host and port, or by a provider id that the server maps to a URL.
- Where they cannot be known in advance: resolve the name; reject private, loopback, link-local and metadata ranges for both IPv4 and IPv6; then connect to the address that was validated, so a second DNS answer cannot swap it. HTTPS only. No redirects, or re-validate every hop. Timeouts and size limits.
- Run fetchers in an isolated network segment or through an egress proxy with its own deny rules.
- On cloud instances, require the token-based metadata mode with a low hop limit (IMDSv2 on AWS), and give the instance role only the permissions it needs.
- Do not relay raw response bodies or errors to the caller.

**Regression tests**

- URLs resolving to loopback, private ranges and the link-local metadata address, an allowed host that redirects to an internal one, non-HTTP schemes, and decimal or IPv6-encoded address forms are all refused before any connection is made.

**Sources**

- OWASP Server-Side Request Forgery Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- MDN, Server Side Request Forgery (SSRF): https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/SSRF

## 5.2 Unsigned or replayable webhooks

**Mismatch.** The handler assumes only the payment provider (or other service) calls this URL. It is a public URL, and anyone can POST to it.

**Look for**

- Webhook routes with no signature check, or a check that is skipped when the header is missing or in a test mode.
- A signature computed over re-serialized JSON instead of the raw request bytes. Comparison with plain `==`.
- No timestamp tolerance and no de-duplication, so a captured delivery can be replayed and duplicate deliveries are processed twice.
- Business state changed straight from payload fields (amount, status, customer id) with no cross-check.
- Shared or never-rotated secrets, a secret in client-side code, or a source-IP allowlist as the only defence.

**Fix**

- Verify the provider's signature on the raw body with the provider's official library, before parsing. Constant-time comparison. Reject on any failure.
- Reject stale timestamps where the provider signs one (Stripe's libraries default to a five-minute tolerance). Where it does not, de-duplicate on an identifier inside the signed body; a header outside the signature can be changed on replay.
- Record processed event ids and make handlers idempotent.
- For high-value transitions (mark as paid, grant access), compare amount, currency and customer with your own order before acting (see `state-and-logic.md`, 3.3).
- One secret per endpoint, stored on the server, rotatable.

**Regression tests**

- No signature, a wrong signature, a valid signature with an altered body, and a valid signature with an old timestamp each return 4xx and change no state.
- The same valid event delivered twice is processed once.

**Sources**

- OWASP Webhook Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html
- Stripe, webhook signature verification: https://docs.stripe.com/webhooks/signatures

## 5.3 Scheduled jobs, queues and internal endpoints left public

**Mismatch.** The route was written for the scheduler, the queue or another service of yours. It is deployed as a public URL like every other route, and nothing checks who is calling.

**Look for**

- Cron and job routes (`/api/cron/*`, `/api/jobs/*`, `/tasks/*`) with no check of a secret. On Vercel a cron job is an ordinary request to a public path; the platform sends `Authorization: Bearer <CRON_SECRET>` only when that variable is set, and the handler has to compare it.
- Queue and workflow callbacks (QStash, Inngest, Cloud Tasks and similar) that never verify the sender's signature or token. The same checks as 5.2 apply.
- Supabase Edge Functions deployed with JWT verification switched off (`verify_jwt = false`, `--no-verify-jwt`) and no check of their own inside. Functions that treat any valid JWT as a trusted caller: the public anon key is one. Functions that use the service key on behalf of whoever called.
- Maintenance and internal routes that shipped: seed, migrate, revalidate, cache purge, debug, "run now", `/internal/*`. Protection by an unlinked URL, a secret in the query string (it ends up in logs), an `x-internal` style header, or the caller's IP (see `authorization.md`, 1.4).
- A shared secret that fails open: compared with `==`, or built from an environment variable that may be unset, so the expected value becomes a fixed, guessable string.
- Jobs that are expensive or not idempotent, so calling them repeatedly sends mail, charges cards or burns quota.

**Fix**

- Every machine endpoint authenticates its caller: the platform's signature or identity token where one exists, otherwise a long random secret in a header, compared in constant time.
- Fail closed. If the secret is not configured, the application does not start, or the route refuses every request.
- Supabase Edge Functions: leave JWT verification on for functions users call, and check the user's identity and rights inside. Functions meant for machines check their own dedicated secret.
- Seed, migration and debug code runs as scripts, not as deployed routes. Where a route is unavoidable, it sits behind administrator sign-in.
- Jobs are idempotent and safe to trigger twice, and have their own rate limit.
- Private networking is a useful extra layer, not a replacement for the check.

**Regression tests**

- Each machine route called with no credential and with a wrong one: 401, and no side effect.
- With the secret unset in a test configuration: start-up fails or the route refuses, including for the value an unset variable would produce.
- The same job triggered twice has its effect once.
- A test built from the route table that fails when a route under the cron, job or internal prefixes does not use the shared check.

**Sources**

- Vercel, Managing cron jobs (securing cron jobs): https://vercel.com/docs/cron-jobs/manage-cron-jobs
- Supabase, Securing Edge Functions: https://supabase.com/docs/guides/functions/auth
- Upstash, QStash: verify signatures: https://upstash.com/docs/qstash/howto/signature
- OWASP API9:2023 Improper Inventory Management: https://owasp.org/API-Security/editions/2023/en/0xa9-improper-inventory-management/
