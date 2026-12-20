# Question 1: Whose is it, and may this caller do this?

Read this when a handler loads, changes or returns a record, when some routes are meant for some roles only, when data is pushed over WebSockets or realtime channels, or when access is handed out by link or invitation.

- [1.1 IDOR / BOLA](#11-idor--bola-object-level-authorization)
- [1.2 Broken function-level authorization](#12-broken-function-level-authorization)
- [1.3 Mass assignment and over-exposed fields](#13-mass-assignment-and-over-exposed-fields-property-level-authorization)
- [1.4 Edge-only authorization and spoofed internal headers](#14-edge-only-authorization-and-spoofed-internal-headers)
- [1.5 Server functions treated as private](#15-server-functions-treated-as-private)
- [1.6 Realtime channels and rooms joined by name](#16-realtime-channels-and-rooms-joined-by-name)
- [1.7 Share links and invitations](#17-share-links-and-invitations)

## 1.1 IDOR / BOLA (object-level authorization)

Also called Insecure Direct Object Reference or Broken Object Level Authorization. OWASP API1:2023.

**Mismatch.** The login check proves who the caller is. The query fetches by id alone. Nobody asked whether this object belongs to this caller.

**Look for**

- Handlers that take an id from the path, query, body, a header or a GraphQL argument and load by that id only: `findById(req.params.id)`, `WHERE id = ?`.
- Sibling paths to the same object: PDF, download and export routes, image and file URLs, print views, GraphQL nested fields, WebSocket messages, background jobs fed client-supplied ids, bulk endpoints that accept arrays of ids.
- Second-level ids: the invoice id is checked but a `customerId` in the body is trusted; the parent is checked but the child is not (`/orders/{mine}/items/{someone-elses}`).
- Tenant, shop or company scoping applied in the UI, or through a filter parameter the client can change.
- Storage keys or signed URLs that never expire or are not tied to a user.

**Fix**

- Scope every query by an owner or tenant taken from the session or verified token: `WHERE id = ? AND tenant_id = ?`. Never id alone after login.
- Put the scoping in one place (a repository or policy layer, row-level security, a base query that always carries the scope) so new endpoints inherit it.
- Check the action as well as visibility: read, update, delete and export can have different rules.
- Return the same 404 for "does not exist" and "not yours".
- Random ids such as UUIDs slow enumeration but do not replace the check. Ids leak through links, logs and referrers.
- Rate-limit and alert on bursts of 403/404 responses across neighbouring ids.

**Regression tests**

- User A requests user B's object by id, on every verb and every sibling path: expect 403/404.
- The same for tenant A versus tenant B, and for a child object under someone else's parent.
- Where the framework allows it, a test that fails when a route touches a tenant-owned model without going through the policy layer.

**Sources**

- OWASP API1:2023 Broken Object Level Authorization: https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/
- OWASP Insecure Direct Object Reference Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html
- OWASP Top 10:2025 A01 Broken Access Control: https://owasp.org/Top10/2025/A01_2025-Broken_Access_Control/

## 1.2 Broken function-level authorization

OWASP API5:2023.

**Mismatch.** The UI hides the admin button. The server never checks the role on the endpoint behind it.

**Look for**

- Admin, staff, support or internal routes guarded only by "is logged in".
- A check on one HTTP method but not the others on the same route (GET guarded, PUT or DELETE not), or on the page but not on the API the page calls.
- Role or plan read from the request (a body field, header, cookie value or unverified token claim) instead of server-side state.
- Forgotten surfaces: old API versions, mobile-only endpoints, debug, export and impersonation routes, GraphQL mutations.
- Checks that live only in middleware or a gateway (see 1.4).

**Fix**

- Deny by default: a route with no declared policy is unreachable.
- One central authorization module that every handler calls, with policy declared per route *and* per method.
- Take role and permissions from the server-side session or from verified token claims, and re-read them for sensitive actions.
- Keep admin functions in their own controllers with a shared base check.

**Regression tests**

- A role × route × method matrix: each role calls every privileged endpoint, and only the allowed pairs succeed. Generate it from the route table so new routes are covered without anyone remembering.
- Anonymous and wrong-role calls made straight to the API, bypassing the UI.

**Sources**

- OWASP API5:2023 Broken Function Level Authorization: https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/
- OWASP Authorization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html

## 1.3 Mass assignment and over-exposed fields (property-level authorization)

OWASP API3:2023, which merged the older "mass assignment" and "excessive data exposure" categories.

**Mismatch.** The developer meant "the user may edit their name". The code says "copy whatever fields arrive onto the record", or "return the whole record" when the client needed three fields.

**Look for**

- Request bodies bound straight onto models: `Model.update(req.body)`, `Object.assign(user, body)`, `{...body}`, `data: req.body` in an ORM call, `permit!`, serializers with `fields = "__all__"`, framework auto-binding.
- Sensitive properties living on the same model as editable ones: `role`, `isAdmin`, `tenantId`, `ownerId`, `emailVerified`, `balance`, `price`, `plan`, `status`.
- Responses that serialize the whole object (`res.json(user)`, `to_json`) and rely on the frontend to hide fields such as password hashes, reset tokens, internal notes or other users' contact details.
- GraphQL types that expose fields without field-level rules.

**Fix**

- An explicit allowlist of writable fields per endpoint and role (a DTO or schema). Reject unknown fields where possible instead of silently dropping them, so mistakes surface.
- Separate schemas for create, self-update and admin-update.
- Explicit response shapes: choose the fields, never "serialize everything".
- The server sets ownership and tenant fields from the session, never from the body.

**Regression tests**

- Send extra privileged fields on create and update: the request is rejected or the fields are ignored, and the stored record is unchanged.
- A response schema or snapshot test showing sensitive fields never appear for an ordinary user.

**Sources**

- OWASP API3:2023 Broken Object Property Level Authorization: https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/
- OWASP Mass Assignment Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html

## 1.4 Edge-only authorization and spoofed internal headers

**Mismatch.** The handler assumes the middleware, gateway or proxy in front of it has already checked the caller. That layer can be skipped, or can be told by the request itself that no check is needed.

The reference case is CVE-2025-29927 in Next.js. The framework used an internal `x-middleware-subrequest` header to skip middleware on its own sub-requests, and a client could send that header too. Applications whose only authorization check lived in middleware answered protected routes to anyone.

**Look for**

- Authorization that exists only in framework middleware (named `proxy.ts` in recent Next.js versions), an API gateway, a reverse-proxy rule or the frontend router, with handlers, server functions and data-access code holding no check of their own.
- Headers a framework or proxy uses internally and also accepts from outside.
- Other "I am internal" signals a client can set: `X-Forwarded-For` or `X-Real-IP` used for IP allowlists, user-id or role headers that a gateway is supposed to add, debug flags.
- Back ends reachable without passing through the gateway: an exposed origin address, an internal service on a public port.
- Framework versions older than the fixed releases.

**Fix**

- Treat the edge check as a first filter. Enforce authentication and role again in the route handler, server action or data layer.
- At the outermost proxy, remove internal and identity headers from incoming requests and set them fresh. Back ends accept them only from that proxy.
- Keep the framework patched. For the Next.js case the fixed releases are 15.2.3, 14.2.25, 13.5.9 and 12.3.5; where upgrading is not possible, drop the `x-middleware-subrequest` header before it reaches the application. Self-hosted deployments were the ones affected, so confirm version and hosting before concluding either way.
- Make back ends unreachable except through the gateway.

**Regression tests**

- Each protected route called with the internal headers set by the client: still 401/403.
- Each protected handler exercised with middleware disabled or bypassed in a test: still refuses.
- A dependency check that fails the build when the framework is older than the fixed release.

**Sources**

- Vercel, postmortem on the Next.js middleware bypass: https://vercel.com/blog/postmortem-on-next-js-middleware-bypass
- NVD, CVE-2025-29927: https://nvd.nist.gov/vuln/detail/CVE-2025-29927

## 1.5 Server functions treated as private

Next.js Server Actions, tRPC procedures, serverless and edge functions, database functions exposed as RPC, Firebase callable functions, Convex functions.

**Mismatch.** In the code, a server function reads like a local function call. On the wire it is a public endpoint that anyone can POST to with any arguments.

**Look for**

- Server functions with no authentication or ownership check inside, relying on the page that renders the button being protected. A check on the page controls what is shown; the function behind it is a separate entry point.
- Arguments that are believed: a `userId` passed from the client, record ids, prices, flags. No schema validation.
- In Convex, anything registered with `query`, `mutation` or `action` is public and callable by any client. Only `internalQuery`, `internalMutation` and `internalAction` are private. A sensitive function registered with the public builder is an open endpoint.
- Return values that are raw database records, and whole records passed as props from server-rendered components to client components. Every field passed that way reaches the browser.
- Database queries and secrets used directly inside components and actions, with no single server-only layer that owns data access.

**Fix**

- Inside every server function: authenticate, authorize for this specific resource (1.1), and validate the arguments against a schema.
- One server-only data access layer that performs those checks and returns minimal objects. Server functions stay thin and call it.
- Return only what the UI needs.
- Rate-limit the expensive ones (see `state-and-logic.md`, 3.5).

**Regression tests**

- Call each server function directly, with no session and as another user: refused.
- A response snapshot showing no private fields.
- A lint rule that every exported server function calls the shared auth helper.

**Sources**

- Next.js, How to think about data security: https://nextjs.org/docs/app/guides/data-security
- OWASP Next.js Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Nextjs_Security_Cheat_Sheet.html
- Convex, Internal functions: https://docs.convex.dev/functions/internal-functions

## 1.6 Realtime channels and rooms joined by name

WebSockets, Socket.IO rooms, hosted pub/sub (Pusher, Ably), Supabase Realtime, server-sent events.

**Mismatch.** The HTTP API checks who may read an order. The realtime layer delivers that order's updates to anyone who subscribes to its channel, and the client chose the channel name.

**Look for**

- Handlers that join a room or subscribe to a topic named by the client (an order id, a chat id, a tenant id) with no membership check. Identity checked once when the socket connects, or not at all, and never again per subscription or per message.
- Hosted pub/sub: private data published on public channels. A channel-authorization endpoint that signs whatever channel name a signed-in user asks for.
- Supabase Realtime: Broadcast and Presence channels are public unless the client opens them as private and policies exist on `realtime.messages`; public access left allowed in the Realtime settings. Postgres Changes on a table with weak row rules (see `backend-services.md`, 7.1).
- Messages relayed from one client to others with a sender id, role or amount taken from the message body.
- Connections that outlive the permission: a user removed from a team, signed out, or with an expired token keeps receiving events.
- A WebSocket handshake authenticated only by a cookie, with no check of the `Origin` header. Another website can then open the socket in the visitor's browser (cross-site WebSocket hijacking).

**Fix**

- Authorize every join and subscription on the server with the same rule as the matching HTTP read (1.1), using identity from the session. The server builds channel names; the client does not.
- Hosted services: private or presence channels, with an authorization endpoint that checks membership of that specific channel before signing. Supabase: private channels, policies on `realtime.messages`, public access switched off, and row rules on every published table.
- Validate and authorize each inbound message. The server stamps the sender; nothing privileged is read from the payload.
- Re-check on token refresh, and disconnect on sign-out and when a membership is removed.
- Check `Origin` against an allowlist at the handshake when cookies carry the session.
- Publish the fields the screen needs, not the whole row.

**Regression tests**

- User A subscribes to a channel that belongs to user B or tenant B: refused, or no events arrive when B's data changes.
- An unauthenticated connection receives nothing.
- A message that names another user as sender is rejected or re-stamped.
- After a member is removed, their open connection receives no further events.
- A handshake from an unlisted origin is refused.

**Sources**

- OWASP WebSocket Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html
- PortSwigger Web Security Academy, Cross-site WebSocket hijacking: https://portswigger.net/web-security/websockets/cross-site-websocket-hijacking
- Supabase, Realtime Authorization: https://supabase.com/docs/guides/realtime/authorization
- Pusher, Authorizing users: https://pusher.com/docs/channels/server_api/authorizing-users

## 1.7 Share links and invitations

"Anyone with the link" sharing, invitations to a team or workspace, unsubscribe and download links, magic links to a single document.

**Mismatch.** The link was meant as "this person may see this one thing". The server treats holding the link as identity, for longer and for more than was intended.

**Look for**

- Tokens that are short, sequential, derived from an id, email or timestamp, or produced by a non-cryptographic random function. The record's own id used as the share token.
- No expiry and no way to revoke. A link that still works after the document is made private or after the person who shared it has lost access.
- Scope wider than intended: a view link accepted by edit, comment, export or download endpoints; a token for one document that also unlocks siblings fetched by id; the shared page's API returning the whole record, including the owner's email or internal fields.
- Invitations where the role or tenant comes from the request when the invite is created or accepted, so a member can invite an admin, or the accepter picks the role.
- Invitations not bound to the invited address: anyone holding the link joins, or it is accepted by an account whose email is unverified. Invitations that can be used twice, or that stay valid after the inviter is removed.
- Tokens in URLs that reach third parties: analytics and other scripts on the shared page, the `Referer` header, logs (see `shipped-to-the-client.md`, 8.5). Shared pages that are cacheable or indexable.

**Fix**

- Tokens of at least 128 random bits from a cryptographic generator, stored hashed, each with a purpose, a scope (one resource, one permission), an expiry and a revoked flag. Owners can see and revoke the links they have issued.
- Every endpoint resolves the token on the server to that resource and permission and enforces exactly that. Sibling and child objects are checked against it. Responses carry only what the shared view shows.
- Invitations: the role is fixed and stored on the server when the invite is created, by someone allowed to grant that role and never above their own. The invite is bound to an email address, accepted only by a verified account with that address, single-use, short-lived, and cancelled when the inviter loses the right.
- On pages reached by token: `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, a `noindex` directive, and no third-party scripts.

**Regression tests**

- A view token on every write, export and sibling endpoint: refused.
- A revoked or expired token, and a token after the resource is made private: refused.
- An invite accepted by a different email, accepted twice, or accepted after the inviter was removed: refused.
- A member creating an invite for a higher role than their own: refused. A role supplied at acceptance is ignored.
- The shared page's response contains no fields beyond the shared view.

**Sources**

- W3C TAG, Good Practices for Capability URLs: https://www.w3.org/TR/capability-urls/
- OWASP Authorization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- OWASP API5:2023 Broken Function Level Authorization: https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/
