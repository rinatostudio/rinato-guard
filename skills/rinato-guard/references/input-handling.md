# Question 6: Is this text handled as data, or as a path or a program?

Read this when a request value reaches the filesystem or object storage, ends up inside something a template engine renders (pages, emails, PDFs), shapes a database query, or is shown back to users as a file or as HTML.

Scanners do catch some instances of these. They are here because the cause is the same kind of mismatch as the rest of the skill, and because the instances scanners miss are the ones behind a login, in an email template, or in a field that only shows its result on another page.

- [6.1 Path traversal](#61-path-traversal)
- [6.2 Server-side template injection](#62-server-side-template-injection)
- [6.3 Request data that changes the shape of a query](#63-request-data-that-changes-the-shape-of-a-query)
- [6.4 Uploads and user HTML served from your own origin](#64-uploads-and-user-html-served-from-your-own-origin)

## 6.1 Path traversal

**Mismatch.** The code treats a request value as a file *name*. The filesystem treats it as a *path*, in which parent-directory segments, absolute paths and separators all mean something.

**Look for**

- Request values reaching filesystem or storage APIs: download, export, invoice and attachment endpoints, image and thumbnail loaders, template or language-file selection, log viewers, archive extraction (the entry names inside a zip or tar), upload destinations built from the original filename.
- Paths built by string concatenation or `join(base, userInput)`.
- Defence by filtering: removing parent-directory sequences once, checking the raw string before decoding it, checking only the start of the path or only the extension.
- An application process that can read more than it needs: `.env` files, keys, source code, other tenants' files in the same directory tree.

**Fix**

- Do not pass user input to filesystem APIs. Serve files by a server-generated id that maps to a stored path, and apply the ownership check from Question 1 to that id.
- If a name must come from the user: allowlist characters or known values; decode once; resolve to an absolute, canonical path; confirm it sits inside the intended base directory by comparing path components, not string prefixes; then open the path that was checked.
- For archives, apply the same check to every entry name before writing.
- Least privilege for the process, and secrets outside any directory the application serves from. If a traversal is found, treat every secret the process could read as exposed and rotate it.

**Regression tests**

- In a test environment, names containing parent-directory segments, absolute paths, encoded and double-encoded separators, backslashes and null bytes are all refused.
- A valid id for another user's file is refused (Question 1).

**Sources**

- PortSwigger Web Security Academy, Path traversal: https://portswigger.net/web-security/file-path-traversal
- PortSwigger, File path traversal (issue definition and remediation): https://portswigger.net/kb/issues/00100300_filepathtraversal

## 6.2 Server-side template injection

**Mismatch.** The developer means to put user text *into* a template. The code makes user text *part of* the template, so the engine runs it.

**Look for**

- Templates built from strings that include request data: rendering a template from a string, constructing a template object from input, concatenation or string formatting whose result is handed to a template engine.
- Features where users write templates: email, SMS and notification templates, invoice and PDF layouts, CMS snippets, custom subject lines, report builders, "merge field" editors.
- Auto-escaping or the engine's sandbox treated as the defence.
- Rendering inside a process with broad access: the filesystem, environment variables, cloud credentials.
- The tell-tale sign in a test environment: a harmless arithmetic expression in template syntax comes back computed in the raw response. Check the raw response, not the text a browser displays.

**Fix**

- User input is always data passed in the template context, never template source. Templates are fixed files chosen from an allowlist.
- Where users must author templates, use a logic-less engine or a fixed set of placeholders substituted by your own code, and expose no application objects to it.
- Auto-escaping protects the HTML that a template prints; it does nothing about template code the engine has already parsed. Sandboxes reduce impact but have a history of escapes, so do not rely on one alone.
- Render in an isolated, least-privileged process with no secrets in its environment.

**Regression tests**

- Template-syntax markers submitted in every field that ends up in rendered output (pages, emails, PDFs) appear literally in the raw output.
- A lint or static-analysis rule that fails on template-from-string calls with non-constant arguments.

**Sources**

- PortSwigger Web Security Academy, Server-side template injection: https://portswigger.net/web-security/server-side-template-injection
- OWASP Server-Side Template Injection Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Template_Injection_Prevention_Cheat_Sheet.html
- OWASP Web Security Testing Guide, Testing for Server-side Template Injection: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Injection_Testing/18-Testing_for_Server-side_Template_Injection

## 6.3 Request data that changes the shape of a query

Sometimes called NoSQL injection, operator injection or ORM leak. Parameterized SQL does not prevent it, because no SQL string is being built.

**Mismatch.** The developer expects a value to compare against. The request parser delivers an object, an array or a filter expression, and the query layer reads it as operators.

**Look for**

- Document databases: request fields placed straight into a filter (`find({ email: body.email, token: body.token })`). A JSON body, or a query string parsed into nested objects, can put an operator where a string was expected.
- ORM arguments taken from the request: `where: req.body`, `where: { ...req.query }`, a whole `findMany` argument, or client-chosen `select`, `include`, `orderBy` and filter operators. Operators such as "contains" or "starts with" on a secret column let a caller confirm its value piece by piece; `include` can pull in relations the endpoint never meant to return.
- PostgREST and Supabase filter strings built by interpolation (`.or()` or `.filter()` with request text inside the expression, a client-chosen column or operator, a `select` string from the client). Extra conditions, columns and embedded tables can be added that way. With the service key there are no row rules behind it.
- Generic `filter`, `sort` and `fields` parameters passed through to the data layer. Client-chosen column names in `ORDER BY`, which cannot be parameterized.
- Search engines and other query languages where a tenant filter and user text are joined into one string.
- No schema validation, so arrays and objects are accepted where a single string or number was meant.

**Fix**

- Validate every input against a schema that fixes its type. A string is a string; objects and arrays are rejected where scalars are expected. Switch off nested query-string parsing if nothing needs it.
- Build queries from pieces the server chooses: fields, operators, relations and sort keys come from an allowlist, and the client supplies values only.
- Secrets and tokens are compared for exact equality, and stored hashed so a partial match tells nothing.
- The owner or tenant condition is added by the server, outside anything the client influenced, or enforced by row rules with a client that runs as the user.
- Use the query library's structured methods with values as arguments. Where an expression string is unavoidable, quote or strip its reserved characters.
- Name the returned columns explicitly.

**Regression tests**

- An object or array sent in place of each scalar parameter: 400.
- Operator-shaped keys in a body or query string are rejected, and a sign-in or token lookup cannot succeed with one.
- A search term containing the filter syntax's reserved characters returns the same rows as a literal search would, and never rows outside the caller's tenant.
- A sort, field or relation name not on the allowlist: 400.
- A lint rule that fails on a request object passed whole to a query method.

**Sources**

- PortSwigger Web Security Academy, NoSQL injection: https://portswigger.net/web-security/nosql-injection
- OWASP Web Security Testing Guide, Testing for NoSQL Injection: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Injection_Testing/05.6-Testing_for_NoSQL_Injection
- elttam, plORMbing your Prisma ORM with Time-based Attacks: https://www.elttam.com/blog/plorming-your-primsa-orm
- Aikido, Prisma and PostgreSQL vulnerable to NoSQL injection: https://aikido.dev/blog/prisma-and-postgresql-vulnerable-to-nosql-injection

## 6.4 Uploads and user HTML served from your own origin

**Mismatch.** The application stores "a file" or "some text". The browser decides what it is when it is served, and from your origin an HTML file, an SVG or a comment containing markup is a page that runs with your users' sessions.

**Look for**

- Uploads served from the application's own origin, or from a subdomain that shares its cookies. The type taken from the client's `Content-Type` or the file extension. SVG, HTML or XML accepted by an "image" upload. Files served inline, with the original name, and without `X-Content-Type-Options: nosniff`.
- Public storage buckets that accept any type and size (see `backend-services.md`, 7.3), which also lets strangers host their pages under your name.
- User or model text placed into the page as HTML: `dangerouslySetInnerHTML`, `v-html`, `innerHTML`, `{@html}`; a markdown renderer with raw HTML allowed or its output unsanitized; rich-text editor output stored and rendered again.
- User-supplied URLs used as links or image sources with no check of the scheme.
- Sanitizing only on input, or only in browser code. A second renderer that was forgotten: the email template, the PDF, the mobile app, and above all the admin panel that displays users' content to staff.
- Model output rendered as markdown with images and links to any host (see `ai-features.md`, 9.1).
- Uploaded files parsed on the server by image, document or archive libraries with no limits (see 6.1 and `integrations.md`, 5.1).

**Fix**

- Serve user files from a separate domain that holds no session cookies, or through short-lived signed storage URLs. Send `Content-Disposition: attachment` for everything outside a small list of safe inline types, and `nosniff` always.
- Decide the type on the server from the content, against an allowlist. Re-encode images. Generate the stored file name. Refuse SVG and HTML unless the product needs them, and then serve them as attachments.
- Render text as text. Where formatting is needed, sanitize at output with a maintained sanitizer and an allowlist of tags and attributes; keep raw HTML off in markdown renderers; allow only `http`, `https` and `mailto` links.
- Apply the same rule in every renderer, including staff tools and email.
- A Content Security Policy without inline script as a second layer, with image sources restricted where model output is shown.
- Size and count limits on uploads (see `state-and-logic.md`, 3.5), and file parsing in a sandbox with time and memory caps.

**Regression tests**

- A file with HTML or SVG content and an image extension is rejected, or is served from the files domain as an attachment with `nosniff`.
- A header test on file responses.
- A harmless markup marker saved in every user-editable field appears as literal text in the web app, the admin view and outgoing email.
- A link with a script scheme is not rendered as a link.
- An oversized upload is refused.

**Sources**

- OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- OWASP Cross Site Scripting Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- PortSwigger Web Security Academy, File upload vulnerabilities: https://portswigger.net/web-security/file-upload
