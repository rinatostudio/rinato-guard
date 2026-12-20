# Question 8: What shipped that should have stayed on the server?

Read this before any launch, and whenever a change touches environment variables, configuration, login or paid-feature gating, logging, error tracking or analytics, or deploys something new.

Everything in a web bundle or a mobile app can be read by whoever downloads it: strings, environment values compiled in at build time, and the logic itself. Everything in a repository can be read by whoever can see the repository, now or later. Everything written to a log or sent to a tracking service is a copy that lives under someone else's access rules.

- [8.1 Secrets in the client bundle](#81-secrets-in-the-client-bundle)
- [8.2 Secrets and defaults in the repository](#82-secrets-and-defaults-in-the-repository)
- [8.3 Login or paywall logic that runs only in the browser](#83-login-or-paywall-logic-that-runs-only-in-the-browser)
- [8.4 Internal tools, previews and staging left public](#84-internal-tools-previews-and-staging-left-public)
- [8.5 Tokens and personal data in logs, error trackers and analytics](#85-tokens-and-personal-data-in-logs-error-trackers-and-analytics)

## 8.1 Secrets in the client bundle

**Mismatch.** The build tool treats a variable as configuration to inline into the page. The developer thinks of it as a secret.

**Look for**

- Secret values in variables with a client-exposed prefix (`NEXT_PUBLIC_`, `VITE_`, `EXPO_PUBLIC_`, `REACT_APP_`), or hardcoded in frontend files: AI provider keys, payment secret keys, database URLs, service or secret keys for backend services, email and SMS provider keys, webhook secrets.
- A third-party API called straight from the browser with a key that is not designed to be public.
- The same in mobile apps and browser extensions, where the key sits in the downloadable package.
- Published source maps, and values injected into the page as global configuration.
- Keys that *are* designed to be public (publishable keys, client configuration objects) used without the rules that make them safe (Question 7) or without provider-side restrictions.

**Fix**

- Call third parties from the server (a route handler or edge function) with the key in a server-only variable. The client calls your endpoint, which has authentication and limits (see `state-and-logic.md`, 3.5).
- Scan the built output for key patterns in CI and fail the build on a match.
- If a secret has shipped, rotate it. Removing it from the code is not enough; bundles are cached and collected.
- Restrict public keys at the provider: allowed domains, allowed APIs, quotas.

**Regression tests**

- A secret scanner run over the build directory, not only over the source.
- A test that fails when a server-only variable name appears in client code.

**Sources**

- Wiz Research, Common security risks in vibe-coded apps: https://www.wiz.io/blog/common-security-risks-in-vibe-coded-apps
- Next.js, How to think about data security: https://nextjs.org/docs/app/guides/data-security
- Supabase, API keys: https://supabase.com/docs/guides/api/api-keys

## 8.2 Secrets and defaults in the repository

**Mismatch.** The generated project works out of the box because it came with a working secret and a working admin login. Production is still using them.

**Look for**

- `.env` files committed now or anywhere in history. Secrets in `docker-compose.yml`, config files, settings modules, seed scripts, READMEs, notebooks, and the configuration files of coding agents and their tool servers.
- Placeholder secrets that became real: signing keys such as `supersecretkey`, `changeme` or `secret`. Code generators reuse a small set of these values, so they are guessable, and a guessed signing key lets anyone mint a valid admin token.
- Fallbacks in code: `process.env.JWT_SECRET || "dev-secret"`.
- Seeded accounts with default credentials, demo users and test API keys still active in production.
- Debug mode, verbose error pages, open API documentation or database consoles in the production configuration.

**Fix**

- Secrets come only from the environment or a secret manager. In production the application refuses to start when a secret is missing or equals a known placeholder.
- A `.gitignore` before the first commit, and secret scanning in pre-commit and CI. Once a secret has been committed, rotate it; rewriting history does not un-leak it.
- Seed data in development only. The first administrator is created by an explicit one-time step, not by a default account.
- Separate configuration for development and production, with debug off in production.

**Regression tests**

- A startup test: production mode with a missing or placeholder secret fails.
- Default credentials cannot log in.
- A secret scan over the full git history.

**Sources**

- Invicti Security Labs, Security issues in vibe-coded web applications: https://www.invicti.com/blog/security-labs/security-issues-in-vibe-coded-web-apps-analyzed
- GitGuardian, The State of Secrets Sprawl 2026: https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/
- Wiz Research, Leaking secrets in the age of AI: https://wiz.io/blog/leaking-ai-secrets-in-public-code

## 8.3 Login or paywall logic that runs only in the browser

**Mismatch.** The code does check the password, the role or the subscription. It does so in JavaScript that the visitor controls.

**Look for**

- A password or access code compared in frontend code. An "authenticated" flag in local storage, session storage or a client-set cookie. An admin area protected only by a client-side route guard.
- Paid features unlocked by a client-side flag, or a plan read from client state, while the API or data rules serve everyone.
- A hand-rolled user table with passwords, queried from the client.
- Server code that believes request values such as `isAdmin=true` in a query string or a prop.

**Fix**

- Authentication is done by a server or an auth service, and the session is verified on the server for every data request.
- Entitlements are enforced where data is served (the API handler or the row rules), from server-side records updated by verified payment events (see `state-and-logic.md`, 3.3 and `integrations.md`, 5.2).
- Treat UI gating as presentation. It decides what is shown, never what is allowed.

**Regression tests**

- Call the data endpoints directly, with no session and with tampered client state: refused.
- Flip the flags in browser storage: no extra data is returned.

**Sources**

- Wiz Research, Common security risks in vibe-coded apps: https://www.wiz.io/blog/common-security-risks-in-vibe-coded-apps
- Next.js, How to think about data security: https://nextjs.org/docs/app/guides/data-security

## 8.4 Internal tools, previews and staging left public

**Mismatch.** "Only we know the URL." Hosts for generated apps use recognisable domains, and the internet is scanned continuously.

**Look for**

- Admin dashboards, internal tools, chatbots wired to company data, staging copies and preview deployments reachable without sign-in.
- Preview or staging environments connected to production data or production keys.
- Old prototypes still deployed on a builder platform's subdomain.
- Open API documentation, database admin pages, storage browsers, health and debug endpoints.

**Fix**

- Authentication on everything that touches non-public data: single sign-on, or the hosting platform's deployment protection for previews.
- An inventory of what is deployed, and deletion of what is no longer used.
- Previews and staging get their own data and their own keys.
- An IP allowlist is a useful extra, not a replacement for sign-in.

**Regression tests**

- An unauthenticated request to every deployed hostname (production, preview, staging) gets a login page or a 401.
- A recurring inventory check that flags deployments nobody owns.

**Sources**

- Wiz Research, Common security risks in vibe-coded apps: https://www.wiz.io/blog/common-security-risks-in-vibe-coded-apps

## 8.5 Tokens and personal data in logs, error trackers and analytics

**Mismatch.** The developer thinks of a log line, an error report or an analytics event as internal. It is a copy of the data in another system, with its own readers and retention, often run by a third party.

**Look for**

- Whole requests logged: headers (`Authorization`, `Cookie`), bodies (passwords, one-time codes, card or health data), full URLs carrying reset, magic-link, share or signed-URL tokens, webhook payloads. `console.log(req.body)`, `console.log(user)`, configuration or environment printed at start-up, debug logging left on in production.
- Error trackers that capture request bodies, headers, cookies or local variables, or have their send-personal-data option switched on. Session replay with input masking turned off.
- Analytics, tag managers and advertising pixels on signed-in pages, or on pages whose URL holds a token (reset, invite, checkout). Email addresses used as analytics user ids.
- Prompts and model outputs containing customer data written to logs or sent to a tracing service.
- Errors returned to the client with stack traces, SQL, or a provider's raw error body.
- Who can read the logs: a hosting dashboard shared with the whole team or with contractors, log drains to other vendors, no retention limit.
- A coding agent's session that can read production logs (see `build-process.md`, 10.2).

**Fix**

- Structured logging that records an allowlist of fields. One redaction step for known sensitive keys (authorization, cookie, password, token, secret, code, card) and for URL query strings. Bodies are not logged on sign-in, reset and payment routes.
- Keep tokens out of URLs where the flow allows it, and make those that must be there single-use and short-lived, so a logged copy is already dead (see `authorization.md`, 1.7).
- Error tracking: personal-data capture off by default, scrubbing rules for the same key list, all inputs masked in session replay, replay off on sign-in and payment screens.
- No third-party scripts on pages that hold tokens or sensitive data, and `Referrer-Policy: no-referrer` there.
- The client receives a generic error and a request id. The detail stays in the server log.
- Retention limits and named access for logs. Treat the log store as holding personal data.
- A secret that reached a log is rotated, the same as one that reached a repository (8.2).

**Regression tests**

- A logger test: an object carrying password, token and authorization fields comes out redacted.
- Sign in and run a password reset with a marker value in the secret fields, then assert the marker is absent from captured log output and from the error tracker's test transport.
- A forced server error returns no stack trace or query text.
- A configuration test that replay masking and the personal-data option are set as intended.

**Sources**

- OWASP Logging Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- OWASP Top 10:2025 A09 Security Logging and Alerting Failures: https://owasp.org/Top10/2025/A09_2025-Security_Logging_and_Alerting_Failures/
- Sentry, Session Replay privacy: https://docs.sentry.io/platforms/javascript/session-replay/privacy/
- Sentry, Data collected (Next.js SDK): https://docs.sentry.io/platforms/javascript/guides/nextjs/data-management/data-collected/
