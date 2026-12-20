# Question 4: Who vouches for this identity?

Read this when the application accepts tokens, keeps sessions in cookies, offers "sign in with ...", lets users link or merge accounts, looks users up by email or username, or is called from browser code on another origin.

- [4.1 JWT verification gaps](#41-jwt-verification-gaps)
- [4.2 OAuth and OpenID Connect: redirect and state](#42-oauth-and-openid-connect-redirect-and-state)
- [4.3 Account linking without proof of control](#43-account-linking-without-proof-of-control)
- [4.4 Identifier collisions (Unicode case mapping and normalization)](#44-identifier-collisions-unicode-case-mapping-and-normalization)
- [4.5 CORS origin reflection](#45-cors-origin-reflection)
- [4.6 Cross-site request forgery on cookie sessions](#46-cross-site-request-forgery-on-cookie-sessions)

## 4.1 JWT verification gaps

**Mismatch.** The server treats the token as proof, but lets the token itself say how it should be checked, or does not check it at all.

**Look for**

- `decode()` where `verify()` is needed. Verification skipped on some code path: a WebSocket handler, an internal service, a development flag left on.
- The algorithm taken from the token header: no allowlist, `none` accepted, or a public RSA key accepted as an HMAC secret (algorithm confusion).
- The key chosen by the token: a `kid` used in a file path or query, or `jku`, `jwk` or `x5u` headers followed to arbitrary locations.
- No validation of `exp`, `iss` or `aud`. Tokens minted for one purpose (email verification, password reset, another service) accepted as session tokens.
- Short or guessable HMAC secrets, or secrets committed to the repository.
- Role or tenant claims used for object access without the ownership check from Question 1.

**Fix**

- Verify with a maintained library, passing an explicit algorithm allowlist and the key that belongs to that algorithm.
- Validate `iss`, `aud` and `exp` (and `nbf` where used). Use a distinct audience, type and key for each kind of token.
- Keys come from configuration or a pinned JWKS URL, never from a location named inside the token.
- HMAC secrets of at least 256 random bits, or asymmetric signing.
- Short lifetimes, plus a way to revoke (key rotation, a denylist, or a session version).

**Regression tests**

- An unsigned token, an altered payload, the wrong key, the wrong algorithm, an expired token, the wrong audience, and a token of another type are each rejected on every surface that accepts tokens.

**Sources**

- RFC 8725, JSON Web Token Best Current Practices: https://www.rfc-editor.org/rfc/rfc8725.html
- PortSwigger Web Security Academy, JWT attacks: https://portswigger.net/web-security/jwt

## 4.2 OAuth and OpenID Connect: redirect and state

**Mismatch.** Each party performs its own step correctly, but nothing ties the steps together. The redirect is checked by resemblance instead of identity, or the authorization code is not bound to the browser that started the flow.

**Look for**

- Redirect URI validation by `startsWith`, `endsWith`, substring or regular expression, so a look-alike such as `https://app.example.com.evil.test/callback` passes. Wildcards and path prefixes in registered URIs.
- Open redirects anywhere on the callback host.
- In a hosted auth service, wildcard entries in the redirect allow-list. A catch-all pattern added to make preview deployments work can also match other people's sites on the same shared hosting domain.
- No `state`, PKCE or nonce; or a `state` that is not tied to the user's session and not checked on return.
- The implicit flow (`response_type=token`). Tokens or codes in logs. Authorization codes that live long or can be used twice.
- An ID token that is not validated (signature, issuer, audience, nonce), or an access token issued to another application accepted as a login.

**Fix**

- Exact string match against pre-registered redirect URIs: no prefix, suffix, substring or wildcard matching. Where a comparison must be done in code, parse the URL and compare scheme, host, port and path exactly.
- Remove open redirects from the callback host.
- In a hosted auth service, list exact callback URLs for production. Keep wildcard patterns to preview domains you control, in a project that does not hold production data.
- Authorization-code flow with PKCE (S256), and a one-time `state` or nonce bound to the session.
- Authorization codes are short-lived and single-use.
- Validate the ID token fully. Identify users by issuer plus `sub`, not by email.

**Regression tests**

- A callback with a missing, reused or foreign `state` is rejected.
- An authorization request whose redirect URI differs by host suffix, subdomain, path or parameter is refused by the provider (a configuration check).
- A code presented a second time is refused.

**Sources**

- RFC 9700, Best Current Practice for OAuth 2.0 Security: https://www.rfc-editor.org/rfc/rfc9700.html
- PortSwigger Web Security Academy, OAuth 2.0 authentication vulnerabilities: https://portswigger.net/web-security/oauth
- PortSwigger Web Security Academy, How to prevent OAuth authentication vulnerabilities: https://portswigger.net/web-security/oauth/preventing
- Supabase, Redirect URLs (allow-list and wildcard patterns): https://supabase.com/docs/guides/auth/redirect-urls

## 4.3 Account linking without proof of control

**Mismatch.** The login flow proves who the user is. The link-accounts flow only checks that *someone* is logged in, not that the account or identity being attached belongs to the same person.

**Look for**

- A "connect account", "link provider" or "merge accounts" endpoint that takes an identifier for the second account (an id, email or provider user id) from the request and attaches it.
- Linking or automatic merging on a matching email address where either side's email is unverified.
- Email confirmation switched off in the auth provider's settings to make sign-up smoother, which leaves every address unverified.
- Auth.js (NextAuth) providers configured with `allowDangerousEmailAccountLinking: true`. It links accounts on a matching email automatically, which is only safe when every provider involved verifies email addresses.
- Link flows with no `state` or nonce bound to the session and no expiry, so a link started in one browser can be completed in another.
- Sign-up that lets someone create an account for an email they do not control, which later merges with the real owner's social login ("pre-hijacking").
- No notification on linking, no list of linked identities, no way to unlink. Sessions and linked identities that survive a password reset.

**Fix**

- Require proof of control of both sides in one transaction: a recently re-authenticated session for the first account, and a completed provider login or emailed token for the second, bound to the session with state, nonce and a short expiry.
- Key linked identities on provider issuer plus subject, not on email.
- No automatic merge on email unless it is verified on both sides. When an address is verified for the first time, discard any password, sessions and linked identities set up before that.
- Notify both accounts, list linked identities in settings with an unlink option, and keep an audit log.

**Regression tests**

- User A tries to link an identity that belongs to user B without B's credentials: refused.
- A link callback replayed in a different session: refused.
- An unverified account created in advance, followed by the real owner's provider sign-in: the earlier password and sessions no longer work.

**Sources**

- Microsoft Security Response Center, Pre-hijacking attacks on web user accounts: https://msrc.microsoft.com/blog/2022/05/pre-hijacking-attacks
- Sudhodanan and Paverd, Pre-hijacked accounts (USENIX Security 2022): https://www.usenix.org/conference/usenixsecurity22/presentation/sudhodanan
- Auth.js, provider options (`allowDangerousEmailAccountLinking`): https://authjs.dev/reference/core/providers

## 4.4 Identifier collisions (Unicode case mapping and normalization)

**Mismatch.** Two code paths turn the same typed identifier into a canonical form in different ways. Registration sees two different users; password reset or login sees one.

**Look for**

- Emails or usernames compared after `toLowerCase()`, `toUpperCase()` or a database collation in one place, and compared raw or normalized differently in another: application versus database versus mail library versus identity provider.
- Case mapping applied to non-ASCII input. Some letters map onto ASCII ones (the Turkish dotless `ı`, U+0131, uppercases to `I`; the Kelvin sign `K`, U+212A, lowercases to `k`), so two different strings compare equal after mapping.
- Messages sent to the address as typed in the request instead of the address stored on the account. That was the root of a 2019 GitHub password-reset issue.
- Locale-dependent case functions, no Unicode normalization (composed versus decomposed accents), uniqueness enforced on the raw value.
- Look-alike characters accepted in usernames, shop names or email domains that are shown to other users.

**Fix**

- One canonicalization function used by registration, login, reset, lookup and uniqueness checks: Unicode normalization plus locale-independent case folding (RFC 8265 defines profiles for usernames). Store the canonical form and put the unique constraint on it.
- After the lookup, act on stored data only. Reset and verification mail goes to the stored, verified address, never to request input.
- Restrict identifier alphabets where the product allows it, and reject or flag mixed-script and confusable identifiers.
- Database collation and application comparison agree.

**Regression tests**

- Register and reset with `ı` (U+0131), `I` and `i` variants, the Kelvin sign (U+212A), and composed versus decomposed accents: no second account can be created that collides with an existing one, and reset mail goes only to the stored address.
- The same inputs through every entry point: web, API, social sign-up, admin import.

**Sources**

- John Gracey, Hacking GitHub's Auth with Unicode's Turkish Dotless 'I': https://dev.to/jagracey/hacking-github-s-auth-with-unicode-s-turkish-dotless-i-460n
- RFC 8265, Preparation, Enforcement, and Comparison of Internationalized Strings Representing Usernames and Passwords: https://www.rfc-editor.org/rfc/rfc8265

## 4.5 CORS origin reflection

**Mismatch.** The browser asks "may this website read the response?". The server answers by echoing back whichever website asked, with cookies allowed. Any site the user visits can then read their data.

**Look for**

- `Access-Control-Allow-Origin` set from the request's `Origin` header together with `Access-Control-Allow-Credentials: true`. CORS libraries configured to reflect the origin.
- Loose matching: `endsWith("example.com")`, `startsWith`, an unanchored regular expression, every subdomain, `null`, or `http://` origins.
- CORS treated as an access control or as CSRF protection. It only governs whether browser scripts may read a response; the request is still processed.
- Request-dependent CORS headers on cacheable responses without `Vary: Origin` (which turns this into a caching problem, see `caches-and-proxies.md`).

**Fix**

- An exact-match allowlist of full origins (scheme, host and port). For anything not on the list, send no CORS headers.
- No `null`, no wildcard with credentials, HTTPS origins only, named subdomains only.
- Credentials off unless the endpoint needs cookies.
- `Vary: Origin` whenever the header depends on the request.

**Regression tests**

- An unlisted origin, look-alike origins (`https://example.com.evil.test`, `https://evilexample.com`) and `null` receive no `Access-Control-Allow-Origin` header.
- A listed origin is echoed exactly.

**Sources**

- PortSwigger Web Security Academy, Cross-origin resource sharing (CORS): https://portswigger.net/web-security/cors
- OWASP CORS Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/CORS_Security_Cheat_Sheet.html

## 4.6 Cross-site request forgery on cookie sessions

**Mismatch.** The server takes the session cookie as proof that the user meant to send this request. The browser attaches that cookie to requests another website caused.

This applies to sessions carried by cookies. An API that only accepts a token which page script places in an `Authorization` header is not exposed to it, because another site cannot make the browser add that header. Do not report it there.

**Look for**

- Cookie sessions with state-changing endpoints that check neither a CSRF token nor the request's origin. Hand-written route handlers are the usual gap: some frameworks protect their own form mechanism (Next.js Server Actions compare `Origin` with the host) and nothing else.
- Session cookies set with `SameSite=None`, often so that a frontend on another domain keeps working, or with no `SameSite` attribute.
- State changes on `GET`: sign-out, delete, confirm, unsubscribe and "approve" links. Cookies marked `Lax` are still sent on top-level navigations.
- JSON endpoints that also accept form or plain-text bodies, which a cross-site form can send without a preflight.
- CORS settings treated as the defence (see 4.5).
- Subdomains that host user content or third-party apps. They count as the same site, so `SameSite` does not stop them.
- Sign-in and account-linking flows with no `state` (see 4.2, 4.3).

**Fix**

- Session cookies: `SameSite=Lax` or `Strict`, `Secure`, `HttpOnly`, and the `__Host-` name prefix.
- On every state-changing request, verify a CSRF token through the framework's built-in protection, or verify that `Origin` is on an allowlist. Rejecting cross-site requests by the `Sec-Fetch-Site` header is a useful extra.
- No state changes on `GET`.
- JSON endpoints accept `application/json` only and reject other content types.
- Ask for the password or a fresh sign-in before changing email, password, payout or security settings.
- Keep user-hosted content off the application's site (see `input-handling.md`, 6.4).

**Regression tests**

- A state-changing request with a valid session cookie and a foreign `Origin`, or with no CSRF token: refused, and state is unchanged.
- A form-encoded or plain-text body sent to a JSON endpoint: refused.
- `GET` on each state-changing route: 405 or no effect.
- A test of the session cookie's attributes.

**Sources**

- OWASP Cross-Site Request Forgery Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- MDN, Cross-site request forgery (CSRF): https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/CSRF
- Next.js, How to think about data security: https://nextjs.org/docs/app/guides/data-security
