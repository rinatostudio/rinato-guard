# Question 2: Do the layers in front of the app read this request the way the app does?

Read this when anything sits between the user and the application (CDN, reverse proxy, load balancer, framework cache, static regeneration), or when the application builds absolute URLs for pages, redirects or emails.

- [2.1 Web cache poisoning](#21-web-cache-poisoning)
- [2.2 Web cache deception](#22-web-cache-deception)
- [2.3 Private responses served from a shared cache](#23-private-responses-served-from-a-shared-cache)
- [2.4 Host-header trust and password-reset poisoning](#24-host-header-trust-and-password-reset-poisoning)
- [2.5 HTTP request smuggling](#25-http-request-smuggling)

## 2.1 Web cache poisoning

**Mismatch.** The origin lets some part of the request change the response. The cache does not include that part in its key. One request then decides the response for everyone who shares the key.

Three conditions must all hold: a shared cache exists, the response is cacheable and reused for other visitors, and an input that is not in the cache key changes the response.

**Look for**

- Any shared cache: CDN, reverse proxy (Varnish, Nginx), framework or full-page cache, incremental static regeneration.
- Request inputs the application reads while building a response: `X-Forwarded-Host`, `X-Forwarded-Proto`, `X-Forwarded-Scheme`, `X-Forwarded-Port`, `Forwarded`, `X-Host`, `X-Original-URL`, `X-Rewrite-URL`, method-override headers, cookies, language or user-agent, query parameters excluded from the key, a body on a GET request.
- Where those values land: canonical and Open Graph URLs, script and stylesheet URLs, `Location` redirects, links in the page, JSON config handed to the frontend, error pages, CSP and reporting headers.
- What the cache key really is. Defaults differ between products and change over time. Cloudflare, for example, documents adding `X-Forwarded-Host`, `X-Host` and `X-Forwarded-Scheme` to the key when they differ from the URL or Host header; many self-managed proxies key on scheme, host and URI only. Read the provider's documentation, then confirm the deployed behaviour.

**Fix**

- The rule: anything that can change a cacheable response is either in the cache key, or stripped at the trusted edge, or the response is not cached.
- Strip or overwrite forwarding and rewriting headers at the edge. The application accepts proxy headers only from the addresses of its own proxies.
- Build absolute URLs from a configured public origin, not from request headers.
- Validate Host against an allowlist and reject anything else.
- Cache only routes that are explicitly meant to be shared (see 2.3).
- Use `Vary` for legitimate variation only after confirming the cache honours it.
- Order matters during cleanup: fix the origin first, then purge, or the purge is followed by a fresh poisoned entry.

**Regression tests**

- In a test environment, request a cacheable page with made-up forwarding headers: body and headers match the clean response, and the marker value appears nowhere.
- A configuration test that authenticated and personalized routes return `no-store`.

**If a cache has already been poisoned.** Fix the origin or header trust. Purge the affected keys at every cache layer. If a script could have run in logged-in pages, rotate sessions and any exposed secrets. Use logs to find the first bad request and the window it was served for. Add monitoring for reflected marker values.

**Sources**

- PortSwigger Research, Practical Web Cache Poisoning: https://portswigger.net/research/practical-web-cache-poisoning
- PortSwigger Research, Web Cache Entanglement: https://portswigger.net/research/web-cache-entanglement
- OWASP Web Cache Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Web_Cache_Security_Cheat_Sheet.html
- Cloudflare, How Cloudflare protects customers from cache poisoning: https://blog.cloudflare.com/cache-poisoning-protection

## 2.2 Web cache deception

The mirror image of poisoning: instead of planting content for others, an attacker gets a victim's private response stored where the attacker can fetch it.

**Mismatch.** The cache decides "static, safe to store" from how the URL looks. The origin decides what to serve from a different reading of the same URL. A private page is stored as if it were a public file.

**Look for**

- Cache rules based on extension or directory (`*.css`, `*.js`, `/static/*`, `/assets/*`) instead of on route and content type.
- Origin routing that ignores extra path segments or suffixes, so `/account/profile/anything.css` still renders the profile.
- Parsing differences between layers: delimiters such as `;`, encoded `?` and `#`, dot-segment normalization, letter case, trailing slashes.
- Personalized responses with no explicit `Cache-Control` header.

**Fix**

- Personalized and authenticated responses always send `Cache-Control: no-store`, and the cache is configured to respect it.
- Decide cache eligibility from an allowlist of routes plus a response `Content-Type` that matches the extension, never from the extension alone.
- The origin returns 404 for unexpected trailing segments or static-looking suffixes on dynamic routes.
- Normalize paths the same way at every layer, and reject encoded delimiters and dot-segments at the edge.
- Turn on the CDN's cache-deception protection where it offers one.

**Regression tests**

- In a test environment, a logged-in request to a private route with a static-looking suffix returns 404, or 200 with `no-store`. A second, anonymous request to the same URL is never a cache hit.

**Sources**

- PortSwigger Web Security Academy, Web cache deception: https://portswigger.net/web-security/web-cache-deception
- PortSwigger Research, Gotta cache 'em all: https://portswigger.net/research/gotta-cache-em-all
- OWASP Web Cache Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Web_Cache_Security_Cheat_Sheet.html

## 2.3 Private responses served from a shared cache

No attacker is needed for this one. Two ordinary users load the same URL and the second sees the first one's ticket, profile or invoice.

**Mismatch.** The application knows the page is personal. The cache was never told, so it stores the first user's copy and hands it to the next person who asks for the same URL.

**Look for**

- Personalized or authenticated responses (account, profile, orders, tickets, invoices, dashboards, session-dependent API responses) with no `Cache-Control` header, or with `public` or `s-maxage` inherited from a global default.
- Blanket rules: "cache everything", caching by path prefix or status code, static generation or full-page caching applied to routes that read cookies or sessions.
- Reliance on the presence of a cookie, or on `Vary: Cookie`, to keep users apart. Neither is an access control.
- Cached responses that carry `Set-Cookie`.
- API routes behind the same CDN rules as the public site.

**Fix**

- Personalized responses send `Cache-Control: no-store` (or `private` where browser caching is wanted), set in one place for every authenticated route.
- The shared cache stores only an explicit allowlist of public routes. The default is not to cache.
- Confirm the CDN honours the origin's header instead of overriding it, and that it never stores responses carrying `Set-Cookie`.
- After a leak: purge, then work out from logs how long the entry was served and to whom.

**Regression tests**

- In a test environment, two test users request the same private URL in turn through the cache: each sees only their own data, and the second response is not a cache hit.
- A header test that every authenticated route returns `no-store` or `private`.

**Sources**

- MDN, HTTP caching (private and shared caches): https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching
- OWASP Web Cache Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Web_Cache_Security_Cheat_Sheet.html

## 2.4 Host-header trust and password-reset poisoning

**Mismatch.** The application assumes the Host header (or `X-Forwarded-Host`) names its own domain. The sender chooses that value. Links built from it point wherever the sender says.

The best-known result: a password-reset email that is real, goes to the real user, and carries the reset token to someone else's domain when the link is opened.

**Look for**

- Absolute URLs built from the request: `req.headers.host`, `request.get_host()`, `$_SERVER['HTTP_HOST']`, `request.base_url`, URL helpers in "external" mode with no fixed server name, proxy-header trust enabled for all sources.
- The places those URLs go: reset, verification, magic-link and invitation emails, OAuth callback URLs, redirects, canonical tags, tenant lookup by subdomain.
- A default virtual host that answers for any Host value.

**Fix**

- Emails and redirects use a configured base URL: per environment, and per tenant from the database rather than from the header.
- Enforce allowed hosts in the framework (for example Django's `ALLOWED_HOSTS` or Rails' `config.hosts`) and with a catch-all virtual host that rejects unknown names.
- Trust forwarding headers only from the addresses of your own proxies.
- Reset tokens are random, single-use, short-lived, stored hashed and tied to one account. Completing a reset signs out the account's other sessions.
- The response is identical whether or not the account exists, and reset requests are rate-limited.

**Regression tests**

- Trigger a reset with a made-up Host and `X-Forwarded-Host`: the request is rejected, or the emailed link still uses the configured origin.
- A used or expired token is rejected.

**Sources**

- PortSwigger Web Security Academy, Password reset poisoning: https://portswigger.net/web-security/host-header/exploiting/password-reset-poisoning
- OWASP Web Security Testing Guide, Testing for Host Header Injection: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Injection_Testing/17-Testing_for_Host_Header_Injection
- OWASP Forgot Password Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html

## 2.5 HTTP request smuggling

**Mismatch.** The front end (CDN, load balancer, gateway) and the back end disagree about where one request ends and the next begins. Part of one request is read by the back end as the start of another, which never passed through the front end's rules.

**Look for**

- HTTP/1.1 between the proxy and the back end, especially a front end that accepts HTTP/2 from clients and rewrites it to HTTP/1.1 upstream.
- Different products or versions in the chain, with different handling of `Content-Length` and `Transfer-Encoding`: both headers present, duplicate or conflicting lengths, unusual `Transfer-Encoding` spellings, bare line feeds.
- Back-end connections reused across different users' requests.
- Protection that exists only at the front end (path blocks for `/admin`, authentication, WAF rules) with back ends trusting whatever arrives.
- Logs that do not line up: the gateway records one request where the application records two.

**Fix**

- Use HTTP/2 end to end, including the hop from front end to back end, so message length is unambiguous. Avoid downgrading to HTTP/1.1 upstream.
- Where HTTP/1.1 must stay: the front end normalizes ambiguous requests, the back end rejects them outright, and both close the connection on any parse error.
- Keep every proxy and server in the chain patched, and re-test the chain as a whole after changes.
- Back ends enforce their own authorization (see `authorization.md`, 1.4).

**Regression tests**

- This is tested at the infrastructure level: a staging copy of the whole proxy chain, checked with a desync-detection tool. Never against production, where other users share the back-end connections.
- A configuration check that upstream connections use HTTP/2, or that strict parsing is switched on.
- Protected back-end routes still refuse a request that did not come through the front end.

**Sources**

- PortSwigger Web Security Academy, HTTP request smuggling: https://portswigger.net/web-security/request-smuggling
- PortSwigger Research, HTTP/1.1 must die: the desync endgame: https://portswigger.net/research/http1-must-die
