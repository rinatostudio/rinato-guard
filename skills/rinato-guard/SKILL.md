---
name: rinato-guard
description: "Review web apps and APIs for the logic and trust-boundary bugs that scanners miss, with root-cause fixes and regression tests. Covers authorization (IDOR/BOLA, roles, mass assignment, middleware-only auth, server actions, realtime channels, share links, invites), caches and proxies, state and money logic (races, price tampering, OTP, rate limits, refunds), identity (JWT, OAuth, account linking, CORS, CSRF), SSRF, webhooks, cron and queue endpoints, path traversal, template and query injection, uploads, rendered HTML, hosted backends (Supabase RLS, Firebase rules), secrets, logic and logs that leave the server, AI features (prompt injection, model proxies, spend) and agent and CI hygiene. Use this whenever the user asks for a security review or whether something is safe, before launching an AI-built app, and whenever they add or change an endpoint, auth flow, database table or policy, cache rule, payment, webhook, upload, export, template, URL fetcher or AI feature, even if they never mention security."
license: MIT
metadata:
  author: Rinato Studio
  homepage: https://rinato.studio
  version: "1.1.0"
---

# Rinato Guard: trust-boundary review

Scanners match known signatures. Most of the bugs in this skill have none: every request involved is well-formed and would pass a scan. What is wrong is *who* was allowed to send it, or which part of the system believed what.

They all have the same shape: **two parties that should agree, don't.** The login check and the database query. The cache and the origin server. The price the browser shows and the price the server charges. The developer's idea of a key and the build tool's. A review with this skill is a hunt for those disagreements, followed by a fix at the place where the two parties meet.

Use it defensively: on code and configuration the user owns or is authorized to assess, or when designing something new. A clean result means nothing was found in what was read. It is not a penetration test and does not replace one.

## Workflow

### 1. Map before judging

Build a short table of what exists. Gaps in the table are usually where the findings are.

- **Entry points**: routes, handlers, server functions and actions, GraphQL resolvers, WebSocket messages and realtime channels, background jobs, cron and queue callbacks, webhooks, share and invite links, file/PDF/export endpoints, old API versions.
- **For each one**: where the caller's identity comes from, which identifiers and values the client supplies, what data or action it reaches.
- **Layers in front**: CDN, reverse proxy, load balancer, framework cache, middleware, API gateway.
- **Hosted services the client talks to directly**: database or backend-as-a-service, its access rules, storage buckets, the auth provider's settings.
- **Keys**: which exist, which are meant to be public, where each is used.
- **Outbound**: anything that fetches a URL, calls a provider or a language model, renders a template, or sends email containing links.
- **Where copies go**: logs, error tracking, analytics, CI.

When the map comes from traffic or logs rather than code, group requests by path and parameter *names*, not values: ten thousand invoice requests are one endpoint. Then sort the endpoints by what they touch (accounts, money, files, caches, templates, URL fetching, account linking) so the questions below have somewhere to land.

### 2. Ask the questions

Each question has a reference file. Read only the files whose question applies to the code in front of you.

**Any web app or API**

| # | Question | Bug classes | Read |
|---|----------|-------------|------|
| 1 | Whose is it, and may this caller do this? | IDOR/BOLA, function-level authorization, mass assignment, edge-only authorization, server functions treated as private, realtime channels and rooms, share links and invitations | `references/authorization.md` |
| 2 | Do the layers in front of the app read this request the way the app does? | Cache poisoning, cache deception, private responses in a shared cache, Host-header and reset poisoning, request smuggling | `references/caches-and-proxies.md` |
| 3 | What if it is sent twice, out of order, or with different numbers? | Race conditions, client-controlled values and skipped steps, payment amount not verified, OTP and reset-code flows, no limits on expensive actions, access that outlives the payment | `references/state-and-logic.md` |
| 4 | Who vouches for this identity? | JWT verification, OAuth redirect and state, account linking, identifier collisions, CORS origin reflection, CSRF on cookie sessions | `references/identity.md` |
| 5 | Who is really on the other end? | SSRF, unsigned or replayable webhooks, cron, queue and internal endpoints left public | `references/integrations.md` |
| 6 | Is this text handled as data, or as a path or a program? | Path traversal, server-side template injection, request data that reshapes a query, uploads and user HTML served from your origin | `references/input-handling.md` |

**Apps built quickly on hosted services, often with an AI assistant**

| # | Question | Bug classes | Read |
|---|----------|-------------|------|
| 7 | What can the browser reach without going through your server? | Row-level security off or always true, policies on user-editable fields, views, functions and buckets that skip the row rules, open Firebase rules (with notes for PocketBase, Appwrite and Clerk) | `references/backend-services.md` |
| 8 | What shipped that should have stayed on the server? | Secrets in the client bundle, secrets and defaults in the repository, login or paywall logic in the browser, internal tools and previews left public, tokens and personal data in logs, error trackers and analytics | `references/shipped-to-the-client.md` |
| 9 | What can text make the model do? | Prompt injection with tools or data attached, unbounded model spend, prompts written by the client (open model proxy) | `references/ai-features.md` |
| 10 | What did the coding agent bring in, or get access to? | Hallucinated and unvetted dependencies, agents holding production credentials, instructions hidden in what the agent reads, CI that hands secrets to untrusted code | `references/build-process.md` |

