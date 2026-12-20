# Question 7: What can the browser reach without going through your server?

Read this when the web or mobile app talks directly to a hosted database or backend service: Supabase, Firebase, PocketBase, Appwrite, or any product that puts a data API in front of the database.

In this architecture there is no server of yours between the visitor and the data. The key in the frontend is public by design, so it protects nothing. The access rules *are* the authorization layer, and everything in Question 1 has to be expressed in them.

- [7.1 Row-level security missing or always true](#71-row-level-security-missing-or-always-true)
- [7.2 Policies that trust fields the user can edit](#72-policies-that-trust-fields-the-user-can-edit)
- [7.3 Doors around the row rules: views, privileged functions, storage buckets](#73-doors-around-the-row-rules-views-privileged-functions-storage-buckets)
- [7.4 Firebase rules left open, or open to any signed-in user](#74-firebase-rules-left-open-or-open-to-any-signed-in-user)

## 7.1 Row-level security missing or always true

**Mismatch.** The developer believes the key in the frontend keeps strangers out. That key ships to every visitor. Only the row rules protect the data, and they are switched off, missing, or say "true".

**Look for**

- Tables in an API-exposed schema with row-level security (RLS) not enabled. Pay attention to tables created by SQL or migrations, which is how coding assistants create them: the statement that enables RLS has to be written explicitly.
- Policies that exist on a table where RLS was never switched on. They do nothing.
- Policies whose condition is `true`, especially for insert, update or delete.
- Policies that only check "is signed in" on data that belongs to one user or one tenant. Anyone can sign up.
- Insert policies that do not tie the new row to the caller, so a user can create rows owned by someone else.
- A hand-made `users` or `accounts` table holding passwords, tokens or reset codes, readable through the API.
- Broad grants to the anonymous role on tables the client never needs.
- The same gap on other platforms. PocketBase: a collection rule left as an empty string allows everyone, signed in or not; only a locked (`null`) rule is closed. Appwrite: read or write granted to `any` or `users` at collection level covers every document, and per-document permissions do nothing until document security is enabled for the collection.

**Fix**

- Enable RLS on every table in an exposed schema, in the same migration that creates the table. RLS on with no policy means no access through the API, which is the right default.
- Write policies per operation (select, insert, update, delete), tied to the caller's id or tenant membership.
- Keep tables the client never reads out of the exposed schema, or revoke the grants.
- Run the platform's security linter (Supabase: Security Advisor) and treat its errors as build failures. It checks structure, not whether a policy is correct, so it complements the tests below and does not replace them.
- Let the auth service store credentials. Do not keep passwords in your own tables.

**Regression tests**

- With only the public key and no session, every table refuses select, insert, update and delete, or returns nothing.
- As user A: cannot read or change user B's rows, and cannot insert a row owned by B. The same across tenants.
- Run these against a local database in CI, so a new table without rules fails the build.

**Sources**

- Supabase, Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase, Securing your data: https://supabase.com/docs/guides/database/secure-data
- Supabase database linter, RLS disabled in public: https://supabase.github.io/splinter/0013_rls_disabled_in_public
- UpGuard, Systemic data exposure in Supabase apps: https://www.upguard.com/blog/everything-everywhere-systemic-data-exposure-in-supabase-apps
- Wiz Research, Common security risks in vibe-coded apps: https://www.wiz.io/blog/common-security-risks-in-vibe-coded-apps
- PocketBase, API rules and filters: https://pocketbase.io/docs/api-rules-and-filters/
- Appwrite, Permissions: https://appwrite.io/docs/advanced/security/permissions

## 7.2 Policies that trust fields the user can edit

**Mismatch.** The policy asks "is this user an admin?" and reads the answer from a place the user is allowed to write.

**Look for**

- Policies or server code that read role, plan or tenant from user-editable profile metadata. In Supabase, `user_metadata` can be changed by the signed-in user from the client; policies built on `auth.jwt() -> 'user_metadata'` can be bypassed.
- `role`, `is_admin`, `plan`, `credits` or `tenant_id` columns on a profile row the user may update. Row rules decide which *rows* a user can touch, not which *columns*.
- Firebase rules that read a role from a document the same user can write.
- Clerk: roles or plans read from `unsafeMetadata`, which the signed-in user can change from the browser. `publicMetadata` and `privateMetadata` can only be written from the backend.
- Sign-up code that accepts a role or plan in its options.

**Fix**

- Keep authorization data where only server code can write: server-set claims (`app_metadata` in Supabase, custom claims in Firebase, `publicMetadata` or `privateMetadata` in Clerk), or a separate roles or memberships table with no client write policy.
- Split profile data: user-editable columns in one table, privileged columns in another. Or restrict the columns with grants or a trigger.
- Point every policy at those server-controlled sources.

**Regression tests**

- As an ordinary user, try to set your own role, plan or tenant through every path the client can reach (profile update, auth-user update, sign-up options): nothing privileged changes, and admin-only rows stay unreadable.

**Sources**

- Supabase database linter, RLS references user metadata: https://supabase.github.io/splinter/0015_rls_references_user_metadata
- Supabase, Custom claims and role-based access control: https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac
- Clerk, User metadata: https://clerk.com/docs/guides/users/extending

## 7.3 Doors around the row rules: views, privileged functions, storage buckets

**Mismatch.** The tables are locked. Something else that reads those tables runs with the owner's rights, and the browser can reach it.

**Look for**

- Views over protected tables. A Postgres view runs with its creator's privileges unless it is created with `security_invoker = true`, so a view made by an admin role ignores the row rules underneath. Materialized views have no row rules at all.
- `security definer` functions callable through the API that take an id and return or change data without checking the caller. Functions with no fixed `search_path`.
- A view or function that exposes the auth service's user table.
- Storage buckets marked public that hold private files: anyone with the URL can read them. Object policies that allow every operation on a bucket. Guessable file paths. Upload rules with no owner, size or type limit.
- Server routes that use the service or secret key on behalf of users. That key bypasses every policy, so each such route needs its own ownership check (Question 1).

**Fix**

- Views: create them with `security_invoker = true`, or keep them in a schema the API does not expose.
- Privileged functions: put them in a private schema, check the caller's id inside, revoke execute from anonymous and public roles, and set `search_path`.
- Storage: private buckets with short-lived signed URLs for anything personal; per-operation policies tied to the owner's folder; limits on type and size.
- Server code using the secret key applies an explicit owner or tenant filter on every query.

**Regression tests**

- Anonymous and other-user calls to each view, function and bucket path are refused.
- Listing a bucket and uploading into another user's folder are refused.

**Sources**

- Supabase database linter, Security definer view: https://supabase.github.io/splinter/0010_security_definer_view
- Supabase, Views: https://supabase.com/docs/guides/database/views
- Supabase, Storage buckets: https://supabase.com/docs/guides/storage/buckets/fundamentals
- Supabase, Storage access control: https://supabase.com/docs/guides/storage/security/access-control
- Supabase, API keys: https://supabase.com/docs/guides/api/api-keys

## 7.4 Firebase rules left open, or open to any signed-in user

**Mismatch.** Rules written to unblock development are still what production runs. Or the rule says "signed in" where it means "the owner".

**Look for**

- `allow read, write: if true;` in Firestore or Storage rules, `".read": true, ".write": true` in Realtime Database, and databases or buckets created in test mode.
- A time-limited test rule that was extended, or replaced with `if true`, when it expired and the app stopped working.
- `request.auth != null` as the only condition on per-user data.
- In Realtime Database, a permissive rule high in the tree. Rules cascade downward, and a child rule cannot take back what a parent granted.
- A recursive wildcard match with a broad allow.
- No validation of written data: any fields, any types, any owner id.
- Rules edited in the console that differ from the rules file in the repository.

**Fix**

- Start locked. Allow per collection and per operation.
- Ownership conditions that compare the caller's uid with an owner field on the existing document, and on the incoming document for creates.
- Roles through custom claims set by server code.
- Validate the shape of writes in the rules.
- Keep rules in version control, deploy them from CI, and test them with the emulator.
- For data only the server should touch, deny everything in rules and go through the Admin SDK or Cloud Functions.

**Regression tests**

- Emulator tests: unauthenticated access denied; user A cannot read or write user B's documents; a create or update that names someone else as owner is denied; reading a parent path in Realtime Database is denied.

**Sources**

- Firebase, Avoid insecure rules: https://firebase.google.com/docs/rules/insecure-rules
- Firebase, Basic Security Rules: https://firebase.google.com/docs/rules/basics