For a pre-launch check of a new app, questions 1, 7 and 8 come first: published studies of AI-built apps find open database rules, exposed keys and missing authorization far more often than classic injection bugs.

### 3. Trace, don't assume

For each suspect, follow the code from request to data and find the exact line where the check happens. A check only counts if it is:

- on the server (or in the database's own access rules),
- on *this* path (not only on a sibling route or in the UI),
- before the effect it is meant to guard,
- based on identity from the session or a verified token, not on a value in the request.

Then look for the sibling paths to the same data: the JSON API behind the page, the PDF or export version, the mobile endpoint, the background job. The main path is usually guarded; the siblings are where checks go missing.

A tool or model can rank where to look. A person, or a failing test, confirms what is real before it is reported.

### 4. Report

Use this shape for every finding so they can be compared and tracked:

```
### [High|Medium|Low] Short title (bug class)
Where: file:line, route, policy, or config key
Mismatch: who assumes what, versus what is actually enforced
Impact: what an ordinary logged-in user or anonymous visitor could read or do
Evidence: the code path, quoted briefly, and what is missing from it
Fix: the change at the boundary (code or configuration)
Regression test: a test that fails today and passes after the fix
Confidence: confirmed by reading the code | likely, needs a safe test | needs information not available
```

**Describe the hole; do not hand over the key.** A report gets pasted into tickets, chats and pull requests, and is read by more people than the one who asked for it. So in every part of a finding:

- Show the vulnerable code, and say in words what kind of request gets through: "a file name containing parent-directory segments", "a reset request that names a different host", "a token with no signature".
- Leave out anything that would work against the deployed app if someone copied it: a ready request or command, a full input string, a header set to a specific hostile value. Leave out the exact prize as well; write "the server's secrets file" or "the cloud metadata service", not its path or address.
- The quoted code and the fix already prove the finding. A working string adds nothing for the person fixing it, and it is a risk in the hands of whoever reads the report next.

Concrete inputs belong in the regression test. A test runs in a local or test environment and aims at a harmless stand-in: a fixture file outside the allowed folder, a marker value, a made-up origin.

When the user wants to confirm a finding on the live system, give them a read-only look at configuration (a catalogue query listing which tables have row rules, a settings page, the platform's own linter), never a request that exercises the hole.

Severity guide: **High** for another user's or tenant's data or actions, account takeover, money, a leaked secret, or code execution. **Medium** when it needs unusual conditions or exposes limited data. **Low** for hardening.

Close the report with what was reviewed, what was not, and any assumptions (for example "database policies not available; findings are based on application code only"). An honest "not reviewed" list is more useful than an implied all-clear.

### 5. Fix at the boundary, with a test

Patch the place where the two parties meet, not the one request that exposed the problem. Checking ownership inside a single handler fixes one endpoint; scoping the query in the data layer fixes the class. Every fix ships with the regression test that would have caught it, because these bugs come back when someone adds the next endpoint.

### 6. Leave the decision with a person

Propose diffs and tests. Deploying, merging, purging caches, rotating secrets and contacting anyone outside the project are the user's call.

## Verifying safely

- Prefer proof by reading code and by a failing test in a local or test environment.
- Use two accounts you control, and two tenants where tenancy exists. Never another person's real data.
- Anything that touches shared state (a shared cache entry, back-end connections shared between users, real balances, real emails, production rate limits, a live database) belongs in a non-production environment, or needs explicit authorization and a rollback plan. A cache test that succeeds on a live key is served to real visitors.
- A harmless marker string is enough to show that an input is reflected, stored or evaluated. Working attack payloads add risk without adding evidence, so don't write them: not in a finding, not in a "how to reproduce" note, and not as a command to try on production (step 4 says what to write instead).
- Small local checks are fine: how a path-joining function resolves, whether a library call verifies a signature. Report what they showed in words.
- For systems the user does not own or is not authorized to test, explain the bug class and the fix and stop there.

## Principles that hold across all of them

- **Authentication is not authorization.** Knowing who someone is says nothing about what they may touch.
- **A request is a claim, not a fact.** Ids, prices, roles, hostnames, origins, file names, token headers and step order are all chosen by the sender.
- **Whatever reaches the browser is public.** Keys, environment values compiled into the bundle, and the logic itself.
- **Enforce close to the data.** Checks at the edge, gateway or middleware are a first filter; the handler, data layer or database rules check again.
- **One definition per fact.** One function that canonicalizes an identifier, one place that computes a price, one policy that scopes a query. Two copies drift, and the gap between them is the bug.
- **Deny by default.** A route, table, field or origin with no declared policy is closed.
- **A fix that removes the guard is not a fix.** Switching off row-level security, setting a policy to always true, widening a wildcard or disabling verification will make an error go away, and it is the most common way a quick change opens an app. When a diff exists to silence an error, check what it loosened.
- **Scanner-clean is not secure.** It means no known signature matched.

## Adding a bug class

Keep entries in the reference files to one shape so they stay scannable: **Mismatch** (one or two sentences naming the two parties), **Look for** (patterns in code and config), **Fix** (at the boundary), **Regression tests**, **Sources** (primary where possible: standards, vendor documentation, original research). Put the entry under the question it answers; add a new question only if none of the existing ones fits.
